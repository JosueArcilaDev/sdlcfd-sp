import { getSessionCookie } from "better-auth/cookies";
import { NextResponse, type NextRequest } from "next/server";

const PUBLICAS = ["/ingresar", "/api/auth", "/_next"];
const ESTATICO = /\.(?:png|jpe?g|gif|svg|webp|avif|ico|txt|xml|woff2?|css|js|map)$/i;

function esPublica(pathname: string): boolean {
  if (pathname === "/favicon.ico" || ESTATICO.test(pathname)) return true;
  return PUBLICAS.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

/**
 * Punto de extensión de la Task 14: aquí se aceptará `?t=<token interno>` (render de PDF) como alternativa a la cookie.
 * Por ahora nunca autoriza.
 */
function tieneTokenInternoValido(_req: NextRequest): boolean {
  return false;
}

export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (esPublica(pathname)) return NextResponse.next();
  if (getSessionCookie(req) || tieneTokenInternoValido(req)) return NextResponse.next();
  return NextResponse.redirect(new URL("/ingresar", req.url));
}

export const config = { matcher: ["/((?!_next/static|_next/image).*)"] };
