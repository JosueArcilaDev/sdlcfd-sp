import { describe, expect, it } from "vitest";
import { diferencias } from "./diff";

describe("diferencias", () => {
  it("solo muestra las claves que cambian, anidadas con punto", () => {
    expect(diferencias({ a: 1, condiciones: { tasaMoraMensual: 0.02, plazoMeses: 72 } }, { a: 1, condiciones: { tasaMoraMensual: 0.021, plazoMeses: 72 } })).toEqual([
      { ruta: "condiciones.tasaMoraMensual", antes: "0.02", despues: "0.021" },
    ]);
  });
  it("sin antes (creación) lista todo lo nuevo; sin despues, lo eliminado", () => {
    expect(diferencias(null, { nombre: "Ana" })).toEqual([{ ruta: "nombre", antes: "—", despues: '"Ana"' }]);
    expect(diferencias({ x: true }, null)).toEqual([{ ruta: "x", antes: "true", despues: "—" }]);
  });
  it("compara arreglos y vacíos como valores", () => {
    expect(diferencias({ l: [1] }, { l: [1, 2] })).toEqual([{ ruta: "l", antes: "[1]", despues: "[1,2]" }]);
    expect(diferencias(null, null)).toEqual([]);
  });
});
