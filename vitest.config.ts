import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  resolve: { alias: { "@": path.resolve(__dirname, "src") } },
  // Cada archivo arranca su PGlite con migraciones: con todos los forks en paralelo el primer test puede pasar de 5 s.
  test: { include: ["src/**/*.test.ts"], pool: "forks", testTimeout: 30_000 },
});
