/**
 * BD del modo demostración (DEMO=1): PGlite en memoria, una por instancia del servidor.
 * La primera consulta espera a que se apliquen las migraciones y se siembre la demo enmascarada; la preparación
 * corre una sola vez por instancia (promesa compartida). Al reiniciarse la instancia los datos vuelven a empezar.
 */
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { hoyBogota } from "../lib/fecha";
import * as schema from "./schema";
import type { Db } from "./schema";

/** Carpeta de migraciones: en Vercel viaja en el bundle gracias a `outputFileTracingIncludes` (next.config.mjs). */
export const CARPETA_MIGRACIONES = path.join(process.cwd(), "drizzle");

export function crearDbDemo(alFallar: () => void): Db {
  const pg = new PGlite();
  const interna = drizzle(pg, { schema, casing: "snake_case" }) as unknown as Db;
  let listo: Promise<void> | undefined;

  const preparar = () =>
    (listo ??= (async () => {
      const t0 = Date.now();
      await migrate(interna as never, { migrationsFolder: CARPETA_MIGRACIONES });
      console.log(`[demo] migraciones: ${Date.now() - t0} ms`);
      // Import diferido: la siembra usa módulos (usuarios → auth) que a su vez importan src/db.
      const { sembrarDemo } = await import("./sembrar-demo");
      await sembrarDemo(interna, { hoy: hoyBogota(), enmascarar: true, variedad: true, log: (m) => console.log(`[demo] ${m}`) });
      console.log(`[demo] BD en memoria lista en ${Date.now() - t0} ms`);
    })().catch((e) => {
      console.error("[demo] no se pudo preparar la BD en memoria", e);
      alFallar(); // la siguiente petición crea una instancia nueva
      throw e;
    }));

  // Cliente para la app: cada consulta espera la preparación; la siembra usa `interna` (sin esperar) y no se bloquea.
  const cliente = {
    query: async (...args: Parameters<PGlite["query"]>) => {
      await preparar();
      return pg.query(...args);
    },
    transaction: async (...args: Parameters<PGlite["transaction"]>) => {
      await preparar();
      return pg.transaction(...args);
    },
  };
  return drizzle({ client: cliente as unknown as PGlite, schema, casing: "snake_case" }) as unknown as Db;
}
