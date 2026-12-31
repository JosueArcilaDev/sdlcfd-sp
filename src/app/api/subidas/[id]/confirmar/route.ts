import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { confirmarSubida } from "@/modules/subidas";
import { almacen } from "@/server/almacen";
import { respuestaError } from "@/server/respuesta";
import { actorActual } from "@/server/sesion";

export const dynamic = "force-dynamic";

/** Paso 3: comprueba que el archivo llegó completo y lo deja guardado con la venta. */
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const actor = await actorActual();
    await confirmarSubida(getDb(), actor, almacen(), (await params).id);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return respuestaError(e, "POST /api/subidas/confirmar");
  }
}
