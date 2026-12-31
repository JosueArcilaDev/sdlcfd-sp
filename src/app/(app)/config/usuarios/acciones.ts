"use server";

import { revalidatePath } from "next/cache";
import { getDb } from "@/db";
import { ErrorNegocio, type Actor, type Rol } from "@/modules/comun";
import { cambiarRol, crearUsuario, desactivarUsuario } from "@/modules/usuarios";
import { actorActual } from "@/server/sesion";

type Resultado = { ok: boolean; error?: string };

async function ejecutar(fn: (actor: Actor) => Promise<unknown>): Promise<Resultado> {
  const actor = await actorActual();
  try {
    await fn(actor);
  } catch (e) {
    if (e instanceof ErrorNegocio) return { ok: false, error: e.message };
    throw e;
  }
  revalidatePath("/config/usuarios");
  return { ok: true };
}

export async function crearUsuarioAccion(_previo: Resultado | null, datos: FormData): Promise<Resultado> {
  return ejecutar((actor) =>
    crearUsuario(getDb(), actor, {
      nombre: String(datos.get("nombre") ?? ""),
      email: String(datos.get("email") ?? ""),
      rol: String(datos.get("rol") ?? "") as Rol,
      clave: String(datos.get("clave") ?? ""),
    }),
  );
}

export async function cambiarRolAccion(_previo: Resultado | null, datos: FormData): Promise<Resultado> {
  return ejecutar((actor) =>
    cambiarRol(getDb(), actor, { usuarioId: String(datos.get("usuarioId") ?? ""), rol: String(datos.get("rol") ?? "") as Rol }),
  );
}

export async function desactivarUsuarioAccion(_previo: Resultado | null, datos: FormData): Promise<Resultado> {
  return ejecutar((actor) => desactivarUsuario(getDb(), actor, { usuarioId: String(datos.get("usuarioId") ?? "") }));
}
