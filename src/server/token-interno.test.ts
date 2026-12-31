import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { firmarToken, verificarToken } from "./token-interno";

beforeEach(() => {
  process.env.TOKEN_INTERNO_SECRET = "secreto-de-prueba";
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-11-18T12:00:00Z"));
});
afterEach(() => vi.useRealTimers());

describe("token interno", () => {
  it("acepta un token vigente para su ruta", () => {
    expect(verificarToken(firmarToken("/ventas/a/promesa"), "/ventas/a/promesa")).toBe(true);
  });
  it("rechaza otra ruta", () => {
    expect(verificarToken(firmarToken("/ventas/a/promesa"), "/ventas/b/promesa")).toBe(false);
  });
  it("rechaza un token vencido", () => {
    const t = firmarToken("/x", 60);
    vi.setSystemTime(new Date("2026-11-18T12:01:01Z"));
    expect(verificarToken(t, "/x")).toBe(false);
  });
  it("rechaza una firma alterada o malformada", () => {
    const [exp, firma] = firmarToken("/x").split(".");
    const mala = firma.slice(0, -1) + (firma.endsWith("A") ? "B" : "A");
    expect(verificarToken(`${exp}.${mala}`, "/x")).toBe(false);
    expect(verificarToken(`${Number(exp) + 100}.${firma}`, "/x")).toBe(false);
    expect(verificarToken("basura", "/x")).toBe(false);
    expect(verificarToken("", "/x")).toBe(false);
  });
});
