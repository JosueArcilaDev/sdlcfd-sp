/** @type {import('next').NextConfig} */
const nextConfig = {
  // PGlite (BD local de desarrollo) carga su WASM por ruta de archivo: no se puede empaquetar.
  serverExternalPackages: ["@electric-sql/pglite"],
};
export default nextConfig;
