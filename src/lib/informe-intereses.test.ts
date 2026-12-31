import { describe, expect, it } from "vitest";
import { abonoExtra, aplicarPago, refinanciar, resumen } from "./finance";
import { COLUMNAS_INTERESES, csvInforme, filaIntereses, informeIntereses } from "./informe-intereses";
import { ventaPrueba } from "./venta-prueba";
import type { Venta } from "./types";

const HOY = "2025-08-20";
const MORA = 0.02;
const cuotas = (v: Venta) => [...v.iniciales, ...v.plan];

const alDia = ventaPrueba({ id: "v1", clienteId: "c1", loteIds: ["G-02"], cuotasPagadas: 7 });
const enMora = ventaPrueba({ id: "v2", clienteId: "c2", loteIds: ["R-16"], fecha: "2025-01-05", cuotasPagadas: 3 });
const dosLotes = ventaPrueba({ id: "v3", clienteId: "c3", loteIds: ["R-17", "R-18"], fecha: "2025-03-01", precio: 124_000_000, inicial: 40_000_000, cuotasPagadas: 2 });

/** Venta en mora a la que se le pagó parte de la mora (moraPagada > 0). */
function conMoraPagada(): Venta {
  const v = ventaPrueba({ id: "v4", clienteId: "c4", loteIds: ["G-05"], fecha: "2025-01-05", cuotasPagadas: 2 });
  const r = aplicarPago(cuotas(v), 50_000, HOY, MORA);
  expect(r.mora).toBe(50_000);
  return { ...v, iniciales: r.cuotas.filter((c) => c.tipo === "inicial"), plan: r.cuotas.filter((c) => c.tipo === "cuota") };
}

/** Venta con abono extra a capital en la primera cuota sin pagar. */
function conAbonoExtra(): Venta {
  const v = ventaPrueba({ id: "v5", clienteId: "c5", loteIds: ["P-03"], fecha: "2025-02-10", cuotasPagadas: 4 });
  return { ...v, plan: abonoExtra(v.plan, 5_000_000, v.tasaMensual, v.cuotaFija) };
}

const ventas = [alDia, enMora, dosLotes, conMoraPagada(), conAbonoExtra()];

describe("filaIntereses", () => {
  it("pactados = pagados + pendientes, y los pendientes cuadran con resumen()", () => {
    for (const v of ventas) {
      const f = filaIntereses(v, HOY, MORA);
      const r = resumen(cuotas(v), HOY, MORA);
      expect(f.interesPactado).toBe(v.plan.reduce((s, c) => s + c.interes, 0));
      expect(f.interesPagado + f.interesPendiente).toBe(f.interesPactado);
      expect(f.interesPendiente).toBe(r.interesVencido + r.interesesFuturos);
      expect(f.moraCausada).toBe(r.moraCausada);
      expect(f.saldoCapital).toBe(r.saldoCapital);
    }
  });

  it("capital pagado + saldo de capital = precio neto (incluye iniciales y abonos extra)", () => {
    for (const v of ventas) {
      const f = filaIntereses(v, HOY, MORA);
      expect(f.capitalPagado + f.saldoCapital).toBe(v.precio - v.descuento);
    }
  });

  it("al día: sin mora; en mora: mora causada > 0", () => {
    expect(filaIntereses(alDia, HOY, MORA).moraCausada).toBe(0);
    expect(filaIntereses(enMora, HOY, MORA).moraCausada).toBeGreaterThan(0);
  });

  it("intereses pagados de la venta al día = suma de intereses de sus 7 cuotas", () => {
    const f = filaIntereses(alDia, HOY, MORA);
    expect(f.interesPagado).toBe(alDia.plan.slice(0, 7).reduce((s, c) => s + c.interes, 0));
  });

  it("mora pagada sale de moraPagada de las cuotas", () => {
    expect(filaIntereses(conMoraPagada(), HOY, MORA).moraPagada).toBe(50_000);
  });

  it("toma la manzana del primer lote", () => {
    expect(filaIntereses(dosLotes, HOY, MORA).manzana).toBe("R");
  });
});

