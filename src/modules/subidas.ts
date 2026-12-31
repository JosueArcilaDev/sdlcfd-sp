import { createHash, randomUUID } from "node:crypto";
import { and, count, eq, isNotNull, isNull, ne } from "drizzle-orm";
import { documento, pago, venta } from "../db/schema";
import type { Db } from "../db/schema";
import type { Almacen } from "../server/almacen";
import { conAuditoria, ErrorNegocio, NoEncontrado, type Actor } from "./comun";
import { cargarVenta } from "./lectura";
import { exigir, type Accion } from "./permisos";

/**
 * Archivos que sube el usuario (voucher de un pago, promesa firmada escaneada).
 * 1) pedirSubida crea el documento pendiente y da la URL de subida; 2) el navegador sube el archivo
 * directo (R2) o por la ruta local (disco); 3) confirmarSubida comprueba que llegó y lo deja listo.
 */

export type TipoSubida = "soporte_pago" | "promesa_firmada";

export const MIMES_SUBIDA: Record<string, string> = { "application/pdf": "pdf", "image/jpeg": "jpg", "image/png": "png" };
export const TAMANO_MAX_SUBIDA = 15 * 1024 * 1024;
const VIGENCIA_URL_S = 300;

const PERMISO: Record<TipoSubida, Accion> = { soporte_pago: "pago.registrar", promesa_firmada: "promesa.firmada" };

export type PedirSubidaInput = { ventaId: string; tipo: TipoSubida; pagoId?: string; nombre: string; mime: string; tamano: number };

const esUuid = (s: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);

export async function pedirSubida(db: Db, actor: Actor, almacen: Almacen, input: PedirSubidaInput): Promise<{ documentoId: string; url: string }> {
  const permiso = PERMISO[input.tipo];
  if (!permiso) throw new ErrorNegocio("Tipo de documento no permitido");
  exigir(actor, permiso);
  const ext = MIMES_SUBIDA[input.mime];
  if (!ext) throw new ErrorNegocio("Solo se aceptan archivos PDF, JPG o PNG");
  if (!Number.isInteger(input.tamano) || input.tamano <= 0) throw new ErrorNegocio("El archivo está vacío");
  if (input.tamano > TAMANO_MAX_SUBIDA) throw new ErrorNegocio("El archivo pasa de 15 MB");
  const nombre = (input.nombre ?? "").trim().slice(0, 200) || `archivo.${ext}`;
  await cargarVenta(db, actor, input.ventaId); // NoEncontrado si no existe o el actor no la puede ver

  let numero: string;
  let pagoId: string | null = null;
  if (input.tipo === "soporte_pago") {
    const [p] = input.pagoId && esUuid(input.pagoId)
      ? await db.select({ id: pago.id, recibo: pago.recibo }).from(pago).where(and(eq(pago.id, input.pagoId), eq(pago.ventaId, input.ventaId)))
      : [];
    if (!p) throw new ErrorNegocio("El voucher debe ir con un pago de esta venta");
    pagoId = p.id;
    const [{ n }] = await db.select({ n: count() }).from(documento).where(and(eq(documento.pagoId, p.id), eq(documento.tipo, "soporte_pago")));
    numero = `${p.recibo}-V${n + 1}`;
  } else {
    const [v] = await db.select({ codigo: venta.codigo }).from(venta).where(eq(venta.id, input.ventaId));
    const [{ n }] = await db.select({ n: count() }).from(documento).where(and(eq(documento.ventaId, input.ventaId), eq(documento.tipo, "promesa_firmada")));
    numero = `${v.codigo}-FIRMADA-${n + 1}`;
  }

  const id = randomUUID();
  const r2Key = `subidos/${input.ventaId}/${input.tipo}/${id}.${ext}`;
  await db.insert(documento).values({
    id, tipo: input.tipo, numero, ventaId: input.ventaId, pagoId, r2Key, origen: "subido",
    nombreArchivo: nombre, mime: input.mime, tamano: input.tamano, subidoPor: actor.usuarioId,
  });
  const url = (await almacen.urlSubida(r2Key, input.mime, VIGENCIA_URL_S)) ?? `/api/subidas/${id}`;
  return { documentoId: id, url };
}

/** Documento subido, todavía sin confirmar, de este actor; si no, NoEncontrado. */
async function pendienteDe(db: Db, actor: Actor, documentoId: string) {
  const [d] = esUuid(documentoId)
    ? await db.select().from(documento).where(and(
        eq(documento.id, documentoId), eq(documento.origen, "subido"), eq(documento.subidoPor, actor.usuarioId), isNull(documento.generadoAt),
      ))
    : [];
  if (!d || !d.r2Key || d.tamano == null) throw new NoEncontrado("Subida no encontrada");
  return d as typeof d & { r2Key: string; tamano: number };
}

/** Ruta local (desarrollo, almacén en disco): guarda los bytes en la clave del documento. */
export async function guardarSubidaLocal(db: Db, actor: Actor, almacen: Almacen, documentoId: string, bytes: Uint8Array): Promise<void> {
  const d = await pendienteDe(db, actor, documentoId);
  if (bytes.length > d.tamano) throw new ErrorNegocio("El archivo es más grande de lo declarado");
  await almacen.put(d.r2Key, bytes, d.mime ?? "application/octet-stream");
}

export async function confirmarSubida(db: Db, actor: Actor, almacen: Almacen, documentoId: string): Promise<void> {
  const d = await pendienteDe(db, actor, documentoId);
  const tamano = await almacen.tamano(d.r2Key);
  if (tamano == null) throw new ErrorNegocio("El archivo no llegó");
  if (tamano !== d.tamano) throw new ErrorNegocio("El archivo llegó incompleto; vuelva a subirlo");
  const bytes = await almacen.get(d.r2Key);
  if (!bytes) throw new ErrorNegocio("El archivo no llegó");
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  await conAuditoria(db, actor, { accion: "subirDocumento", entidad: "documento" }, async (tx) => {
    if (d.tipo === "promesa_firmada") {
      await tx.update(documento).set({ anulado: true }).where(and(
        eq(documento.ventaId, d.ventaId), eq(documento.tipo, "promesa_firmada"), isNotNull(documento.generadoAt), ne(documento.id, d.id),
      ));
    }
    if (d.tipo === "soporte_pago" && d.pagoId) {
      // Un voucher nuevo del mismo pago reemplaza al anterior, que se conserva anulado.
      await tx.update(documento).set({ anulado: true }).where(and(
        eq(documento.pagoId, d.pagoId), eq(documento.tipo, "soporte_pago"), isNotNull(documento.generadoAt), ne(documento.id, d.id),
      ));
    }
    await tx.update(documento).set({ sha256, generadoAt: new Date() }).where(eq(documento.id, d.id));
    return { resultado: undefined, entidadId: d.id, despues: { tipo: d.tipo, numero: d.numero, ventaId: d.ventaId, nombre: d.nombreArchivo, tamano: d.tamano } };
  });
}
