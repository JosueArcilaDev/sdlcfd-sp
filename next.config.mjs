import { PHASE_DEVELOPMENT_SERVER } from "next/constants.js";

const demo = process.env.DEMO === "1";
/** DEMO=1 sin DATABASE_URL postgres: BD PGlite en memoria también en producción (src/db/driver.ts). */
const demoEnMemoria = demo && !/^postgres(ql)?:/.test(process.env.DATABASE_URL ?? "");

/** @param {string} phase @returns {import('next').NextConfig} */
export default function nextConfig(phase) {
  // PGlite solo se usa con `next dev` (desarrollo y E2E) o en la demo en memoria. En el resto de builds (Neon) se
  // reemplaza por un módulo vacío: sus ≈17 MB de WASM no viajan en cada función y el arranque en frío es más rápido.
  const conPglite = phase === PHASE_DEVELOPMENT_SERVER || demoEnMemoria;
  return {
    // Modo demostración (DEMO=1): la UI lo sabe en el cliente y en el servidor sin leer process.env.DEMO.
    env: { NEXT_PUBLIC_DEMO: demo ? "1" : "" },
    // Demo en memoria: las migraciones y el WASM/datos de PGlite viajan en el bundle de Vercel.
    ...(demoEnMemoria && {
      outputFileTracingIncludes: {
        "/**": ["./drizzle/**/*", "./node_modules/@electric-sql/pglite/dist/**/*.{wasm,data}"],
      },
    }),
    // PGlite carga su WASM por ruta de archivo: no se puede empaquetar (por eso es externo cuando sí se usa).
    serverExternalPackages: conPglite ? ["@electric-sql/pglite"] : [],
    // El indicador de desarrollo de Next tapa el botón "Salir" de la barra lateral (abajo a la izquierda).
    // Los planos SVG de CAD viajan como argumento de una Server Action (el límite por defecto es 1 MB).
    experimental: { serverActions: { bodySizeLimit: "10mb" } },
    devIndicators: { position: "bottom-right" },
    webpack(config, { dev }) {
      if (!conPglite) {
        config.resolve.alias = { ...config.resolve.alias, "@electric-sql/pglite": false };
      }
      if (dev) {
        // La BD PGlite (./.pglite, ./.pglite-e2e) y los resultados de Playwright cambian sin parar mientras la app corre:
        // si el watcher los sigue, `next dev` recompila en bucle y falla al leer manifiestos a medio escribir.
        config.watchOptions = {
          ...config.watchOptions,
          ignored: /[\\/](\.git|\.next|node_modules|\.pglite[^\\/]*|test-results|playwright-report)([\\/]|$)/,
        };
      }
      return config;
    },
  };
}
