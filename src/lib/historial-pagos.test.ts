import { describe, expect, it } from "vitest";
import { historialVenta, hojasExcel, informeMensual, rangoAnio, rangoMeses, ultimos12Meses } from "./historial-pagos";
import { pagoPrueba, ventaPrueba } from "./venta-prueba";
import type { Venta } from "./types";

// Venta del 2025-01-10: inicial 15 M ese día y cuotas el 10 de cada mes desde febrero.
const base = ventaPrueba({ id: "h1", fecha: "2025-01-10", cuotasPagadas: 4 });
const suma = (xs: number[]) => xs.reduce((s, x) => s + x, 0);

describe("historialVenta", () => {
  it("una fila por mes con pagos: intereses, capital, recibos, total y saldo al cierre", () => {
    const h = historialVenta(base, { desde: "2025-02-01", hasta: "2025-04-30" });
    expect(h.meses.map((m) => m.mes)).toEqual(["2025-02", "2025-03", "2025-04"]);
    const [feb, , abr] = h.meses;
    expect(feb.interes).toBe(base.plan[0].interes);
    expect(feb.capital).toBe(base.plan[0].capital);
    expect(feb.total).toBe(base.plan[0].valor);
    expect(feb.recibos).toEqual([base.pagos[1].recibo]);
    expect(feb.medios).toBe("Efectivo");
    // El saldo al cierre incluye lo pagado antes del rango (la inicial de enero).
    expect(feb.saldoCapital).toBe(base.plan[0].saldo);
    expect(abr.saldoCapital).toBe(base.plan[2].saldo);
    expect(h.totales.interes).toBe(suma(base.plan.slice(0, 3).map((c) => c.interes)));
    expect(h.totales.total).toBe(suma(base.plan.slice(0, 3).map((c) => c.valor)));
  });

  it("la inicial de enero es capital del mes de la venta", () => {
    const [ene] = historialVenta(base, { desde: "2025-01-01", hasta: "2025-01-31" }).meses;
    expect(ene).toMatchObject({ mes: "2025-01", capital: 15_000_000, interes: 0, saldoCapital: 47_000_000 });
  });

  it("un reverso hecho en marzo de un pago de febrero resta en marzo y no cambia febrero", () => {
    const original = base.pagos[1]; // cuota 1, pagada el 2025-02-10
    const reverso = pagoPrueba({
      tipo: "reverso", monto: original.monto, fecha: "2025-03-05", reversaDe: original.id, recibo: `${original.recibo}-R`,
      intereses: -(original.intereses ?? 0), capital: -(original.capital ?? 0),
    });
    const v: Venta = { ...base, pagos: [...base.pagos.map((p) => (p.id === original.id ? { ...p, estado: "reversado" as const } : p)), reverso] };
    const antes = historialVenta(base, { desde: "2025-02-01", hasta: "2025-03-31" }).meses;
    const despues = historialVenta(v, { desde: "2025-02-01", hasta: "2025-03-31" }).meses;
    expect(despues[0]).toEqual(antes[0]);
    expect(despues[1].interes).toBe(antes[1].interes - (original.intereses ?? 0));
    expect(despues[1].capital).toBe(antes[1].capital - (original.capital ?? 0));
    expect(despues[1].recibos).toContain(`${original.recibo}-R`);
    expect(despues[1].saldoCapital).toBe(antes[1].saldoCapital + (original.capital ?? 0));
  });

  it("gastos administrativos y abonos extra van en su columna, también sus reversos", () => {
    const gastos = pagoPrueba({ tipo: "gastos_admin", monto: 100_000, fecha: "2025-02-15" });
    const abono = pagoPrueba({ tipo: "abono_extra", monto: 5_000_000, fecha: "2025-02-20", capital: 5_000_000 });
    const revGastos = pagoPrueba({ tipo: "reverso", monto: 100_000, fecha: "2025-03-01", reversaDe: gastos.id });
    const v: Venta = { ...base, pagos: [...base.pagos, gastos, abono, revGastos] };
    const [feb, mar] = historialVenta(v, { desde: "2025-02-01", hasta: "2025-03-31" }).meses;
    expect(feb.gastosAdmin).toBe(100_000);
    expect(feb.abonoExtra).toBe(5_000_000);
    expect(feb.capital).toBe(base.plan[0].capital);
    expect(feb.saldoCapital).toBe(base.plan[0].saldo - 5_000_000);
    expect(mar.gastosAdmin).toBe(-100_000);
  });

  it("fuera del rango no hay filas", () => {
    expect(historialVenta(base, { desde: "2026-01-01", hasta: "2026-12-31" }).meses).toEqual([]);
  });
});

