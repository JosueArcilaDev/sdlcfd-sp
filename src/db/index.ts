import { Pool, neonConfig } from "@neondatabase/serverless";
import { drizzle as drizzleNeon } from "drizzle-orm/neon-serverless";
import { drizzle as drizzlePglite } from "drizzle-orm/pglite";
import ws from "ws";
import { env } from "../env";
import { crearDbDemo } from "./demo";
import { configDb } from "./driver";
import * as schema from "./schema";
import type { Db } from "./schema";

/**
 * La instancia vive en `globalThis`: en `next dev` el HMR puede reevaluar este módulo, y dos PGlite abiertos
 * sobre el mismo directorio lo corromperían.
 */
const cache = globalThis as unknown as { __sdlcfdDb?: Db };

/** Crea la conexión la primera vez que se pide (no al importar: `next build` corre con NODE_ENV=production). */
export function getDb(): Db {
  if (cache.__sdlcfdDb) return cache.__sdlcfdDb;
  const cfg = configDb(env.DATABASE_URL);
  if (cfg.modo === "memoria") {
    cache.__sdlcfdDb = crearDbDemo(() => (cache.__sdlcfdDb = undefined));
  } else if (cfg.modo === "pglite") {
    cache.__sdlcfdDb = drizzlePglite(cfg.directorio, { schema, casing: "snake_case" }) as unknown as Db;
  } else {
    neonConfig.webSocketConstructor = ws;
    cache.__sdlcfdDb = drizzleNeon(new Pool({ connectionString: cfg.url }), { schema, casing: "snake_case" }) as unknown as Db;
  }
  return cache.__sdlcfdDb;
}

/** `db` de lectura diferida: se conecta al usar la primera propiedad. */
export const db: Db = new Proxy({} as Db, {
  get(_, propiedad) {
    const real = getDb();
    const valor = Reflect.get(real, propiedad, real);
    return typeof valor === "function" ? valor.bind(real) : valor;
  },
});

export type { Db };
