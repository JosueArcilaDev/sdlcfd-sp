import { notFound } from "next/navigation";
import { getDb } from "@/db";
import { cargarVenta } from "@/modules/lectura";
import { NoEncontrado } from "@/modules/comun";
import { actorActual } from "@/server/sesion";

export const dynamic = "force-dynamic";

/** Las rutas de una venta ajena (otro asesor) o inexistente responden 404. */
export default async function VentaLayout({ children, params }: { children: React.ReactNode; params: Promise<{ id: string }> }) {
  const { id } = await params;
  const actor = await actorActual();
  try {
    await cargarVenta(getDb(), actor, id);
  } catch (e) {
    if (e instanceof NoEncontrado) notFound();
    throw e;
  }
  return children;
}
