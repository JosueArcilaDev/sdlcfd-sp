import { z } from "zod";

const esProduccion = () => process.env.NODE_ENV === "production";

/** En modo demostración (DEMO=1) no se exige R2 ni DATABASE_URL (sin ella, la BD es PGlite en memoria). */
function esquema(produccion: boolean, demo = false) {
  const obligatoriaEnProduccion = produccion && !demo ? z.string().min(1) : z.string().min(1).optional();
  return z.object({
    // En desarrollo puede faltar o empezar por "pglite:".
    DATABASE_URL: obligatoriaEnProduccion,
    DATABASE_URL_DIRECT: z.string().min(1).optional(),
    BETTER_AUTH_SECRET: z.string().min(1),
    BETTER_AUTH_URL: z.string().url(),
    R2_ACCOUNT_ID: obligatoriaEnProduccion,
    R2_ACCESS_KEY_ID: obligatoriaEnProduccion,
    R2_SECRET_ACCESS_KEY: obligatoriaEnProduccion,
    R2_BUCKET: obligatoriaEnProduccion,
    TOKEN_INTERNO_SECRET: z.string().min(1),
    CHROME_PATH: z.string().min(1).optional(),
  });
}

export type Env = z.infer<ReturnType<typeof esquema>>;

let cache: Env | undefined;

/** Valida las variables de entorno (solo al primer acceso, no al importar). */
export function leerEnv(fuente: NodeJS.ProcessEnv = process.env, produccion = esProduccion()): Env {
  const resultado = esquema(produccion, fuente.DEMO === "1").safeParse(fuente);
  if (!resultado.success) {
    const detalle = resultado.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
    throw new Error(`Variables de entorno inválidas: ${detalle}`);
  }
  return resultado.data;
}

/** Objeto `env` de lectura diferida: se valida al leer la primera propiedad. */
export const env: Env = new Proxy({} as Env, {
  get(_, propiedad: string) {
    cache ??= leerEnv();
    return cache[propiedad as keyof Env];
  },
});
