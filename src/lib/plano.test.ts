import { describe, expect, it } from "vitest";
import { centroDentro, encuadre, textoOculto } from "./plano";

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

describe("textoOculto", () => {
  const a = { x: 0, y: 0, width: 10, height: 10 };
  const b = { x: 10, y: 0, width: 10, height: 10 };
  it("el número completo dentro de un lote oculto se oculta", () => {
    expect(textoOculto({ x: 3, y: 4, width: 4, height: 2 }, [a], [b])).toBe(true);
  });
  it("una etiqueta de manzana entre un lote oculto y uno visible no se oculta", () => {
    expect(textoOculto({ x: 6, y: 3, width: 8, height: 4 }, [a], [b])).toBe(false);
  });
  it("un número cuyo centro está en un lote visible no se oculta aunque caiga en la caja de un vecino oculto", () => {
    const vecinoInclinado = { x: 0, y: 0, width: 20, height: 10 };
    expect(textoOculto({ x: 12, y: 4, width: 4, height: 2 }, [vecinoInclinado], [b])).toBe(false);
  });
  it("una calle fuera de todos los lotes no se oculta", () => {
    expect(textoOculto({ x: 30, y: 2, width: 40, height: 6 }, [a], [b])).toBe(false);
  });
});
