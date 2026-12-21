import type { Actor, Rol } from "./comun";
import { SinPermiso } from "./errores";

export type Accion =
  | "config.editar" | "usuarios.gestionar" | "lote.editar" | "proyecto.crear" | "cliente.crear"
  | "separar" | "vender" | "pago.registrar" | "pago.reversar" | "refinanciar" | "bitacora.ver" | "ventas.ver_todas" | "promesa.firmada";

const MATRIZ: Record<Exclude<Rol, "gerencia">, readonly Accion[]> = {
  asesor: ["cliente.crear", "separar", "vender"],
  cartera: ["cliente.crear", "pago.registrar", "ventas.ver_todas", "promesa.firmada"],
  contabilidad: ["ventas.ver_todas", "bitacora.ver"],
};

export function puede(rol: Rol, accion: Accion): boolean {
  return rol === "gerencia" || MATRIZ[rol].includes(accion);
}

export function exigir(actor: Actor, accion: Accion): void {
  if (!puede(actor.rol, accion)) throw new SinPermiso(`El rol ${actor.rol} no puede ${accion}`);
}
