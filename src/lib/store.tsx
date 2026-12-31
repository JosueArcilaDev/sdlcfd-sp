"use client";

/**
 * Store de la UI: expone la foto `Datos` que arma el servidor (cargarDatos) y envía las mutaciones al servidor
 * con la Server Action `ejecutar`; la respuesta de la acción ya trae la foto nueva (revalidatePath).
 */
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { resumen, type Cuota, type RefinanciacionInput } from "@/lib/finance";
import { construirPlan } from "@/lib/finance/construir-plan";
import { loteEnEtapa } from "@/lib/etapas";
import type { Cliente, Datos, EstadoLote, Lote, MedioPago, NuevaVentaInput, Venta } from "@/lib/types";
import type { CambiosLote, EmpresaInput, ProyectoInput } from "@/modules/catalogo";
import { puede as puedeRol, type Accion } from "@/modules/permisos";
import { ejecutar } from "@/server/acciones";

export type { NuevaVentaInput };

/**
 * Mutaciones que la UI pide al servidor (no confundir con `Accion` de permisos). Las que crean ventas o pagos
 * llevan `claveIdempotencia` (`crypto.randomUUID()` generado al abrir el formulario): reintentar no duplica.
 */
/** Una parte del pago: el medio y cuánto se pagó con él (un pago mixto tiene dos). */
export type PartePago = { medio: MedioPago; monto: number; referencia?: string };

export type AccionUI =
  | { type: "crearCliente"; cliente: Omit<Cliente, "id"> }
  | { type: "crearVenta"; input: NuevaVentaInput; claveIdempotencia: string }
  | { type: "separar"; loteId: string; clienteId: string; valor: number }
  | { type: "liberar"; loteId: string }
  | { type: "pagar"; ventaId: string; monto: number; fecha: string; medios: PartePago[]; claveIdempotencia: string }
  | { type: "abonoExtra"; ventaId: string; monto: number; fecha: string; medios: PartePago[]; claveIdempotencia: string }
  | { type: "refinanciar"; ventaId: string; input: Omit<RefinanciacionInput, "hoy"> }
  | { type: "reversar"; pagoId: string; motivo: string }
  | { type: "reemplazarPlano"; svg: string }
  | { type: "cambiarProyecto"; proyectoId: string }
  | { type: "editarEmpresa"; empresa: EmpresaInput }
  | { type: "editarProyecto"; proyecto: ProyectoInput }
  | { type: "crearProyecto"; proyecto: ProyectoInput; planoSvg: string }
  | { type: "editarLote"; loteId: string; cambios: CambiosLote }
  | { type: "cambiarEtapa"; etapaId: string }
  | { type: "crearEtapa"; nombre: string }
  | { type: "renombrarEtapa"; etapaId: string; nombre: string }
  | { type: "moverEtapa"; etapaId: string; direccion: "subir" | "bajar" }
  | { type: "eliminarEtapa"; etapaId: string }
  | { type: "asignarManzana"; manzana: string; etapaId: string | null }
  | { type: "marcarPromesaFirmada"; ventaId: string; firmada: boolean; fecha?: string };

export type ResultadoAccion = { ok: true; id?: string } | { ok: false; error: string };

export const cuotasDe = (v: Venta): Cuota[] => [...v.iniciales, ...v.plan];

export { construirPlan };

const Ctx = createContext<Datos | null>(null);

export function StoreProvider({ datos, children }: { datos: Datos; children: ReactNode }) {
  return <Ctx.Provider value={datos}>{children}</Ctx.Provider>;
}

export function useStore() {
  const datos = useContext(Ctx);
  if (!datos) throw new Error("useStore fuera de StoreProvider");
  // `ejecutar` llama a revalidatePath: la misma respuesta de la Server Action ya trae la foto nueva, así que
  // no hace falta (ni conviene) un router.refresh(), que volvería a armar todo el snapshot en otra petición.
  const dispatch: (a: AccionUI) => Promise<ResultadoAccion> = ejecutar;

  return useMemo(() => {
    const ventaPorLote = new Map(datos.ventas.flatMap((v) => v.loteIds.map((id) => [id, v] as const)));
    const sepPorLote = new Map(datos.separaciones.map((s) => [s.loteId, s]));
    const clientes = new Map(datos.clientes.map((c) => [c.id, c]));
    const lotes = new Map(datos.lotes.map((l) => [l.id, l]));
    const estadoLote = (l: Lote): EstadoLote =>
      l.estado ?? (ventaPorLote.has(l.id) ? "vendido" : sepPorLote.has(l.id) ? "separado" : l.bloqueado ? "bloqueado" : "disponible");
    /** `undefined` si el cliente no es visible (p. ej. la separación de otro asesor llega con clienteId ""). */
    const cliente = (id: string): Cliente | undefined => clientes.get(id);
    const lote = (id: string) => lotes.get(id)!;
    const resumenVenta = (v: Venta) => resumen(cuotasDe(v), datos.hoy, datos.condiciones.tasaMoraMensual);
    const puede = (accion: Accion) => puedeRol(datos.usuario.rol, accion);
    const enEtapa = (l: Lote) => loteEnEtapa(l, datos.etapaSeleccionada);
    const lotesEtapa = datos.lotes.filter(enEtapa);
    return { ...datos, dispatch, estadoLote, cliente, lote, ventaPorLote, sepPorLote, resumenVenta, puede, enEtapa, lotesEtapa };
  }, [datos, dispatch]);
}

/** Estado de un formulario que envía una acción: deshabilita el botón mientras corre y guarda el error. */
export function useEnvio() {
  const [pendiente, setPendiente] = useState(false);
  const [error, setError] = useState("");
  const enviar = useCallback(async (fn: () => Promise<ResultadoAccion>): Promise<ResultadoAccion> => {
    setPendiente(true);
    setError("");
    try {
      const r = await fn();
      if (!r.ok) setError(r.error);
      return r;
    } catch {
      const r = { ok: false as const, error: "No se pudo completar la operación" };
      setError(r.error);
      return r;
    } finally {
      setPendiente(false);
    }
  }, []);
  return { pendiente, error, enviar };
}

/** Clave de idempotencia del formulario: se crea al montarlo y se renueva tras un envío exitoso. */
export function useClaveIdempotencia(): [string, () => void] {
  const [clave, setClave] = useState(() => crypto.randomUUID());
  return [clave, useCallback(() => setClave(crypto.randomUUID()), [])];
}

/** Mensaje de error de un formulario. */
export function ErrorForm({ error }: { error: string }) {
  return error ? <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p> : null;
}

/** "Lote 16 Manzana R" / "Lotes 17 y 18 Manzana R" */
export function describeLotes(ids: string[]) {
  const partes = ids.map((id) => id.split("-"));
  const mz = [...new Set(partes.map((p) => p[0]))];
  if (mz.length === 1) {
    const nums = partes.map((p) => Number(p[1]));
    return nums.length === 1 ? `Lote ${nums[0]} Manzana ${mz[0]}` : `Lotes ${nums.slice(0, -1).join(", ")} y ${nums.at(-1)} Manzana ${mz[0]}`;
  }
  return ids.join(", ");
}
