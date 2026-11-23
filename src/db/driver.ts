/** Selección de driver compartida por `index.ts` y `migrate.ts`. Nunca conecta al importarse. */
export type ConfigDb = { modo: "pglite"; directorio: string } | { modo: "neon"; url: string } | { modo: "memoria" };

/** Modo demostración (DEMO=1): sin DATABASE_URL postgres usa PGlite en memoria sembrada al arrancar, también en producción. */
export const esDemo = (fuente: NodeJS.ProcessEnv = process.env) => fuente.DEMO === "1";

export function configDb(url: string | undefined, produccion = process.env.NODE_ENV === "production", demo = esDemo()): ConfigDb {
  const local = url === undefined || url === "" || url.startsWith("pglite:");
  if (demo && local) return { modo: "memoria" };
  if (local && !produccion) {
    return { modo: "pglite", directorio: url?.slice("pglite:".length) || "./.pglite" };
  }
  if (!url || url.startsWith("pglite:")) throw new Error("DATABASE_URL es obligatoria en producción y no puede ser pglite:");
  return { modo: "neon", url };
}
