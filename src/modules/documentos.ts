import { createHash } from "node:crypto";
import { eq } from "drizzle-orm";
import { documento } from "../db/schema";
import type { Db } from "../db/schema";
import { venta } from "../db/schema";
import { NoEncontrado } from "./errores";
import { firmarToken } from "../server/token-interno";
import type { Almacen } from "../server/almacen";

export type DepsPdf = {
  almacen: Almacen;
  renderizar: (url: string) => Promise<Uint8Array>;
  baseUrl: string;
};

type Doc = typeof documento.$inferSelect;

/** Ruta de la página que se imprime para cada tipo de documento (el otrosí se materializa en la tabla vigente). */
export function rutaDocumento(d: Pick<Doc, "tipo" | "ventaId" | "pagoId">): string {
  switch (d.tipo) {
    case "promesa": return `/ventas/${d.ventaId}/promesa`;
    case "recibo": return `/ventas/${d.ventaId}/recibo/${d.pagoId}`;
    case "tabla":
    case "otrosi": return `/ventas/${d.ventaId}/tabla`;
    case "soporte_pago":
    case "promesa_firmada": throw new Error(`El documento ${d.tipo} es un archivo subido: no se genera`);
  }
}

export const claveDocumento = (d: Pick<Doc, "tipo" | "numero">) => `documentos/${d.tipo}/${d.numero}.pdf`;
export const claveAnulado = (d: Pick<Doc, "numero">) => `documentos/recibo/${d.numero}-anulado.pdf`;

async function cargar(db: Db, documentoId: string): Promise<{ d: Doc; proyectoId: string }> {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(documentoId)) throw new NoEncontrado("Documento no encontrado");
  const [fila] = await db
    .select({ d: documento, proyectoId: venta.proyectoId })
    .from(documento)
    .innerJoin(venta, eq(venta.id, documento.ventaId))
    .where(eq(documento.id, documentoId));
  if (!fila) throw new NoEncontrado("Documento no encontrado");
  return fila;
}

async function renderizar(d: Doc, proyectoId: string, deps: DepsPdf): Promise<Uint8Array> {
  const ruta = rutaDocumento(d);
  const url = `${deps.baseUrl.replace(/\/$/, "")}${ruta}?proyecto=${proyectoId}&t=${firmarToken(ruta, 120)}`;
  return deps.renderizar(url);
}

/** Genera y guarda el PDF del documento si aún no existe (no hace nada si ya tiene `r2_key`). */
export async function generarPdf(db: Db, documentoId: string, deps: DepsPdf): Promise<void> {
  const { d, proyectoId } = await cargar(db, documentoId);
  if (d.r2Key) return;
  const bytes = await renderizar(d, proyectoId, deps);
  const key = claveDocumento(d);
  await deps.almacen.put(key, bytes, "application/pdf");
  await db
    .update(documento)
    .set({ r2Key: key, sha256: createHash("sha256").update(bytes).digest("hex"), generadoAt: new Date() })
    .where(eq(documento.id, documentoId));
}

/**
 * Bytes del PDF del documento (lo genera si falta). Un recibo anulado después de generarse
 * se vuelve a renderizar una vez, con la marca ANULADO, en una clave aparte (el original no se toca).
 */
export async function obtenerPdf(db: Db, documentoId: string, deps: DepsPdf): Promise<{ numero: string; bytes: Uint8Array }> {
  let { d, proyectoId } = await cargar(db, documentoId);
  if (!d.r2Key) {
    await generarPdf(db, documentoId, deps);
    ({ d, proyectoId } = await cargar(db, documentoId));
    if (!d.r2Key) throw new Error("No se pudo generar el PDF");
  }
  const key = d.r2Key;
  let bytes: Uint8Array | null;
  if (d.tipo === "recibo" && d.anulado && key === claveDocumento(d)) {
    const kAnulado = claveAnulado(d);
    bytes = await deps.almacen.get(kAnulado);
    if (!bytes) {
      bytes = await renderizar(d, proyectoId, deps);
      await deps.almacen.put(kAnulado, bytes, "application/pdf");
    }
    return { numero: `${d.numero}-anulado`, bytes };
  }
  bytes = await deps.almacen.get(key);
  if (!bytes) {
    // El registro existe pero el archivo no: se regenera.
    bytes = await renderizar(d, proyectoId, deps);
    await deps.almacen.put(key, bytes, "application/pdf");
  }
  return { numero: d.numero, bytes };
}
