import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { venta } from "@/db/schema";
import { NoEncontrado } from "@/modules/comun";
import { cargarVenta } from "@/modules/lectura";
import { puede } from "@/modules/permisos";
import { depsPdf, renderizarPdf } from "@/server/pdf";
import { actorActual } from "@/server/sesion";
import { firmarToken } from "@/server/token-interno";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const FECHA = /^\d{4}-\d{2}-\d{2}$/;
const noEncontrado = () => NextResponse.json({ error: "Desprendible no encontrado" }, { status: 404 });

/**
 * PDF del desprendible histórico de una venta entre dos fechas. Es un reporte: no se guarda ni lleva
 * consecutivo. Solo para quien ve todas las ventas (gerencia, cartera, contabilidad); los demás, 404.
 */
export async function GET(req: Request, { params }: { params: Promise<{ ventaId: string }> }) {
  const { ventaId } = await params;
  const actor = await actorActual();
  if (!puede(actor.rol, "ventas.ver_todas")) return noEncontrado();
  const url = new URL(req.url);
  const desde = url.searchParams.get("desde") ?? "";
  const hasta = url.searchParams.get("hasta") ?? "";
  if (!FECHA.test(desde) || !FECHA.test(hasta) || desde > hasta) {
    return NextResponse.json({ error: "Rango de fechas inválido" }, { status: 400 });
  }
  const db = getDb();
  try {
    const v = await cargarVenta(db, actor, ventaId);
    const [{ proyectoId }] = await db.select({ proyectoId: venta.proyectoId }).from(venta).where(eq(venta.id, ventaId));
    const ruta = `/reportes/intereses/${ventaId}`;
    const q = new URLSearchParams({ desde, hasta, proyecto: proyectoId, t: firmarToken(ruta, 120) });
    const bytes = await renderizarPdf(`${depsPdf().baseUrl.replace(/\/$/, "")}${ruta}?${q}`);
    return new Response(bytes as BodyInit, {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename="desprendible-${v.codigo}-${desde}-a-${hasta}.pdf"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (e) {
    if (e instanceof NoEncontrado) return noEncontrado();
    console.error("[GET /api/reportes/desprendible]", e);
    return NextResponse.json({ error: "No se pudo generar el PDF" }, { status: 500 });
  }
}
