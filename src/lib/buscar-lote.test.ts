import { describe, expect, it } from "vitest";
import { buscarLotes } from "./buscar-lote";

const lote = (id: string) => {
  const [manzana, n] = id.split("-");
  return { id, manzana, numero: Number(n) };
};
const lotes = ["G-1", "G-5", "G-10", "G-15", "GA-5", "O-5", "O-12", "R-1"].map(lote);
const ids = (texto: string) => buscarLotes(lotes, texto).map((l) => l.id);

describe("buscarLotes", () => {
  it("sin texto devuelve todos los lotes", () => {
    expect(ids("")).toEqual(lotes.map((l) => l.id));
    expect(ids("   ")).toEqual(lotes.map((l) => l.id));
  });

  it("una letra deja solo los lotes de esa manzana (sin mayúsculas, sin confundir G con GA)", () => {
    expect(ids("g")).toEqual(["G-1", "G-5", "G-10", "G-15"]);
    expect(ids("GA")).toEqual(["GA-5"]);
  });

  it("solo un número busca ese lote en todas las manzanas, primero los exactos", () => {
    expect(ids("5")).toEqual(["G-5", "GA-5", "O-5"]);
    expect(ids("1")).toEqual(["G-1", "R-1", "G-10", "G-15", "O-12"]);
  });

  it("manzana y número juntos, separados o con guion", () => {
    for (const t of ["G5", "g 5", "G-5", "g-05", "manzana g lote 5", "Mz G Lote 5"]) expect(ids(t), t).toEqual(["G-5"]);
    expect(ids("G1")).toEqual(["G-1", "G-10", "G-15"]);
  });

  it("sin coincidencias devuelve una lista vacía", () => {
    expect(ids("Z")).toEqual([]);
    expect(ids("G 99")).toEqual([]);
  });
});
