/** Parte de `instrumentation.ts` que solo corre en el runtime de Node. */
import { sql } from "drizzle-orm";
import { getDb } from "./db";
import { configDb } from "./db/driver";

/** Modo demostración: migra y siembra la BD en memoria al arrancar la instancia (ver instrumentation.ts). */
export async function prepararDemo() {
  // Con Neon (DATABASE_URL postgres) la BD se siembra una sola vez con `npm run db:seed -- --modo=demo`.
  if (configDb(process.env.DATABASE_URL).modo !== "memoria") return;
  try {
    await getDb().execute(sql`select 1`);
  } catch {
    // Ya quedó registrado en consola; la siguiente petición vuelve a intentar con una instancia nueva.
  }
}