describe("informeIntereses", () => {
  it("todos: totales generales = suma de filas, y totales por manzana suman lo mismo", () => {
    const inf = informeIntereses(ventas, HOY, MORA, { tipo: "todos" });
    expect(inf.filas).toHaveLength(5);
    const suma = (k: keyof typeof inf.totales) => inf.filas.reduce((s, f) => s + f[k], 0);
    for (const k of Object.keys(inf.totales) as (keyof typeof inf.totales)[]) {
      expect(inf.totales[k]).toBe(suma(k));
      expect(inf.porManzana.reduce((s, m) => s + m.totales[k], 0)).toBe(inf.totales[k]);
    }
    expect(inf.porManzana.map((m) => m.manzana)).toEqual(["G", "P", "R"]);
    expect(inf.porManzana.find((m) => m.manzana === "R")?.ventas).toBe(2);
  });

  it("los totales de mora y saldo cuadran con resumen() de cada venta", () => {
    const inf = informeIntereses(ventas, HOY, MORA, { tipo: "todos" });
    const rs = ventas.map((v) => resumen(cuotas(v), HOY, MORA));
    expect(inf.totales.moraCausada).toBe(rs.reduce((s, r) => s + r.moraCausada, 0));
    expect(inf.totales.saldoCapital).toBe(rs.reduce((s, r) => s + r.saldoCapital, 0));
  });

  it("por manzana: solo ventas con algún lote de esa manzana", () => {
    const inf = informeIntereses(ventas, HOY, MORA, { tipo: "manzana", manzana: "R" });
    expect(inf.filas.map((f) => f.ventaId).sort()).toEqual(["v2", "v3"]);
    expect(inf.porManzana).toEqual([]);
  });

  it("por lote: la venta que incluye ese lote (también en promesas de varios lotes)", () => {
    expect(informeIntereses(ventas, HOY, MORA, { tipo: "lote", loteId: "R-18" }).filas.map((f) => f.ventaId)).toEqual(["v3"]);
    expect(informeIntereses(ventas, HOY, MORA, { tipo: "lote", loteId: "Q-01" }).filas).toEqual([]);
  });
});

describe("csvInforme", () => {
  it("encabezados, una fila por venta y la fila de totales, separados por punto y coma", () => {
    const inf = informeIntereses(ventas.slice(0, 2), HOY, MORA, { tipo: "todos" });
    const csv = csvInforme(inf, (id) => (id === "c1" ? "Ana; Pérez" : "Beto"));
    const lineas = csv.split("\r\n");
    expect(lineas[0]).toMatch(/^Promesa;Cliente;Lote\(s\);Manzana;Valor del lote;Refinanciaciones;Intereses corrientes pactados;/);
    expect(lineas).toHaveLength(6); // cabecera + 2 ventas + total + 2 subtotales (G y R)
    expect(lineas.some((l) => l.includes('"Ana; Pérez"'))).toBe(true);
    expect(lineas[3]).toMatch(/^TOTAL;/);
    expect(lineas[3]).toContain(String(inf.totales.interesPactado));
    expect(lineas.slice(4).map((l) => l.split(";")[0])).toEqual(["Subtotal manzana G", "Subtotal manzana R"]);
  });
});

describe("valor del lote y refinanciaciones (ítem 7)", () => {
  it("valor del lote = precio − descuento, primero en las columnas y en los totales", () => {
    const v = { ...alDia, descuento: 2_000_000 };
    expect(filaIntereses(v, HOY, MORA).valorLote).toBe(60_000_000);
    const inf = informeIntereses([v, enMora], HOY, MORA, { tipo: "todos" });
    expect(inf.totales.valorLote).toBe(60_000_000 + 62_000_000);
    expect(COLUMNAS_INTERESES[0]).toEqual(["valorLote", "Valor del lote"]);
  });

  it("cuenta las refinanciaciones de la venta", () => {
    const v: Venta = { ...alDia, eventos: [
      { fecha: "2025-01-10", tipo: "venta", descripcion: "Venta" },
      { fecha: "2025-05-10", tipo: "refinanciacion", descripcion: "Otrosí 1" },
      { fecha: "2025-07-10", tipo: "refinanciacion", descripcion: "Otrosí 2" },
    ] };
    expect(filaIntereses(v, HOY, MORA).refinanciaciones).toBe(2);
    expect(filaIntereses(alDia, HOY, MORA).refinanciaciones).toBe(0);
  });

  it("pactado al día con la refinanciación: lo pagado en 10 cuotas al 1,7 % + el interés del plan nuevo al 1,5 % a 60 meses", () => {
    const v = ventaPrueba({ id: "rf", precio: 62_000_000, inicial: 15_000_000, tasa: 0.017, plazo: 72, cuotasPagadas: 10 });
    expect(v.montoCredito).toBe(47_000_000);
    const decima = v.plan[9];
    const { plan } = refinanciar(v.plan, { tasaMensual: 0.015, plazo: 60, fechaDesembolso: decima.fecha, capitalizarIntereses: false, hoy: decima.fecha });
    const refinanciada = { ...v, plan };
    const pagado10 = v.plan.slice(0, 10).reduce((s, c) => s + c.interes, 0);
    const nuevo = plan.slice(10).reduce((s, c) => s + c.interes, 0);
    expect(plan.slice(10)).toHaveLength(60);
    expect(filaIntereses(refinanciada, decima.fecha, MORA).interesPactado).toBe(pagado10 + nuevo);
  });
});
