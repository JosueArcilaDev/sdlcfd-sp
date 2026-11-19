import { describe, expect, it } from "vitest";
import { clausulasSeccionII } from "./promesa-clausulas";

describe("clausulasSeccionII", () => {
  const otro = { nombre: "Urbanización Los Pinos", nombreDocs: "URBANIZACIÓN LOS PINOS", licencia: "Resolución No. 55 del 3 de mayo de 2022", municipio: "Tuluá, Valle del Cauca" };

  it("usa el nombre, la licencia y el municipio del proyecto y no deja marcadores ni 'Alejandría'", () => {
    const texto = clausulasSeccionII(otro).join("\n");
    expect(texto).toContain("proyecto URBANIZACIÓN LOS PINOS");
    expect(texto).toContain("mediante Resolución No. 55 del 3 de mayo de 2022");
    expect(texto).toContain("Municipio de Tuluá, Valle del Cauca");
    expect(texto).toContain("La Urbanización Los Pinos");
    expect(texto).not.toMatch(/alejandr/i);
    expect(texto).not.toMatch(/\{(proyecto|proyectoDocs|licencia|municipio)\}/);
    expect(texto).not.toContain("LU-19-0002");
  });
});
