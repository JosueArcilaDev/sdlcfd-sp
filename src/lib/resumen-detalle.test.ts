import { describe, expect, it } from "vitest";
import { resumen } from "./finance";
import { detalleCartera, detalleLotes, detalleMora, detalleRecaudoMes, detalleVendido, indicadores } from "./resumen-detalle";
import type { Lote } from "./types";
import { pagoPrueba, ventaPrueba } from "./venta-prueba";

const HOY = "2025-08-20";
const MORA = 0.02;

const lote = (id: string, precio: number, estado: Lote["estado"]): Lote => {
  const [manzana, n] = id.split("-");
  return {
    id, manzana, numero: Number(n), area: 84, frente: 6, fondo: 14, esquinero: false, precio, estado, etapaId: null,
    linderos: { norte: "", sur: "", oriente: "", occidente: "" }, matricula: "", nomenclatura: "",
  };
};

const lotes = [lote("G-01", 62_000_000, "disponible"), lote("G-02", 62_000_000, "vendido"), lote("P-03", 55_000_000, "separado"), lote("Q-04", 48_000_000, "disponible"), lote("O-30", 62_000_000, "bloqueado")];

// Venta 1: al día (7 cuotas pagadas, la 8 vence el 10/sep). Venta 2: en mora (3 cuotas pagadas de 7 vencidas).
const alDia = ventaPrueba({ id: "v1", clienteId: "c1", loteIds: ["G-02"], cuotasPagadas: 7, asesor: "Asesor Demo" });
const enMora = ventaPrueba({ id: "v2", clienteId: "c2", loteIds: ["R-16"], fecha: "2025-01-05", cuotasPagadas: 3 });
const conPagosMes = ventaPrueba({
  id: "v3",
  clienteId: "c3",
  loteIds: ["Q-15"],
  fecha: "2025-08-02",
  pagos: [
    { tipo: "abono_extra", monto: 1_000_000, fecha: "2025-08-05" },
    { tipo: "gastos_admin", monto: 100_000, fecha: "2025-08-02" },
    { tipo: "cuota", monto: 500_000, fecha: "2025-08-06", estado: "reversado" },
    { tipo: "reverso", monto: 500_000, fecha: "2025-08-07" },
    { tipo: "cuota", monto: 300_000, fecha: "2025-07-30" },
  ],
});
const ventas = [alDia, enMora, conPagosMes];
const clientes = new Map([
  ["c1", "Ana"],
  ["c2", "Beto"],
  ["c3", "Carla"],
]);

describe("detalleLotes", () => {
  it("filtra por estado y ordena por manzana y número", () => {
    expect(detalleLotes(lotes, "disponible").map((l) => l.id)).toEqual(["G-01", "Q-04"]);
    expect(detalleLotes(lotes, "todos").map((l) => l.id)).toEqual(["G-01", "G-02", "O-30", "P-03", "Q-04"]);
  });

  it("el conteo de disponibles cuadra con la tarjeta", () => {
    const k = indicadores({ lotes, ventas, hoy: HOY, tasaMoraMensual: MORA });
    expect(k.conteo.disponible).toBe(detalleLotes(lotes, "disponible").length);
    expect(k.conteo).toEqual({ disponible: 2, separado: 1, vendido: 1, bloqueado: 1 });
  });
});

describe("detalleVendido", () => {
  it("lista cada promesa con cliente, lotes, valor, fecha y asesor y suma el total de la tarjeta", () => {
    const d = detalleVendido(ventas, (id) => clientes.get(id));
    expect(d.filas[0]).toMatchObject({ ventaId: "v3", codigo: "PCV-v3", cliente: "Carla", lotes: ["Q-15"], valor: 62_000_000, fecha: "2025-08-02" });
    expect(d.filas.find((f) => f.ventaId === "v1")?.asesor).toBe("Asesor Demo");
    expect(d.total).toBe(3 * 62_000_000);
    expect(d.total).toBe(indicadores({ lotes, ventas, hoy: HOY, tasaMoraMensual: MORA }).vendido);
  });

  it("resta el descuento", () => {
    const d = detalleVendido([{ ...alDia, descuento: 2_000_000 }], () => "Ana");
    expect(d.total).toBe(60_000_000);
  });
});

