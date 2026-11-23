/**
 * Siembra de la BD. Uso: `npm run db:seed -- --modo=demo`.
 *
 * `--modo=demo`: sobre la BD configurada (PGlite ./.pglite por defecto, o Neon) siembra la demo enmascarada, igual que la demo en memoria.
 * Es idempotente: si ya hay empresa, no hace nada. `--modo=produccion` llega en la Task 15.
 */
import { Pool, neonConfig } from "@neondatabase/serverless";
import { drizzle as drizzleNeon } from "drizzle-orm/neon-serverless";
import { drizzle as drizzlePglite } from "drizzle-orm/pglite";
import ws from "ws";
import { hoyBogota } from "../lib/fecha";
import { configDb } from "./driver";
import * as schema from "./schema";
import type { Db } from "./schema";
import { CLAVE_DEMO, sembrarDemo, USUARIOS_DEMO } from "./sembrar-demo";

export { CLAVE_DEMO };

function conectar(): { db: Db; cerrar: () => Promise<void> } {
  const cfg = configDb(process.env.DATABASE_URL);
  if (cfg.modo === "pglite") {
    const db = drizzlePglite(cfg.directorio, { schema, casing: "snake_case" });
    return { db: db as unknown as Db, cerrar: () => db.$client.close() };
  }
  if (cfg.modo === "memoria") throw new Error("Con DEMO=1 y sin DATABASE_URL la BD vive en memoria y se siembra sola al arrancar el servidor.");
  neonConfig.webSocketConstructor = ws;
  const pool = new Pool({ connectionString: cfg.url });
  return { db: drizzleNeon(pool, { schema, casing: "snake_case" }) as unknown as Db, cerrar: () => pool.end() };
}

async function main() {
  const modo = process.argv.find((a) => a.startsWith("--modo="))?.slice("--modo=".length);
  if (modo === "produccion") throw new Error("--modo=produccion todavía no está implementado (Task 15).");
  if (modo !== "demo") throw new Error('Uso: npm run db:seed -- --modo=demo');
  const { db, cerrar } = conectar();
  try {
    if (await sembrarDemo(db, { hoy: hoyBogota(), enmascarar: true, variedad: true, log: console.log })) {
      console.log(`Usuarios (clave "${CLAVE_DEMO}"):`);
      for (const u of USUARIOS_DEMO) console.log(`  ${u.rol.padEnd(13)} ${u.email}`);
    }
  } finally {
    await cerrar();
  }
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
