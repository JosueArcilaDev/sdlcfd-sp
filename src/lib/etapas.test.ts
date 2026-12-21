import { describe, expect, it } from "vitest";
import { loteEnEtapa, SIN_ETAPA, TODAS } from "./etapas";

describe("loteEnEtapa", () => {
  it("TODAS incluye cualquier lote", () => {
    expect(loteEnEtapa({ etapaId: null }, TODAS)).toBe(true);
    expect(loteEnEtapa({ etapaId: "e1" }, TODAS)).toBe(true);
  });
  it("SIN_ETAPA incluye solo los lotes sin etapa", () => {
    expect(loteEnEtapa({ etapaId: null }, SIN_ETAPA)).toBe(true);
    expect(loteEnEtapa({ etapaId: "e1" }, SIN_ETAPA)).toBe(false);
  });
  it("un id incluye solo los lotes de esa etapa", () => {
    expect(loteEnEtapa({ etapaId: "e1" }, "e1")).toBe(true);
    expect(loteEnEtapa({ etapaId: "e2" }, "e1")).toBe(false);
    expect(loteEnEtapa({ etapaId: null }, "e1")).toBe(false);
  });
});
