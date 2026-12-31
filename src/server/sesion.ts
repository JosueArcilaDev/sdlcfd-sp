import { and, asc, eq } from "drizzle-orm";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { getDb } from "../db";
import { proyecto } from "../db/schema";
import { ErrorNegocio, SISTEMA, type Actor, type Rol } from "../modules/comun";
import { getAuth } from "./auth";

const ROLES: readonly string[] = ["gerencia", "asesor", "cartera", "contabilidad"];

/** Actor de la sesión actual; sin sesión (o usuario bloqueado) redirige a /ingresar. */
export async function actorActual(): Promise<Actor> {
  // El middleware fija esta cabecera solo tras verificar el token interno de la ruta (y borra la del cliente).
  if ((await headers()).get("x-render-interno") === "1") return SISTEMA;
  const sesion = await getAuth().api.getSession({ headers: await headers() });
  const u = sesion?.user as { id: string; name: string; role?: string | null; banned?: boolean | null } | undefined;
  if (!u || u.banned || !u.role || !ROLES.includes(u.role)) redirect("/ingresar");
  return { usuarioId: u.id, rol: u.role as Rol, nombre: u.name };
}

/** Proyecto activo: el de la cookie `proyecto` si existe y está activo; si no, el primero activo por nombre. */
export async function proyectoActual(actor: Actor): Promise<string> {
  const db = getDb();
  // Render de PDF: el sistema no tiene cookie, usa el proyecto de la venta que indica el middleware.
  const deRender = actor.usuarioId === SISTEMA.usuarioId ? (await headers()).get("x-render-proyecto") : null;
  const deCookie = deRender ?? (await cookies()).get("proyecto")?.value;
  if (deCookie && /^[0-9a-f-]{36}$/i.test(deCookie)) {
    const [p] = await db.select({ id: proyecto.id }).from(proyecto).where(and(eq(proyecto.id, deCookie), eq(proyecto.activo, true)));
    if (p) return p.id;
  }
  const [primero] = await db.select({ id: proyecto.id }).from(proyecto).where(eq(proyecto.activo, true)).orderBy(asc(proyecto.nombre)).limit(1);
  if (!primero) throw new ErrorNegocio("No hay proyectos activos");
  return primero.id;
}

/** Etapa elegida en el menú (cookie `etapa`), sin validar: cargarDatos la valida contra el proyecto. */
export async function etapaActual(): Promise<string> {
  return (await cookies()).get("etapa")?.value ?? "";
}
