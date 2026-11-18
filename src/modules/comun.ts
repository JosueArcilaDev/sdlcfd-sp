import { eq, sql } from "drizzle-orm";
import { bitacora, consecutivo } from "../db/schema";
import type { Db } from "../db/schema";

export type Rol = "gerencia" | "asesor" | "cartera" | "contabilidad";
export type Actor = { usuarioId: string; rol: Rol; nombre?: string };

/** Actor interno para render y tareas del sistema (solo lectura). */
export const SISTEMA: Actor = { usuarioId: "sistema", rol: "contabilidad" };

export class ErrorNegocio extends Error {
  constructor(mensaje: string) {
    super(mensaje);
    this.name = "ErrorNegocio";
  }
}
export class SinPermiso extends ErrorNegocio {
  constructor(mensaje: string) {
    super(mensaje);
    this.name = "SinPermiso";
  }
}
export class NoEncontrado extends ErrorNegocio {
  constructor(mensaje: string) {
    super(mensaje);
    this.name = "NoEncontrado";
  }
}

/** Ejecuta `fn` en una transacción e inserta la fila de bitácora en la misma transacción. */
export async function conAuditoria<T>(
  db: Db,
  actor: Actor,
  meta: { accion: string; entidad: string },
  fn: (tx: Db) => Promise<{ resultado: T; entidadId: string; antes?: unknown; despues?: unknown }>,
): Promise<T> {
  return db.transaction(async (tx) => {
    const t = tx as unknown as Db;
    const { resultado, entidadId, antes, despues } = await fn(t);
    await t.insert(bitacora).values({
      usuarioId: actor.usuarioId,
      accion: meta.accion,
      entidad: meta.entidad,
      entidadId,
      antes: antes ?? null,
      despues: despues ?? null,
    });
    return resultado;
  });
}

/** Consume el siguiente número del tipo (atómico) y lo devuelve con prefijo y relleno. */
export async function siguienteConsecutivo(tx: Db, tipo: "recibo" | "promesa" | "otrosi"): Promise<string> {
  const [fila] = await tx
    .update(consecutivo)
    .set({ siguiente: sql`${consecutivo.siguiente} + 1` })
    .where(eq(consecutivo.tipo, tipo))
    .returning({ prefijo: consecutivo.prefijo, siguiente: consecutivo.siguiente, ancho: consecutivo.ancho });
  if (!fila) throw new Error(`Falta la fila de consecutivo para "${tipo}" (configuración)`);
  return fila.prefijo + String(fila.siguiente - 1).padStart(fila.ancho, "0");
}
