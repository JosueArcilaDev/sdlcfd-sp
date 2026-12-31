import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { documento } from "@/db/schema";
import { eq } from "drizzle-orm";
import { NoEncontrado } from "@/modules/comun";
import { obtenerPdf } from "@/modules/documentos";
import { cargarVenta } from "@/modules/lectura";
import { almacen } from "@/server/almacen";
import { depsPdf } from "@/server/pdf";
import { actorActual } from "@/server/sesion";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const noEncontrado = () => NextResponse.json({ error: "Documento no encontrado" }, { status: 404 });

/**
 * PDF guardado del documento; lo genera si falta. Los archivos subidos (voucher, promesa firmada) se
 * devuelven tal cual, con su tipo, y nunca se generan. Solo si el actor puede ver la venta.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const actor = await actorActual();
  const db = getDb();
  try {
    const [d] = /^[0-9a-f-]{36}$/i.test(id)
      ? await db.select({ ventaId: documento.ventaId, origen: documento.origen, generadoAt: documento.generadoAt, r2Key: documento.r2Key, mime: documento.mime, nombreArchivo: documento.nombreArchivo }).from(documento).where(eq(documento.id, id))
      : [];
    if (!d) return noEncontrado();
    await cargarVenta(db, actor, d.ventaId);
    if (d.origen === "subido") {
      const bytes = d.generadoAt && d.r2Key ? await almacen().get(d.r2Key) : null;
      if (!bytes) return noEncontrado();
      const nombre = (d.nombreArchivo ?? "archivo").replace(/["\\\r\n]/g, "");
      const ascii = nombre.normalize("NFD").replace(/[^\x20-\x7e]/g, "") || "archivo";
      return new Response(bytes as BodyInit, {
        headers: {
          "Content-Type": d.mime ?? "application/octet-stream",
          "Content-Disposition": `inline; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(nombre)}`,
          "Cache-Control": "private, no-store",
          "X-Content-Type-Options": "nosniff",
        },
      });
    }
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
