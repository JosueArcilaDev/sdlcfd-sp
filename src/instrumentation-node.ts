/** Parte de `instrumentation.ts` que solo corre en el runtime de Node. */
import { sql } from "drizzle-orm";
import { getDb } from "./db";

/** Modo demostración: migra y siembra la BD en memoria al arrancar la instancia (ver instrumentation.ts). */
export async function prepararDemo() {
  try {
    await getDb().execute(sql`select 1`);
  } catch {
    // Ya quedó registrado en consola; la siguiente petición vuelve a intentar con una instancia nueva.
  }
}
