import { PHASE_DEVELOPMENT_SERVER } from "next/constants.js";

/** @param {string} phase @returns {import('next').NextConfig} */
export default function nextConfig(phase) {
  // PGlite (BD local) solo se usa con `next dev` (desarrollo y E2E). En producción la BD es Neon (src/db/driver.ts
  // rechaza pglite: con NODE_ENV=production), así que en el build PGlite se reemplaza por un módulo vacío: sus ≈17 MB
  // de WASM no viajan en cada función de Vercel y el arranque en frío es más rápido.
  const conPglite = phase === PHASE_DEVELOPMENT_SERVER;
  return {
    // PGlite carga su WASM por ruta de archivo: no se puede empaquetar (por eso es externo cuando sí se usa).
    serverExternalPackages: [...(conPglite ? ["@electric-sql/pglite"] : []), "@sparticuz/chromium", "puppeteer-core"],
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
