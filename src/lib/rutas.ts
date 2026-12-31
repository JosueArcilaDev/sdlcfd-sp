/** Rutas que no exigen sesión: autenticación y estáticos reales (no cualquier ruta que termine en .js/.png). */
const PUBLICAS = ["/ingresar", "/api/auth", "/_next"];
const ARCHIVOS_PUBLICOS = new Set(["/favicon.ico", "/gemma-logo.png", "/santa-providencia-logo.png"]);

export function esPublica(pathname: string): boolean {
  if (ARCHIVOS_PUBLICOS.has(pathname)) return true;
  return PUBLICAS.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}
