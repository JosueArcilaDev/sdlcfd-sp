import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { documento } from "@/db/schema";
import { eq } from "drizzle-orm";
import { NoEncontrado } from "@/modules/comun";
import { obtenerPdf } from "@/modules/documentos";
import { cargarVenta } from "@/modules/lectura";
import { depsPdf } from "@/server/pdf";
import { actorActual } from "@/server/sesion";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const noEncontrado = () => NextResponse.json({ error: "Documento no encontrado" }, { status: 404 });

/** PDF guardado del documento; lo genera si falta. Solo si el actor puede ver la venta. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const actor = await actorActual();
  const db = getDb();
  try {
    const [d] = /^[0-9a-f-]{36}$/i.test(id) ? await db.select({ ventaId: documento.ventaId }).from(documento).where(eq(documento.id, id)) : [];
    if (!d) return noEncontrado();
    await cargarVenta(db, actor, d.ventaId);
    const { numero, bytes } = await obtenerPdf(db, id, depsPdf());
    return new Response(bytes as BodyInit, {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename="${numero}.pdf"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (e) {
    if (e instanceof NoEncontrado) return noEncontrado();
    console.error("[GET /api/documentos]", e);
    return NextResponse.json({ error: "No se pudo generar el PDF" }, { status: 500 });
  }
}
