import { describe, it, expect } from "vitest";
import { abonoExtra, aplicarPago, tablaAmortizacion } from "./index";
import { aFilas, armarCuotas, desglosarAplicacion } from "./aplicaciones";

const plan = tablaAmortizacion({ monto: 47_000_000, tasaMensual: 0.017, plazo: 72, fechaDesembolso: "2024-10-11" });

describe("puente BD <-> motor financiero", () => {
  it("ida y vuelta: aplicar un pago y re-armar da las mismas cuotas", () => {
    const r = aplicarPago(plan, 2_000_000, "2024-12-11", 0.02);
    const filas = desglosarAplicacion(plan, r.cuotas);
    expect(armarCuotas(aFilas(plan), filas)).toEqual(r.cuotas);
    expect(filas.filter((f) => f.concepto === "interes").reduce((s, f) => s + f.valor, 0)).toBe(r.intereses);
    expect(filas.filter((f) => f.concepto === "capital").reduce((s, f) => s + f.valor, 0)).toBe(r.capital);
  });
  it("cuota 1 pagada exacta: interés 799.000 y capital 337.707", () => {
    const r = aplicarPago(plan, 1_136_707, "2024-11-11");
    expect(desglosarAplicacion(plan, r.cuotas)).toEqual([
      { cuotaEtiqueta: "1", concepto: "interes", valor: 799_000 },
      { cuotaEtiqueta: "1", concepto: "capital", valor: 337_707 },
    ]);
  });
  it("aplicaciones negativas (reverso) anulan el pago", () => {
    const r = aplicarPago(plan, 1_500_000, "2024-12-20", 0.02);
    const f = desglosarAplicacion(plan, r.cuotas);
    expect(armarCuotas(aFilas(plan), [...f, ...f.map((x) => ({ ...x, valor: -x.valor }))])).toEqual(plan);
  });
  it("abono extra: armarCuotas sobre la tabla nueva con la aplicación abono_extra coincide con abonoExtra()", () => {
    const nueva = abonoExtra(plan, 5_000_000, 0.017, 1_136_707);
    const fila = nueva.find((c) => c.abonoExtra > 0)!;
    expect(armarCuotas(aFilas(nueva), [{ cuotaEtiqueta: fila.etiqueta, concepto: "abono_extra", valor: 5_000_000 }])).toEqual(nueva);
  });
});
