import { describe, expect, it } from "vitest";
import type { Pago } from "./types";
import { armarPartes, faltaVoucher, medioRecibo, pagosSinVoucher, textoMedios } from "./medios-pago";

const pago = (p: Partial<Pago>): Pago => ({
  id: "p1", recibo: "RC-1", fecha: "2024-11-11", monto: 1_136_707, tipo: "cuota", medio: "efectivo", aplicadoA: "Cuota 1", estado: "vigente", ...p,
});
const sinEspacios = (s: string) => s.replace(/\s/g, " ");

describe("textoMedios", () => {
  it("un medio: solo el nombre; mixto: cada parte con su valor", () => {
    expect(textoMedios(pago({ medio: "transferencia", medios: [{ medio: "transferencia", monto: 1_136_707 }] }))).toBe("Transferencia");
    expect(sinEspacios(textoMedios(pago({ medio: "mixto", medios: [{ medio: "efectivo", monto: 500_000 }, { medio: "transferencia", monto: 636_707 }] })))).toBe(
      "Efectivo $ 500.000 · Transferencia $ 636.707",
    );
  });
  it("sin desglose (datos viejos) usa el medio del pago", () => {
    expect(textoMedios(pago({ medio: "consignacion" }))).toBe("Consignación");
  });
});

describe("faltaVoucher", () => {
  it("falta en un pago vigente por transferencia, consignación o mixto sin voucher", () => {
    expect(faltaVoucher(pago({ medio: "transferencia" }))).toBe(true);
    expect(faltaVoucher(pago({ medio: "mixto", medios: [{ medio: "efectivo", monto: 1 }, { medio: "consignacion", monto: 2 }] }))).toBe(true);
  });
  it("no falta en efectivo, con voucher, en un pago reversado ni en el reverso", () => {
    expect(faltaVoucher(pago({ medio: "efectivo" }))).toBe(false);
    expect(faltaVoucher(pago({ medio: "transferencia", voucherId: "d1" }))).toBe(false);
    expect(faltaVoucher(pago({ medio: "transferencia", estado: "reversado" }))).toBe(false);
    expect(faltaVoucher(pago({ medio: "transferencia", tipo: "reverso" }))).toBe(false);
  });
  it("pagosSinVoucher lista los que faltan", () => {
    const ps = [pago({ id: "a", medio: "transferencia" }), pago({ id: "b" }), pago({ id: "c", medio: "consignacion", voucherId: "x" })];
    expect(pagosSinVoucher(ps).map((p) => p.id)).toEqual(["a"]);
  });
});

describe("armarPartes", () => {
  it("un medio: una parte por el total", () => {
    expect(armarPartes({ medio: "transferencia", total: 900_000, efectivo: 0, otro: 0, otroMedio: "transferencia" })).toEqual({
      partes: [{ medio: "transferencia", monto: 900_000 }],
    });
  });
  it("mixto: efectivo + el otro medio cuando suman el total", () => {
    expect(armarPartes({ medio: "mixto", total: 1_136_707, efectivo: 500_000, otro: 636_707, otroMedio: "consignacion" })).toEqual({
      partes: [{ medio: "efectivo", monto: 500_000 }, { medio: "consignacion", monto: 636_707 }],
    });
  });
  it("mixto que no suma el total o con una parte en cero → error", () => {
    expect(armarPartes({ medio: "mixto", total: 1_000_000, efectivo: 500_000, otro: 400_000, otroMedio: "transferencia" }).error).toMatch(/suman/);
    expect(armarPartes({ medio: "mixto", total: 1_000_000, efectivo: 0, otro: 1_000_000, otroMedio: "transferencia" }).error).toMatch(/dos partes/);
  });
});

describe("medioRecibo", () => {
  it("texto del recibo impreso: un medio o el desglose del mixto", () => {
    expect(medioRecibo(pago({ medio: "transferencia" }))).toBe("transferencia bancaria");
    expect(sinEspacios(medioRecibo(pago({ medio: "mixto", medios: [{ medio: "efectivo", monto: 500_000 }, { medio: "transferencia", monto: 636_707 }] })))).toBe(
      "efectivo ($ 500.000) y transferencia bancaria ($ 636.707)",
    );
  });
});
