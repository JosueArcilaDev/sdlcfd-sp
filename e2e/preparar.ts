import { execSync } from "node:child_process";
import { rmSync } from "node:fs";

/**
 * Recrea la BD de E2E: borra ./.pglite-e2e, aplica migraciones y siembra la demo.
 * El servidor (`next dev`) abre la BD de forma diferida (primer acceso), así que todavía no la tiene abierta.
 */
export default function preparar() {
  rmSync(".pglite-e2e", { recursive: true, force: true });
  const env = {
    ...process.env,
    DATABASE_URL: "pglite:./.pglite-e2e",
    BETTER_AUTH_SECRET: "e2e-secreto-de-pruebas-no-usar-en-produccion",
    BETTER_AUTH_URL: "http://localhost:3107",
    TOKEN_INTERNO_SECRET: "e2e-token-interno",
  };
  execSync("npm run db:migrate", { stdio: "inherit", env });
  execSync("npm run db:seed -- --modo=demo", { stdio: "inherit", env });
}
