import { defineConfig, devices } from "@playwright/test";

const PUERTO = 3107;
const URL_BASE = `http://localhost:${PUERTO}`;

/** E2E contra `next dev` con una BD PGlite propia (./.pglite-e2e), recreada y sembrada en `e2e/preparar.ts`. */
export default defineConfig({
  testDir: "e2e",
  timeout: 240_000,
  expect: { timeout: 30_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"]],
  outputDir: "test-results",
  globalSetup: "./e2e/preparar.ts",
  use: { baseURL: URL_BASE, trace: "retain-on-failure", navigationTimeout: 120_000, actionTimeout: 30_000 },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: `npx next dev -p ${PUERTO}`,
    url: `${URL_BASE}/ingresar`,
    reuseExistingServer: false,
    timeout: 240_000,
    env: {
      DATABASE_URL: "pglite:./.pglite-e2e",
      BETTER_AUTH_SECRET: "e2e-secreto-de-pruebas-no-usar-en-produccion",
      BETTER_AUTH_URL: URL_BASE,
      TOKEN_INTERNO_SECRET: "e2e-token-interno",
    },
  },
});
