import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { admin } from "better-auth/plugins";
import { adminAc, defaultStatements } from "better-auth/plugins/admin/access";
import { createAccessControl } from "better-auth/plugins/access";
import { env } from "../env";
import { getDb } from "../db";
import * as schema from "../db/schema";
import type { Db } from "../db/schema";

const ac = createAccessControl(defaultStatements);
/** Roles del sistema; los permisos de negocio viven en `modules/permisos.ts`, aquí solo gerencia administra usuarios. */
const roles = {
  gerencia: ac.newRole({ ...adminAc.statements }),
  asesor: ac.newRole({}),
  cartera: ac.newRole({}),
  contabilidad: ac.newRole({}),
};

export const DURACION_SESION_SEGUNDOS = 60 * 60 * 12;

/**
 * Crea una instancia de Better Auth sobre `db` (también acepta una transacción).
 * Sin `opciones`, Better Auth lee BETTER_AUTH_SECRET/BETTER_AUTH_URL del entorno por sí mismo.
 */
export function crearAuth(db: Db, opciones: { secret?: string; baseURL?: string } = {}) {
  return betterAuth({
    secret: opciones.secret,
    baseURL: opciones.baseURL,
    database: drizzleAdapter(db, { provider: "pg", schema }),
    emailAndPassword: { enabled: true, disableSignUp: true },
    session: { expiresIn: DURACION_SESION_SEGUNDOS },
    plugins: [admin({ ac, roles, adminRoles: ["gerencia"], defaultRole: "asesor" }), nextCookies()],
  });
}

export type Auth = ReturnType<typeof crearAuth>;

let instancia: Auth | undefined;

/** Instancia de la aplicación: se crea al primer uso (no al importar, para que `next build` no necesite BD ni variables). */
export function getAuth(): Auth {
  instancia ??= crearAuth(getDb(), { secret: env.BETTER_AUTH_SECRET, baseURL: env.BETTER_AUTH_URL });
  return instancia;
}

/** `auth` de lectura diferida. */
export const auth: Auth = new Proxy({} as Auth, {
  get(_, propiedad) {
    const real = getAuth();
    const valor = Reflect.get(real, propiedad, real);
    return typeof valor === "function" ? valor.bind(real) : valor;
  },
});
