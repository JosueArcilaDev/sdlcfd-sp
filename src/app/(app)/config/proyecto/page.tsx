import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui";
import { puede } from "@/modules/permisos";
import { actorActual } from "@/server/sesion";
import { Etapas } from "./Etapas";
import { FormProyecto } from "./FormProyecto";

export const dynamic = "force-dynamic";

export default async function ProyectoPage() {
  const actor = await actorActual();
  if (!puede(actor.rol, "config.editar")) notFound();
  return (
    <>
      <PageHeader title="Proyecto" subtitle="Datos del proyecto activo, condiciones comerciales y tasa de mora." />
      <FormProyecto modo="editar" />
      <div className="mt-8">
        <Etapas />
      </div>
      {puede(actor.rol, "proyecto.crear") && (
        <div className="mt-8">
          <FormProyecto modo="crear" />
        </div>
      )}
    </>
  );
}
