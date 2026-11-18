import { describe, expect, it } from "vitest";
import { abonoExtra, addMonths, aplicarPago, cuotasIniciales, moraCuota, numeroALetras, pmt, refinanciar, resumen, tablaAmortizacion, total } from ".";

/**
 * Los valores esperados salen de la PLANTILLA TABLA AMORTIZACION.xls de Gemma
 * (hoja "financiamiento" y hoja "Hoja1").
 */
describe("plantilla Gemma — hoja financiamiento (Manzana R lote 16)", () => {
  // Monto 62.000.000 - cuota inicial 15.000.000 = 47.000.000, 1,7 % mensual, 72 meses, desembolso 11/10/2024
  const t = tablaAmortizacion({ monto: 47_000_000, tasaMensual: 0.017, plazo: 72, fechaDesembolso: "2024-10-11" });

  it("cuota mensual = 1.136.707", () => {
    expect(pmt(0.017, 72, 47_000_000)).toBe(1_136_707);
    expect(t[0].valor).toBe(1_136_707);
  });

  it("filas 1 a 3 iguales al Excel", () => {
    expect(t.slice(0, 3).map((c) => [c.fecha, c.interes, c.capital, c.saldo])).toEqual([
      ["2024-11-11", 799_000, 337_707, 46_662_293],
      ["2024-12-11", 793_258, 343_449, 46_318_844],
      ["2025-01-11", 787_420, 349_287, 45_969_557],
    ]);
  });

  it("cuota 72: 11/oct/2030, intereses 18.999, capital 1.117.624, total 1.136.623 y 'Cancelado'", () => {
    expect(t).toHaveLength(72);
    const u = t[71];
    expect([u.fecha, u.interes, u.capital, u.valor, u.saldo]).toEqual(["2030-10-11", 18_999, 1_117_624, 1_136_623, 0]);
    expect(total(t, "capital")).toBe(47_000_000);
  });
});

describe("plantilla Gemma — Hoja1", () => {
  it("Manzana Q #15: 40.000.000 al 1,5 % en 72 meses → cuota 912.312", () => {
    expect(pmt(0.015, 72, 40_000_000)).toBe(912_312);
  });

  it("Manzana R #17 y #18: cuota fija pactada de 2.000.000 → saldos 74.151.390 y 73.263.660", () => {
    const t = tablaAmortizacion({ monto: 75_026_000, tasaMensual: 0.015, plazo: 0, cuotaFija: 2_000_000, fechaDesembolso: "2024-10-09" });
    expect(t[0].saldo).toBe(74_151_390);
    expect(t[1].saldo).toBe(73_263_660);
    expect(t.at(-1)!.saldo).toBe(0);
  });
});

describe("abono extra (columna I de la plantilla)", () => {
  const base = tablaAmortizacion({ monto: 47_000_000, tasaMensual: 0.017, plazo: 72, fechaDesembolso: "2024-10-11" });

  it("igual que poner el abono extra en la fila del Excel: misma cuota, menos plazo", () => {
    const conPagos = aplicarPago(base, base[0].valor * 5, "2024-10-01").cuotas; // 5 cuotas pagadas
    const p = abonoExtra(conPagos, 5_000_000, 0.017, 1_136_707);
    const excel = tablaAmortizacion({ monto: 47_000_000, tasaMensual: 0.017, plazo: 72, fechaDesembolso: "2024-10-11", abonosExtra: { 6: 5_000_000 } });
    expect(p.map((c) => c.saldo)).toEqual(excel.map((c) => c.saldo));
    expect(p.length).toBeLessThan(72);
    expect(p[6].valor).toBe(1_136_707);
    expect(p[5].abonoExtra).toBe(5_000_000);
  });
});

describe("pagos según la promesa (cláusula TERCERA)", () => {
  const plan = [
    ...cuotasIniciales([{ valor: 10_000_000, fecha: "2026-01-10" }, { valor: 5_000_000, fecha: "2026-02-10" }]),
    ...tablaAmortizacion({ monto: 12_000_000, tasaMensual: 0, plazo: 12, fechaDesembolso: "2026-02-10" }),
  ];

  it("cuotas sin interés suman exacto el saldo", () => {
    expect(total(plan.filter((c) => c.tipo === "cuota"), "valor")).toBe(12_000_000);
  });

  it("aplica primero mora, luego cuotas por fecha", () => {
    const hoy = "2026-03-12";
    const tasaMora = 0.02;
    const mora = moraCuota(plan[0], hoy, tasaMora);
    expect(mora).toBe(Math.floor(10_000_000 * (0.02 / 30) * 61));
    const r = aplicarPago(plan, mora + 10_000_000, hoy, tasaMora);
    expect(r.mora).toBeGreaterThan(mora); // también la mora de la Inicial 1.1
    expect(r.detalle[0]).toBe("Inicial 1");
  });

  it("resumen detecta vencidas", () => {
    const r = resumen(plan, "2026-04-20", 0.02);
    expect(r.cuotasVencidas).toBe(4); // inicial 1, inicial 1.1, cuota 1 (10/mar), cuota 2 (10/abr)
    expect(r.saldoCapital).toBe(27_000_000);
  });
});

describe("refinanciar", () => {
  it("rehace sobre el saldo y capitaliza intereses vencidos", () => {
    const base = tablaAmortizacion({ monto: 20_000_000, tasaMensual: 0.017, plazo: 24, fechaDesembolso: "2026-01-05" });
    const pagado = aplicarPago(base, base[0].valor * 2, "2026-01-01").cuotas;
    const hoy = "2026-06-10";
    const r0 = resumen(pagado, hoy);
    const { plan, base: b } = refinanciar(pagado, { tasaMensual: 0.015, plazo: 36, fechaDesembolso: "2026-06-05", capitalizarIntereses: true, hoy });
    expect(b).toBe(r0.saldoCapital + r0.interesVencido);
    expect(plan[2].n).toBe(3);
    expect(plan[2].fecha).toBe(addMonths("2026-06-05", 1));
    expect(resumen(plan, hoy).cuotasVencidas).toBe(0);
  });
});

describe("números a letras", () => {
  it.each([
    [25_000_000, "VEINTICINCO MILLONES DE PESOS"],
    [1_136_707, "UN MILLÓN CIENTO TREINTA Y SEIS MIL SETECIENTOS SIETE PESOS"],
    [62_000_000, "SESENTA Y DOS MILLONES DE PESOS"],
    [100_000, "CIEN MIL PESOS"],
    [912_312, "NOVECIENTOS DOCE MIL TRESCIENTOS DOCE PESOS"],
  ])("%i", (n, txt) => expect(numeroALetras(n)).toBe(txt));
});
