import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { NoEncontrado } from "@/modules/comun";
import { guardarSubidaLocal, TAMANO_MAX_SUBIDA } from "@/modules/subidas";
import { almacen, hayR2 } from "@/server/almacen";
import { respuestaError } from "@/server/respuesta";
import { actorActual } from "@/server/sesion";

export const dynamic = "force-dynamic";

/** Paso 2 en desarrollo (almacén en disco). Con R2 el navegador sube a la URL firmada y esta ruta no existe. */
export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    if (hayR2()) throw new NoEncontrado("No disponible");
    const actor = await actorActual();
    if (Number(req.headers.get("content-length") ?? 0) > TAMANO_MAX_SUBIDA) return NextResponse.json({ error: "El archivo pasa de 15 MB" }, { status: 413 });
    const bytes = new Uint8Array(await req.arrayBuffer());
    await guardarSubidaLocal(getDb(), actor, almacen(), (await params).id, bytes);
    return new NextResponse(null, { status: 200 });
  } catch (e) {
    return respuestaError(e, "PUT /api/subidas");
  }
}
