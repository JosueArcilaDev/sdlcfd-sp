import { describe, expect, it } from "vitest";
import { pctATexto, textoAPct } from "./format";

describe("porcentajes de formulario", () => {
  it("convierte fracción <-> texto sin ruido de coma flotante", () => {
    expect(pctATexto(0.02)).toBe("2");
    expect(pctATexto(0.021)).toBe("2,1");
    expect(pctATexto(0.017)).toBe("1,7");
    expect(pctATexto(0.1)).toBe("10");
    expect(textoAPct("2,1")).toBe(0.021);
    expect(textoAPct("2.1 %")).toBe(0.021);
    expect(textoAPct("10")).toBe(0.1);
    expect(textoAPct("1,7")).toBe(0.017);
  });
  it("texto inválido -> NaN", () => {
    expect(textoAPct("")).toBeNaN();
    expect(textoAPct("abc")).toBeNaN();
  });
});
