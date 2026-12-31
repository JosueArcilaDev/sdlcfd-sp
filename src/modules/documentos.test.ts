import { randomUUID as uuid } from "node:crypto";
import { eq } from "drizzle-orm";
import { describe, expect, it, vi } from "vitest";
import { montarVentaR16 } from "../db/fixtures";
import { documento } from "../db/schema";
import type { Almacen } from "../server/almacen";
import { verificarToken } from "../server/token-interno";
import { claveAnulado, generarPdf, obtenerPdf, rutaDocumento, type DepsPdf } from "./documentos";
import { NoEncontrado, type Actor } from "./comun";
import { crearVenta } from "./ventas";

process.env.TOKEN_INTERNO_SECRET = "secreto-de-prueba";
const asesor: Actor = { usuarioId: "asesor-a", rol: "asesor" };

function memoria(): Almacen & { m: Map<string, Uint8Array> } {
  const m = new Map<string, Uint8Array>();
  return { m, put: async (k, d) => void m.set(k, d), get: async (k) => m.get(k) ?? null, urlSubida: async () => null, tamano: async (k) => m.get(k)?.length ?? null };
}
function deps() {
  let n = 0;
  const renderizar = vi.fn(async (_url: string) => new TextEncoder().encode(`%PDF-falso-${++n}`));
  const d: DepsPdf & { almacen: ReturnType<typeof memoria> } = { almacen: memoria(), renderizar, baseUrl: "http://app.test/" };
  return { d, renderizar };
}
async function escenario() {
  const { db, ventaR16 } = await montarVentaR16();
  const { ventaId } = await crearVenta(db, asesor, { ...ventaR16, hoy: "2024-10-11", claveIdempotencia: uuid() });
  const docs = await db.select().from(documento).where(eq(documento.ventaId, ventaId));
  return { db, ventaId, docs };
}

describe("generarPdf / obtenerPdf", () => {
  it("renderiza con token de la ruta exacta, guarda con consecutivo y registra sha256", async () => {
    const { db, ventaId, docs } = await escenario();
    const promesa = docs.find((d) => d.tipo === "promesa")!;
    const { d, renderizar } = deps();
    await generarPdf(db, promesa.id, d);
    const url = new URL(renderizar.mock.calls[0][0]);
    expect(url.pathname).toBe(`/ventas/${ventaId}/promesa`);
    expect(url.origin).toBe("http://app.test");
    expect(url.searchParams.get("proyecto")).toBeTruthy();
    expect(verificarToken(url.searchParams.get("t")!, url.pathname)).toBe(true);
    const [fila] = await db.select().from(documento).where(eq(documento.id, promesa.id));
    expect(fila.r2Key).toBe(`documentos/promesa/${promesa.numero}.pdf`);
    expect(fila.sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(fila.generadoAt).toBeInstanceOf(Date);
    expect(d.almacen.m.has(fila.r2Key!)).toBe(true);
  });

  it("no vuelve a renderizar si ya tiene r2_key y sirve siempre los mismos bytes", async () => {
    const { db, docs } = await escenario();
    const recibo = docs.find((x) => x.tipo === "recibo")!;
    const { d, renderizar } = deps();
    const a = await obtenerPdf(db, recibo.id, d);
    const b = await obtenerPdf(db, recibo.id, d);
    expect(renderizar).toHaveBeenCalledTimes(1);
    expect(Buffer.from(a.bytes).equals(Buffer.from(b.bytes))).toBe(true);
    expect(new URL(renderizar.mock.calls[0][0]).pathname).toBe(`/ventas/${recibo.ventaId}/recibo/${recibo.pagoId}`);
  });

  it("recibo anulado tras generarse: una sola regeneración en la clave -anulado", async () => {
    const { db, docs } = await escenario();
    const recibo = docs.find((x) => x.tipo === "recibo")!;
    const { d, renderizar } = deps();
    const original = await obtenerPdf(db, recibo.id, d);
    await db.update(documento).set({ anulado: true }).where(eq(documento.id, recibo.id));
    const x = await obtenerPdf(db, recibo.id, d);
    const y = await obtenerPdf(db, recibo.id, d);
    expect(renderizar).toHaveBeenCalledTimes(2);
    expect(x.numero).toBe(`${recibo.numero}-anulado`);
    expect(Buffer.from(x.bytes).equals(Buffer.from(y.bytes))).toBe(true);
    expect(Buffer.from(x.bytes).equals(Buffer.from(original.bytes))).toBe(false);
    expect(d.almacen.m.has(claveAnulado(recibo))).toBe(true);
    // el original no se tocó
    const [fila] = await db.select().from(documento).where(eq(documento.id, recibo.id));
    expect(Buffer.from(d.almacen.m.get(fila.r2Key!)!).equals(Buffer.from(original.bytes))).toBe(true);
  });

  it("documento inexistente o id inválido: NoEncontrado", async () => {
    const { db } = await escenario();
    await expect(obtenerPdf(db, uuid(), deps().d)).rejects.toBeInstanceOf(NoEncontrado);
    await expect(obtenerPdf(db, "x", deps().d)).rejects.toBeInstanceOf(NoEncontrado);
  });
});

describe("rutaDocumento", () => {
  it("los archivos subidos no tienen página que imprimir", () => {
    expect(() => rutaDocumento({ tipo: "promesa_firmada", ventaId: "v", pagoId: null })).toThrow(/subido/);
    expect(() => rutaDocumento({ tipo: "soporte_pago", ventaId: "v", pagoId: "p" })).toThrow(/subido/);
  });
});