describe("detalleCartera", () => {
  it("ordena por saldo de capital descendente y el total es la suma de resumen().saldoCapital", () => {
    const d = detalleCartera(ventas, HOY, MORA, (id) => clientes.get(id));
    const saldos = d.filas.map((f) => f.saldoCapital);
    expect(saldos).toEqual([...saldos].sort((a, b) => b - a));
    const esperado = ventas.reduce((s, v) => s + resumen([...v.iniciales, ...v.plan], HOY, MORA).saldoCapital, 0);
    expect(d.total).toBe(esperado);
    expect(d.total).toBe(indicadores({ lotes, ventas, hoy: HOY, tasaMoraMensual: MORA }).cartera);
  });

  it("omite ventas sin saldo", () => {
    const pagada = { ...alDia, id: "vx", plan: alDia.plan.map((c) => ({ ...c, pagado: c.valor })) };
    expect(detalleCartera([pagada], HOY, MORA, () => "x").filas).toHaveLength(0);
  });
});

describe("detalleMora", () => {
  it("solo ventas con cuotas vencidas, con valor vencido, días, mora y total para ponerse al día", () => {
    const d = detalleMora(ventas, HOY, MORA, (id) => clientes.get(id));
    expect(d.filas.map((f) => f.ventaId)).toEqual(["v2"]);
    const r = resumen([...enMora.iniciales, ...enMora.plan], HOY, MORA);
    expect(d.filas[0]).toMatchObject({ cuotasVencidas: r.cuotasVencidas, valorVencido: r.valorVencido, diasMora: r.diasMora, moraCausada: r.moraCausada, total: r.totalParaPonerseAlDia });
    expect(r.moraCausada).toBeGreaterThan(0);
    expect(d.totales.total).toBe(r.totalParaPonerseAlDia);
    expect(d.totales.total).toBe(indicadores({ lotes, ventas, hoy: HOY, tasaMoraMensual: MORA }).valorMora);
  });
});

describe("detalleRecaudoMes", () => {
  it("solo pagos vigentes del mes (sin reversos ni reversados) con subtotales por tipo", () => {
    const d = detalleRecaudoMes(ventas, HOY, (id) => clientes.get(id));
    expect(d.filas.every((f) => f.fecha.startsWith("2025-08"))).toBe(true);
    expect(d.filas.some((f) => (f.tipo as string) === "reverso")).toBe(false);
    expect(d.filas.some((f) => f.monto === 500_000)).toBe(false);
    expect(d.subtotales.abono_extra).toBe(1_000_000);
    expect(d.subtotales.gastos_admin).toBe(100_000);
    expect(d.subtotales.inicial).toBe(15_000_000); // inicial de v3 el 2/ago
    const sumaFilas = d.filas.reduce((s, f) => s + f.monto, 0);
    expect(d.total).toBe(sumaFilas);
    expect(d.total).toBe(d.subtotales.inicial + d.subtotales.cuota + d.subtotales.abono_extra + d.subtotales.gastos_admin);
    expect(d.total).toBe(indicadores({ lotes, ventas, hoy: HOY, tasaMoraMensual: MORA }).recaudoMes);
  });

  it("ordena por fecha descendente y trae recibo, cliente y venta", () => {
    const d = detalleRecaudoMes([conPagosMes], HOY, (id) => clientes.get(id));
    expect(d.filas.map((f) => f.fecha)).toEqual([...d.filas.map((f) => f.fecha)].sort().reverse());
    expect(d.filas[0]).toMatchObject({ cliente: "Carla", ventaId: "v3" });
    expect(d.filas[0].recibo).toMatch(/^RC-/);
  });

  it("no cuenta pagos de otro mes", () => {
    const v = { ...alDia, pagos: [pagoPrueba({ tipo: "cuota", monto: 999, fecha: "2025-07-31" })] };
    expect(detalleRecaudoMes([v], HOY, () => "x").total).toBe(0);
  });
});
