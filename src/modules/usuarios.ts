import { asc, eq } from "drizzle-orm";
import { z } from "zod";
import { session, user } from "../db/schema";
import type { Db } from "../db/schema";
import { APIError } from "better-auth/api";
import { env } from "../env";
import { crearAuth, type Auth } from "../server/auth";
import { conAuditoria, ErrorNegocio, NoEncontrado, type Actor, type Rol } from "./comun";
import { exigir } from "./permisos";

const ROLES = ["gerencia", "asesor", "cartera", "contabilidad"] as const;
const rolSchema = z.enum(ROLES, { error: "Rol inválido" });

const crearSchema = z.object({
  nombre: z.string().trim().min(1, "El nombre es obligatorio"),
  email: z.string().trim().toLowerCase().pipe(z.email("Correo inválido")),
  rol: rolSchema,
  clave: z.string().min(8, "La contraseña debe tener al menos 8 caracteres"),
});
const cambiarRolSchema = z.object({ usuarioId: z.string().min(1), rol: rolSchema });
const desactivarSchema = z.object({ usuarioId: z.string().min(1) });

function validar<S extends z.ZodType>(esquema: S, datos: unknown): z.output<S> {
  const r = esquema.safeParse(datos);
  if (!r.success) throw new ErrorNegocio(r.error.issues.map((i) => i.message).join("; "));
  return r.data;
}

/** Traduce SOLO los errores de Better Auth (APIError) a ErrorNegocio; cualquier otro error se relanza tal cual. */
async function conAuth<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    if (!(e instanceof APIError)) throw e;
    const msg = e.body?.message ?? e.message;
    throw new ErrorNegocio(/exist/i.test(msg) ? "Ya existe un usuario con ese correo" : msg);
  }
}

export type UsuarioListado = { id: string; nombre: string; email: string; rol: Rol; activo: boolean };

export async function listarUsuarios(db: Db, actor: Actor): Promise<UsuarioListado[]> {
  exigir(actor, "usuarios.gestionar");
  const filas = await db.select().from(user).orderBy(asc(user.name));
  return filas.map((u) => ({ id: u.id, nombre: u.name, email: u.email, rol: (u.role ?? "asesor") as Rol, activo: !u.banned }));
}

/**
 * Todo ocurre dentro de la transacción de `conAuditoria` (cambio + bitácora atómicos). La creación usa
 * createUser del plugin admin de Better Auth montado sobre la propia transacción (crearAuth(tx)), que hashea la clave;
 * setRole/banUser del plugin exigen una sesión HTTP, así que el rol y el bloqueo se escriben directamente.
 */
export async function crearUsuario(
  db: Db,
  actor: Actor,
  entrada: { nombre: string; email: string; rol: Rol; clave: string },
  /** Por defecto lee BETTER_AUTH_SECRET/BETTER_AUTH_URL del entorno validado; las pruebas inyectan sus propios valores (o un `crear` falso). */
  opciones: { secret?: string; baseURL?: string; crear?: (tx: Db) => Pick<Auth, "api"> } = { secret: env.BETTER_AUTH_SECRET, baseURL: env.BETTER_AUTH_URL },
) {
  exigir(actor, "usuarios.gestionar");
  const { nombre, email, rol, clave } = validar(crearSchema, entrada);
  return conAuditoria(db, actor, { accion: "usuario.crear", entidad: "user" }, async (tx) => {
    const creado = await conAuth(() => (opciones.crear ?? ((t) => crearAuth(t, opciones)))(tx).api.createUser({ body: { name: nombre, email, password: clave, role: rol } }));
    return { resultado: { usuarioId: creado.user.id }, entidadId: creado.user.id, despues: { nombre, email, rol } };
  });
}

async function cargar(db: Db, usuarioId: string) {
  const [u] = await db.select().from(user).where(eq(user.id, usuarioId));
  if (!u) throw new NoEncontrado("Usuario no encontrado");
  return u;
}

export async function cambiarRol(db: Db, actor: Actor, entrada: { usuarioId: string; rol: Rol }) {
  exigir(actor, "usuarios.gestionar");
  const { usuarioId, rol } = validar(cambiarRolSchema, entrada);
  if (usuarioId === actor.usuarioId) throw new ErrorNegocio("No puede cambiar su propio rol");
  return conAuditoria(db, actor, { accion: "usuario.cambiar_rol", entidad: "user" }, async (tx) => {
    const antes = await cargar(tx, usuarioId);
    await tx.update(user).set({ role: rol }).where(eq(user.id, usuarioId));
    return { resultado: undefined, entidadId: usuarioId, antes: { rol: antes.role }, despues: { rol } };
  });
}

export async function desactivarUsuario(db: Db, actor: Actor, entrada: { usuarioId: string }) {
  exigir(actor, "usuarios.gestionar");
  const { usuarioId } = validar(desactivarSchema, entrada);
  if (usuarioId === actor.usuarioId) throw new ErrorNegocio("No puede desactivar su propio usuario");
  return conAuditoria(db, actor, { accion: "usuario.desactivar", entidad: "user" }, async (tx) => {
    await cargar(tx, usuarioId);
    // Mismo efecto que banUser del plugin admin (que exige una sesión HTTP): bloquea el ingreso y cierra sesiones abiertas.
    await tx.update(user).set({ banned: true, banReason: "Desactivado por gerencia", banExpires: null }).where(eq(user.id, usuarioId));
    await tx.delete(session).where(eq(session.userId, usuarioId));
    return { resultado: undefined, entidadId: usuarioId, antes: { activo: true }, despues: { activo: false } };
  });
}
