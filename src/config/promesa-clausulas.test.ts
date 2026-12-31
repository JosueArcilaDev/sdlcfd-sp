import { describe, expect, it } from "vitest";
import { clausulasSeccionII, TRADICION_PENDIENTE } from "./promesa-clausulas";

describe("clausulasSeccionII", () => {
  const otro = {
    nombre: "Urbanización Los Pinos", nombreDocs: "URBANIZACIÓN LOS PINOS", licencia: "Resolución No. 55 del 3 de mayo de 2022",
    municipio: "Tuluá, Valle del Cauca", tradicion: "El lote fue adquirido por escritura 12 de la Notaría Única.",
  };
  const segunda = (p: Parameters<typeof clausulasSeccionII>[0]) => clausulasSeccionII(p).find((c) => c.startsWith("SEGUNDA."))!;

  it("usa el nombre, la licencia y el municipio del proyecto y no deja marcadores ni 'Alejandría'", () => {
    const texto = clausulasSeccionII(otro).join("\n");
    expect(texto).toContain("proyecto URBANIZACIÓN LOS PINOS");
    expect(texto).toContain("mediante Resolución No. 55 del 3 de mayo de 2022");
    expect(texto).toContain("Municipio de Tuluá, Valle del Cauca");
    expect(texto).toContain("La Urbanización Los Pinos");
    expect(texto).not.toMatch(/alejandr/i);
    expect(texto).not.toMatch(/\{(proyecto|proyectoDocs|licencia|municipio|tradicion)\}/);
    expect(texto).not.toContain("LU-19-0002");
  });

  it("la cláusula SEGUNDA usa la tradición del proyecto", () => {
    expect(segunda(otro)).toBe("SEGUNDA. TRADICIÓN: El lote fue adquirido por escritura 12 de la Notaría Única.");
    expect(clausulasSeccionII(otro).join("\n")).not.toMatch(/384-111868|2\.874|NOTARIA PRIMERA/);
  });

  it("sin tradición muestra el marcador visible de pendiente", () => {
    for (const vacia of [undefined, null, "", "   "]) {
      expect(segunda({ ...otro, tradicion: vacia })).toBe(`SEGUNDA. TRADICIÓN: ${TRADICION_PENDIENTE}`);
    }
    expect(TRADICION_PENDIENTE).toBe("[PENDIENTE: tradición del inmueble — completar en Configuración del proyecto]");
  });
});
