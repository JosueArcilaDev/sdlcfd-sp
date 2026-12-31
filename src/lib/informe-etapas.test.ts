import { describe, expect, it } from "vitest";
import { informePorEtapa } from "./informe-etapas";
import type { EstadoLote } from "./types";

const lote = (id: string, etapaId: string | null) => {
  const [manzana, n] = id.split("-");
  return { id, manzana, numero: Number(n), etapaId };
};
const ESTADOS: Record<string, EstadoLote> = { "G-1": "disponible", "G-2": "vendido", "G-3": "disponible", "O-1": "separado", "O-2": "disponible", "R-1": "bloqueado", "Z-1": "disponible" };
const estado = (l: { id: string }) => ESTADOS[l.id];
const etapas = [
  { id: "e2", nombre: "Etapa 2", orden: 2, lotes: 0 },
  { id: "e1", nombre: "Etapa 1", orden: 1, lotes: 0 },
];
const lotes = [lote("G-3", "e1"), lote("G-1", "e1"), lote("G-2", "e1"), lote("O-2", "e1"), lote("O-1", "e1"), lote("R-1", "e2"), lote("Z-1", null)];

describe("informePorEtapa", () => {
  it("agrupa por etapa (en su orden) y manzana, con los números de lote disponibles ordenados", () => {
    const r = informePorEtapa(etapas, lotes, estado);
    expect(r.map((e) => e.nombre)).toEqual(["Etapa 1", "Etapa 2", "Sin etapa"]);
    expect(r[0].manzanas).toEqual([
      { manzana: "G", disponibles: [1, 3], separados: 0, vendidos: 1, bloqueados: 0, total: 3 },
      { manzana: "O", disponibles: [2], separados: 1, vendidos: 0, bloqueados: 0, total: 2 },
    ]);
    expect(r[0].totales).toEqual({ disponibles: 3, separados: 1, vendidos: 1, bloqueados: 0, total: 5 });
    expect(r[1].totales.disponibles).toBe(0);
  });

  it("incluye etapas sin lotes y omite «Sin etapa» cuando todos los lotes tienen etapa", () => {
    const r = informePorEtapa([...etapas, { id: "e3", nombre: "Etapa 3", orden: 3, lotes: 0 }], lotes.filter((l) => l.etapaId), estado);
    expect(r.map((e) => e.nombre)).toEqual(["Etapa 1", "Etapa 2", "Etapa 3"]);
    expect(r[2].manzanas).toEqual([]);
    expect(r[2].totales.total).toBe(0);
  });

  it("con una etapa elegida devuelve solo esa", () => {
    expect(informePorEtapa(etapas, lotes, estado, "e2").map((e) => e.nombre)).toEqual(["Etapa 2"]);
    expect(informePorEtapa(etapas, lotes, estado, "sin").map((e) => e.nombre)).toEqual(["Sin etapa"]);
  });
});
