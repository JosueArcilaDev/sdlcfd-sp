"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { getDb } from "@/db";
import { proyecto } from "@/db/schema";
import { hoyBogota } from "@/lib/fecha";
import type { AccionUI, ResultadoAccion } from "@/lib/store";
import { crearCliente, crearProyecto, editarEmpresa, editarLote, editarProyecto, liberarSeparacion, reemplazarPlano, separarLote } from "@/modules/catalogo";
import { asignarManzana, crearEtapa, eliminarEtapa, moverEtapa, renombrarEtapa } from "@/modules/etapas";
import { ErrorNegocio, type Actor } from "@/modules/comun";
import { registrarAbonoExtra, registrarPago, reversarPago } from "@/modules/pagos";
import { crearVenta, marcarPromesaFirmada, refinanciarVenta } from "@/modules/ventas";
import { actorActual, proyectoActual } from "./sesion";

const UN_ANIO = 60 * 60 * 24 * 365;

async function aplicar(actor: Actor, proyectoId: string, hoy: string, a: AccionUI): Promise<string | undefined> {
  const db = getDb();
  switch (a.type) {
    case "crearCliente":
      return (await crearCliente(db, actor, a.cliente)).id;
    case "crearVenta":
      return (await crearVenta(db, actor, { ...a.input, proyectoId, hoy, claveIdempotencia: a.claveIdempotencia })).ventaId;
    case "separar":
      return (await separarLote(db, actor, { proyectoId, codigo: a.loteId, clienteId: a.clienteId, valor: a.valor, hoy })).id;
    case "liberar":
      await liberarSeparacion(db, actor, { proyectoId, codigo: a.loteId });
      return undefined;
    case "pagar":
      return (await registrarPago(db, actor, { ventaId: a.ventaId, monto: a.monto, fecha: a.fecha, medio: a.medio, hoy, claveIdempotencia: a.claveIdempotencia })).pagoId;
    case "abonoExtra":
      return (await registrarAbonoExtra(db, actor, { ventaId: a.ventaId, monto: a.monto, fecha: a.fecha, medio: a.medio, hoy, claveIdempotencia: a.claveIdempotencia })).pagoId;
    case "refinanciar":
      await refinanciarVenta(db, actor, { ventaId: a.ventaId, input: { ...a.input, hoy } });
      return undefined;
    case "reversar":
      return (await reversarPago(db, actor, { pagoId: a.pagoId, motivo: a.motivo, hoy })).pagoId;
    case "reemplazarPlano":
      await reemplazarPlano(db, actor, proyectoId, a.svg);
      return undefined;
    case "editarEmpresa":
      await editarEmpresa(db, actor, a.empresa);
      return undefined;
    case "editarProyecto":
      await editarProyecto(db, actor, proyectoId, a.proyecto);
      return undefined;
    case "crearProyecto":
      return (await crearProyecto(db, actor, { ...a.proyecto, planoSvg: a.planoSvg })).id;
    case "editarLote":
      await editarLote(db, actor, proyectoId, a.loteId, a.cambios);
      return undefined;
    case "cambiarProyecto": {
      const id = /^[0-9a-f-]{36}$/i.test(a.proyectoId) ? a.proyectoId : "";
      const [p] = id ? await db.select({ id: proyecto.id }).from(proyecto).where(and(eq(proyecto.id, id), eq(proyecto.activo, true))) : [];
      if (!p) throw new ErrorNegocio("Proyecto no encontrado");
      const jar = await cookies();
      jar.set("proyecto", p.id, { httpOnly: true, sameSite: "lax", path: "/", maxAge: UN_ANIO });
      jar.delete("etapa");
      return p.id;
    }
    case "marcarPromesaFirmada":
      await marcarPromesaFirmada(db, actor, { ventaId: a.ventaId, firmada: a.firmada, fecha: a.fecha, hoy });
      return undefined;
    case "cambiarEtapa":
      (await cookies()).set("etapa", String(a.etapaId ?? "").slice(0, 64), { httpOnly: true, sameSite: "lax", path: "/", maxAge: UN_ANIO });
      return undefined;
    case "crearEtapa":
      return (await crearEtapa(db, actor, proyectoId, a.nombre)).id;
    case "renombrarEtapa":
      await renombrarEtapa(db, actor, proyectoId, a.etapaId, a.nombre);
      return undefined;
    case "moverEtapa":
      await moverEtapa(db, actor, proyectoId, a.etapaId, a.direccion);
      return undefined;
    case "eliminarEtapa":
      await eliminarEtapa(db, actor, proyectoId, a.etapaId);
      return undefined;
    case "asignarManzana":
      return String((await asignarManzana(db, actor, proyectoId, a.manzana, a.etapaId)).lotes);
  }
}

/** Ejecuta una mutación de la UI con el usuario de la sesión, sobre el proyecto activo y con la fecha de Bogotá. */
export async function ejecutar(accion: AccionUI): Promise<ResultadoAccion> {
  const actor = await actorActual();
  try {
    const proyectoId = await proyectoActual(actor);
    const id = await aplicar(actor, proyectoId, hoyBogota(), accion);
    revalidatePath("/", "layout");
    return id ? { ok: true, id } : { ok: true };
  } catch (e) {
    if (e instanceof ErrorNegocio) return { ok: false, error: e.message };
    console.error(`[ejecutar ${accion?.type}]`, e);
    return { ok: false, error: "No se pudo completar la operación" };
  }
}

/** Cambia el proyecto activo (cookie `proyecto`). */
export async function cambiarProyecto(proyectoId: string): Promise<ResultadoAccion> {
  return ejecutar({ type: "cambiarProyecto", proyectoId });
}
