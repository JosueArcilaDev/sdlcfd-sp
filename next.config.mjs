/** @type {import('next').NextConfig} */
const nextConfig = {
  // PGlite (BD local de desarrollo) carga su WASM por ruta de archivo: no se puede empaquetar.
  serverExternalPackages: ["@electric-sql/pglite"],
  // El indicador de desarrollo de Next tapa el botón "Salir" de la barra lateral (abajo a la izquierda).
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
