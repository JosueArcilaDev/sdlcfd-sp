import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import * as schema from "./schema";
import type { Db } from "./schema";

/** BD en memoria (PGlite) con todas las migraciones aplicadas; una nueva por llamada. */
export async function crearDbPrueba(): Promise<Db> {
  const db = drizzle(new PGlite(), { schema, casing: "snake_case" });
  await migrate(db, { migrationsFolder: "drizzle" });
  return db as unknown as Db;
}
