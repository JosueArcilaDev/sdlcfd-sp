import { getSessionCookie } from "better-auth/cookies";
import { NextResponse, type NextRequest } from "next/server";
import { esPublica } from "./lib/rutas";
import { verificarToken } from "./server/token-interno";

/** Cabeceras que solo el middleware puede fijar (el cliente no puede falsificarlas). */
const CABECERA_RENDER = "x-render-interno";
const CABECERA_RENDER_PROYECTO = "x-render-proyecto";

export function middleware(req: NextRequest) {
  const { pathname, searchParams } = req.nextUrl;
  const headers = new Headers(req.headers);
  headers.delete(CABECERA_RENDER);
  headers.delete(CABECERA_RENDER_PROYECTO);
  const siguiente = () => NextResponse.next({ request: { headers } });

  if (esPublica(pathname)) return siguiente();

  // Render de PDF: `?t=` válido para esta ruta exacta equivale al actor SISTEMA (solo lectura).
  const t = searchParams.get("t");
  if (t && verificarToken(t, pathname)) {
    headers.set(CABECERA_RENDER, "1");
    const proyecto = searchParams.get("proyecto");
    if (proyecto) headers.set(CABECERA_RENDER_PROYECTO, proyecto);
    return siguiente();
  }
  if (getSessionCookie(req)) return siguiente();
  return NextResponse.redirect(new URL("/ingresar", req.url));
}

// Runtime Node: la verificación del token usa node:crypto (síncrono).
export const config = { runtime: "nodejs", matcher: ["/((?!_next/static|_next/image).*)"] };
