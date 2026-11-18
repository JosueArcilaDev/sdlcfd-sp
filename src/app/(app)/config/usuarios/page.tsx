import { notFound } from "next/navigation";
import { Card, PageHeader } from "@/components/ui";
import { getDb } from "@/db";
import { puede } from "@/modules/permisos";
import { listarUsuarios } from "@/modules/usuarios";
import { actorActual } from "@/server/sesion";
import { FilaAcciones, FormNuevoUsuario } from "./formularios";

export const dynamic = "force-dynamic";

export default async function UsuariosPage() {
  const actor = await actorActual();
  if (!puede(actor.rol, "usuarios.gestionar")) notFound();
  const usuarios = await listarUsuarios(getDb(), actor);
  return (
    <>
      <PageHeader title="Usuarios" subtitle="Quién puede ingresar al sistema y con qué rol." />
      <Card title="Nuevo usuario" className="mb-6"><FormNuevoUsuario /></Card>
      <Card title={`Usuarios (${usuarios.length})`}>
        <table className="w-full text-sm">
          <thead className="text-left text-xs text-black/50"><tr><th className="pb-2">Nombre</th><th>Correo</th><th>Rol</th><th>Estado</th><th /></tr></thead>
          <tbody>
            {usuarios.map((u) => (
              <tr key={u.id} className="border-t border-black/6 align-middle">
                <td className="py-2 font-medium">{u.nombre}</td>
                <td>{u.email}</td>
                <td>{u.rol}</td>
                <td>{u.activo ? "Activo" : "Desactivado"}</td>
                <td className="py-2"><FilaAcciones id={u.id} rol={u.rol} activo={u.activo} esYo={u.id === actor.usuarioId} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </>
  );
}
