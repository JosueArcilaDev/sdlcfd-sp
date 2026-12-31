import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { pedirSubida, type PedirSubidaInput } from "@/modules/subidas";
import { almacen } from "@/server/almacen";
import { respuestaError } from "@/server/respuesta";
import { actorActual } from "@/server/sesion";

export const dynamic = "force-dynamic";

/** Paso 1 de la subida: crea el documento pendiente y devuelve dónde subir el archivo. */
export async function POST(req: Request) {
  try {
    const actor = await actorActual();
    const b = (await req.json().catch(() => ({}))) as Partial<PedirSubidaInput>;
    const r = await pedirSubida(getDb(), actor, almacen(), {
      ventaId: String(b.ventaId ?? ""), tipo: b.tipo as PedirSubidaInput["tipo"], pagoId: b.pagoId ? String(b.pagoId) : undefined,
      nombre: String(b.nombre ?? ""), mime: String(b.mime ?? ""), tamano: Number(b.tamano),
    });
    return NextResponse.json(r);
  } catch (e) {
    return respuestaError(e, "POST /api/subidas");
  }
}
