import { NextResponse } from "next/server";
import { ErrorNegocio, NoEncontrado, SinPermiso } from "../modules/comun";

/** Convierte un error de negocio en la respuesta HTTP que le corresponde; los demás son 500. */
export function respuestaError(e: unknown, donde: string): NextResponse {
  if (e instanceof NoEncontrado) return NextResponse.json({ error: e.message }, { status: 404 });
  if (e instanceof SinPermiso) return NextResponse.json({ error: "No tiene permiso para esta acción" }, { status: 403 });
  if (e instanceof ErrorNegocio) return NextResponse.json({ error: e.message }, { status: 400 });
  // redirect() de Next (sin sesión) se deja pasar
  if (e && typeof e === "object" && "digest" in e && String((e as { digest: unknown }).digest).startsWith("NEXT_REDIRECT")) throw e;
  console.error(`[${donde}]`, e);
  return NextResponse.json({ error: "Error inesperado" }, { status: 500 });
}
