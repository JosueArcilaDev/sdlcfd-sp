const demo = process.env.DEMO === "1";

/** @type {import('next').NextConfig} */
const nextConfig = {
  // Modo demostración (DEMO=1): la UI lo sabe en el cliente y en el servidor sin leer process.env.DEMO.
  env: { NEXT_PUBLIC_DEMO: demo ? "1" : "" },
  // Con DEMO=1 la BD en memoria se migra al arrancar: las migraciones y el WASM/datos de PGlite viajan en el bundle de Vercel.
  ...(demo && {
    outputFileTracingIncludes: {
      "/**": ["./drizzle/**/*", "./node_modules/@electric-sql/pglite/dist/**/*.{wasm,data}"],
    },
  }),
  // PGlite (BD local de desarrollo) carga su WASM por ruta de archivo: no se puede empaquetar.
  serverExternalPackages: ["@electric-sql/pglite"],
  // El indicador de desarrollo de Next tapa el botón "Salir" de la barra lateral (abajo a la izquierda).
  // Los planos SVG de CAD viajan como argumento de una Server Action (el límite por defecto es 1 MB).
  experimental: { serverActions: { bodySizeLimit: "10mb" } },
  devIndicators: { position: "bottom-right" },
  webpack(config, { dev }) {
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
export default nextConfig;
