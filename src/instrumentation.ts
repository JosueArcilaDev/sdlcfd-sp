/**
 * Arranque del servidor (Next lo llama una vez por instancia, fuera de cualquier petición).
 *
 * Modo demostración (DEMO=1) sin DATABASE_URL: prepara aquí la BD en memoria (migraciones + siembra). Tiene que ser fuera de una
 * petición: Better Auth guarda su adaptador en un AsyncLocalStorage y, si la siembra (que crea usuarios con Better
 * Auth) corriera dentro de la petición que la disparó, usaría el adaptador de esa petición, que a su vez espera a
 * la siembra: se quedaría bloqueada para siempre.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    if (process.env.DEMO === "1") await (await import("./instrumentation-node")).prepararDemo();
  }
}
