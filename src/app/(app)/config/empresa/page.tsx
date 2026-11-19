import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui";
import { puede } from "@/modules/permisos";
import { actorActual } from "@/server/sesion";
import { FormEmpresa } from "./FormEmpresa";

export const dynamic = "force-dynamic";

export default async function EmpresaPage() {
  const actor = await actorActual();
  if (!puede(actor.rol, "config.editar")) notFound();
  return (
    <>
      <PageHeader title="Datos de la empresa" subtitle="Aparecen en la promesa, los recibos y las fichas." />
      <FormEmpresa />
    </>
  );
}