describe("informeMensual", () => {
  const otra = ventaPrueba({ id: "h2", fecha: "2025-03-01", cuotasPagadas: 1 });

  it("una fila por cada mes del rango (también sin pagos) con la suma de todas las ventas", () => {
    const inf = informeMensual([base, otra], { desde: "2025-01-01", hasta: "2025-06-30" });
    expect(inf.meses.map((m) => m.mes)).toEqual(["2025-01", "2025-02", "2025-03", "2025-04", "2025-05", "2025-06"]);
    expect(inf.meses[5]).toMatchObject({ interes: 0, capital: 0, total: 0 });
    // Marzo: cuota 2 de la primera + la inicial de la segunda.
    expect(inf.meses[2].capital).toBe(base.plan[1].capital + 15_000_000);
  });

  it("el interés del año es la suma de los intereses de los pagos de ese año", () => {
    const inf = informeMensual([base, otra], rangoAnio(2025));
    const pagos = [...base.pagos, ...otra.pagos].filter((p) => p.fecha.startsWith("2025"));
    expect(inf.totales.interes).toBe(suma(pagos.map((p) => p.intereses ?? 0)));
    expect(inf.meses).toHaveLength(12);
  });
});

describe("rangos", () => {
  it("de mes a mes, por año y últimos 12 meses terminan en un par de fechas", () => {
    expect(rangoMeses("2025-01", "2025-02")).toEqual({ desde: "2025-01-01", hasta: "2025-02-28" });
    expect(rangoMeses("2024-02", "2024-02")).toEqual({ desde: "2024-02-01", hasta: "2024-02-29" });
    expect(rangoAnio(2026)).toEqual({ desde: "2026-01-01", hasta: "2026-12-31" });
    expect(ultimos12Meses("2026-12-30")).toEqual({ desde: "2026-01-01", hasta: "2026-12-31" });
    expect(ultimos12Meses("2026-03-15")).toEqual({ desde: "2025-04-01", hasta: "2026-03-31" });
  });
});

describe("hojasExcel", () => {
  it("tres hojas: por venta (totales del rango), mes a mes (venta y mes) y total mensual", () => {
    const otra = ventaPrueba({ id: "h2", fecha: "2025-03-01", cuotasPagadas: 1 });
    const r = { desde: "2025-02-01", hasta: "2025-04-30" };
    const h = hojasExcel([base, otra], r, (id) => (id === "c1" ? "Ana" : undefined));
    expect(Object.keys(h)).toEqual(["Por venta", "Mes a mes", "Total mensual"]);
    expect(h["Por venta"][0]).toEqual(["Promesa", "Cliente", "Lote(s)", "Intereses corrientes", "Intereses de mora", "Capital", "Abono extra", "Gastos administrativos", "Total pagado"]);
    expect(h["Por venta"]).toHaveLength(1 + 2 + 1); // cabecera, 2 ventas, total
    expect(h["Por venta"][1].slice(0, 3)).toEqual(["PCV-h1", "Ana", "R-16"]);
    expect(h["Mes a mes"][0].slice(0, 5)).toEqual(["Promesa", "Cliente", "Mes", "Recibos", "Medio de pago"]);
    expect(h["Mes a mes"]).toHaveLength(1 + 3 + 2); // feb, mar, abr de la primera; mar, abr de la segunda
    expect(h["Total mensual"].map((f) => f[0])).toEqual(["Mes", "2025-02", "2025-03", "2025-04", "TOTAL"]);
    const total = h["Total mensual"].at(-1)!;
    expect(total.at(-1)).toBe(informeMensual([base, otra], r).totales.total);
  });
});
