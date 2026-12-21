import { describe, expect, it } from "vitest";
import { centroDentro, encuadre } from "./plano";

describe("encuadre", () => {
  it("une las cajas y agrega el margen por cada lado", () => {
    expect(encuadre([{ x: 0, y: 0, width: 10, height: 10 }, { x: 20, y: 5, width: 10, height: 10 }], 2)).toEqual({ x: -2, y: -2, width: 34, height: 19 });
  });
  it("sin cajas no hay encuadre", () => {
    expect(encuadre([], 2)).toBeNull();
  });
});

describe("centroDentro", () => {
  const lotes = [{ x: 0, y: 0, width: 10, height: 10 }];
  it("el número de un lote está dentro de su caja", () => {
    expect(centroDentro({ x: 3, y: 4, width: 4, height: 2 }, lotes)).toBe(true);
  });
  it("una etiqueta de calle fuera de todos los lotes no lo está", () => {
    expect(centroDentro({ x: 30, y: 2, width: 40, height: 6 }, lotes)).toBe(false);
  });
});
