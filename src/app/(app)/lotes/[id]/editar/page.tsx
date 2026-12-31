import { and, eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { getDb } from "@/db";
import { lote } from "@/db/schema";
import { PageHeader } from "@/components/ui";
import { puede } from "@/modules/permisos";
import { actorActual, proyectoActual } from "@/server/sesion";
import { FormLote } from "./FormLote";

export const dynamic = "force-dynamic";

export default async function EditarLotePage({ params }: { params: Promise<{ id: string }> }) {
  const actor = await actorActual();
  if (!puede(actor.rol, "lote.editar")) notFound();
  const { id } = await params;
  const codigo = decodeURIComponent(id);
  const [l] = await getDb().select().from(lote).where(and(eq(lote.proyectoId, await proyectoActual(actor)), eq(lote.codigo, codigo)));
  if (!l) notFound();
  return (
    <>
      <PageHeader title={`Editar lote ${l.codigo}`} subtitle="Precio, medidas, linderos y datos registrales." />
      <FormLote
        codigo={l.codigo}
        inicial={{
          precio: l.precio, area: l.area, frente: l.frente, fondo: l.fondo, esquinero: l.esquinero, linderos: l.linderos,
          matricula: l.matricula, nomenclatura: l.nomenclatura, bloqueado: l.bloqueado, etapaId: l.etapaId,
        }}
      />
    </>
  );
}
