import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { almacenDisco } from "./almacen";

describe("almacén en disco", () => {
  const dir = mkdtemp(path.join(tmpdir(), "almacen-"));
  afterAll(async () => rm(await dir, { recursive: true, force: true }));

  it("guarda y lee los mismos bytes", async () => {
    const a = almacenDisco(await dir);
    const datos = new Uint8Array([37, 80, 68, 70, 0, 255]);
    await a.put("documentos/recibo/R-0001.pdf", datos, "application/pdf");
    expect(Array.from((await a.get("documentos/recibo/R-0001.pdf"))!)).toEqual(Array.from(datos));
  });
  it("devuelve null si no existe", async () => {
    expect(await almacenDisco(await dir).get("no/existe.pdf")).toBeNull();
  });
  it("da el tamaño del objeto (null si no existe) y no ofrece URL firmada", async () => {
    const a = almacenDisco(await dir);
    await a.put("subidos/v/promesa_firmada/x.pdf", new Uint8Array(7), "application/pdf");
    expect(await a.tamano("subidos/v/promesa_firmada/x.pdf")).toBe(7);
    expect(await a.tamano("subidos/v/promesa_firmada/no.pdf")).toBeNull();
    expect(await a.urlSubida("subidos/v/x.pdf", "application/pdf", 300)).toBeNull();
  });
  it("no deja salir de la carpeta", async () => {
    const a = almacenDisco(await dir);
    await expect(a.put("../fuera.pdf", new Uint8Array([1]), "application/pdf")).rejects.toThrow();
    await expect(a.get("../fuera.pdf")).rejects.toThrow();
  });
});
