import { Pool, neonConfig } from "@neondatabase/serverless";
import { drizzle as drizzleNeon } from "drizzle-orm/neon-serverless";
import { migrate as migrateNeon } from "drizzle-orm/neon-serverless/migrator";
import { drizzle as drizzlePglite } from "drizzle-orm/pglite";
import { migrate as migratePglite } from "drizzle-orm/pglite/migrator";
import ws from "ws";
import { configDb } from "./driver";

/** Aplica las migraciones de `drizzle/` a la BD configurada (prefiere DATABASE_URL_UNPOOLED o DATABASE_URL_DIRECT si existen). */
async function main() {
  const cfg = configDb(process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL_DIRECT || process.env.DATABASE_URL);
  if (cfg.modo === "memoria") throw new Error("Con DEMO=1 la BD vive en memoria y se migra sola al arrancar el servidor.");
  if (cfg.modo === "pglite") {
    const db = drizzlePglite(cfg.directorio, { casing: "snake_case" });
    await migratePglite(db, { migrationsFolder: "drizzle" });
    await db.$client.close();
  } else {
    neonConfig.webSocketConstructor = ws;
    const pool = new Pool({ connectionString: cfg.url });
    await migrateNeon(drizzleNeon(pool, { casing: "snake_case" }), { migrationsFolder: "drizzle" });
    await pool.end();
  }
  console.log("Migraciones aplicadas.");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
