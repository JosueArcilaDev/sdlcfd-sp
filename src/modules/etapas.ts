import { and, asc, count, eq, max } from "drizzle-orm";
import { etapa, lote } from "../db/schema";
import type { Db } from "../db/schema";
import { esViolacionUnica } from "./catalogo";
import { conAuditoria, ErrorNegocio, NoEncontrado, type Actor } from "./comun";
import { exigir } from "./permisos";

/** Etapas de venta de un proyecto: agrupan lotes de un mismo plano. Solo gerencia las administra. */

function nombreValido(nombre: string): string {
  const n = (nombre ?? "").trim();
  if (!n) throw new ErrorNegocio("El nombre es obligatorio");
  return n;
}

async function etapaDelProyecto(tx: Db, proyectoId: string, etapaId: string) {
  const ok = /^[0-9a-f-]{36}$/i.test(etapaId);
  const [e] = ok ? await tx.select().from(etapa).where(and(eq(etapa.id, etapaId), eq(etapa.proyectoId, proyectoId))) : [];
  if (!e) throw new NoEncontrado("Etapa no encontrada");
  return e;
}

async function conNombreUnico<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    if (esViolacionUnica(e)) throw new ErrorNegocio("Ya existe una etapa con ese nombre");
    throw e;
  }
}

export async function crearEtapa(db: Db, actor: Actor, proyectoId: string, nombre: string): Promise<{ id: string }> {
  exigir(actor, "config.editar");
  const n = nombreValido(nombre);
  return conNombreUnico(() =>
    conAuditoria(db, actor, { accion: "crearEtapa", entidad: "etapa" }, async (tx) => {
      const [{ ultimo }] = await tx.select({ ultimo: max(etapa.orden) }).from(etapa).where(eq(etapa.proyectoId, proyectoId));
      const [e] = await tx.insert(etapa).values({ proyectoId, nombre: n, orden: (ultimo ?? 0) + 1 }).returning();
      return { resultado: { id: e.id }, entidadId: e.id, despues: { nombre: e.nombre, orden: e.orden } };
    }),
  );
}

export async function renombrarEtapa(db: Db, actor: Actor, proyectoId: string, etapaId: string, nombre: string): Promise<void> {
  exigir(actor, "config.editar");
  const n = nombreValido(nombre);
  await conNombreUnico(() =>
    conAuditoria(db, actor, { accion: "renombrarEtapa", entidad: "etapa" }, async (tx) => {
      const e = await etapaDelProyecto(tx, proyectoId, etapaId);
      await tx.update(etapa).set({ nombre: n }).where(eq(etapa.id, e.id));
      return { resultado: undefined, entidadId: e.id, antes: { nombre: e.nombre }, despues: { nombre: n } };
    }),
  );
}

export async function moverEtapa(db: Db, actor: Actor, proyectoId: string, etapaId: string, direccion: "subir" | "bajar"): Promise<void> {
  exigir(actor, "config.editar");
  await conAuditoria(db, actor, { accion: "moverEtapa", entidad: "etapa" }, async (tx) => {
    const e = await etapaDelProyecto(tx, proyectoId, etapaId);
    const todas = await tx.select().from(etapa).where(eq(etapa.proyectoId, proyectoId)).orderBy(asc(etapa.orden));
    const i = todas.findIndex((x) => x.id === e.id);
    const vecina = todas[direccion === "subir" ? i - 1 : i + 1];
    if (vecina) {
      await tx.update(etapa).set({ orden: vecina.orden }).where(eq(etapa.id, e.id));
      await tx.update(etapa).set({ orden: e.orden }).where(eq(etapa.id, vecina.id));
    }
    return { resultado: undefined, entidadId: e.id, antes: { orden: e.orden }, despues: { orden: vecina?.orden ?? e.orden } };
  });
}

export async function eliminarEtapa(db: Db, actor: Actor, proyectoId: string, etapaId: string): Promise<void> {
  exigir(actor, "config.editar");
  await conAuditoria(db, actor, { accion: "eliminarEtapa", entidad: "etapa" }, async (tx) => {
    const e = await etapaDelProyecto(tx, proyectoId, etapaId);
    const [{ n }] = await tx.select({ n: count() }).from(lote).where(eq(lote.etapaId, e.id));
    if (n > 0) throw new ErrorNegocio(`La etapa tiene ${n} ${n === 1 ? "lote" : "lotes"}; reasígnalos antes de eliminarla`);
    await tx.delete(etapa).where(eq(etapa.id, e.id));
    return { resultado: undefined, entidadId: e.id, antes: { nombre: e.nombre, orden: e.orden } };
  });
}

/** Pasa todos los lotes de la manzana a la etapa (`null` = sin etapa). */
export async function asignarManzana(db: Db, actor: Actor, proyectoId: string, manzana: string, etapaId: string | null): Promise<{ lotes: number }> {
  exigir(actor, "config.editar");
  return conAuditoria(db, actor, { accion: "asignarManzana", entidad: "lote" }, async (tx) => {
    if (etapaId !== null) await etapaDelProyecto(tx, proyectoId, etapaId);
    const filas = await tx
      .update(lote)
      .set({ etapaId })
      .where(and(eq(lote.proyectoId, proyectoId), eq(lote.manzana, manzana)))
      .returning({ id: lote.id });
    if (!filas.length) throw new ErrorNegocio(`La manzana ${manzana} no tiene lotes`);
    return { resultado: { lotes: filas.length }, entidadId: proyectoId, despues: { manzana, etapaId, lotes: filas.length } };
  });
}
