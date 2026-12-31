import { describe, expect, it } from "vitest";
import { esPublica } from "./rutas";

describe("esPublica", () => {
  it("las rutas dinámicas con extensión de archivo siguen protegidas", () => {
    expect(esPublica("/ventas/x.js")).toBe(false);
    expect(esPublica("/api/documentos/x.png")).toBe(false);
  });
  it("los estáticos reales son públicos", () => {
    expect(esPublica("/gemma-logo.png")).toBe(true);
    expect(esPublica("/santa-providencia-logo.png")).toBe(true);
    expect(esPublica("/favicon.ico")).toBe(true);
    expect(esPublica("/_next/static/chunks/a.js")).toBe(true);
    expect(esPublica("/ingresar")).toBe(true);
    expect(esPublica("/api/auth/sign-in/email")).toBe(true);
  });
  it("lo demás está protegido", () => {
    expect(esPublica("/ventas")).toBe(false);
    expect(esPublica("/ingresarx")).toBe(false);
  });
});
