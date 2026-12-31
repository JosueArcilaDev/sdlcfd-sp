import { describe, expect, it } from "vitest";
import { exigir, puede } from "./permisos";
import { SinPermiso } from "./comun";

describe("permisos", () => {
  it.each([
    ["asesor", "pago.registrar", false],
    ["cartera", "pago.registrar", true],
    ["cartera", "pago.reversar", false],
    ["gerencia", "pago.reversar", true],
    ["contabilidad", "vender", false],
    ["contabilidad", "bitacora.ver", true],
    ["asesor", "ventas.ver_todas", false],
    ["asesor", "separar", true],
    ["cartera", "cliente.crear", true],
    ["gerencia", "promesa.firmada", true],
    ["cartera", "promesa.firmada", true],
    ["asesor", "promesa.firmada", false],
    ["contabilidad", "promesa.firmada", false],
  ] as const)("%s %s → %s", (rol, acc, ok) => expect(puede(rol, acc)).toBe(ok));

  it("exigir lanza SinPermiso", () => {
    expect(() => exigir({ usuarioId: "u", rol: "asesor" }, "refinanciar")).toThrow(SinPermiso);
    expect(() => exigir({ usuarioId: "u", rol: "gerencia" }, "refinanciar")).not.toThrow();
  });
});
