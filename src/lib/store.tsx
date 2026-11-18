"use client";

/**
 * Store en memoria del prototipo. En el sistema real estas acciones
 * se vuelven Server Actions contra PostgreSQL; las pantallas no cambian.
 */
import { createContext, useContext, useEffect, useMemo, useReducer, useState, type ReactNode } from "react";
import * as data from "@/mocks/data";
import { CONDICIONES } from "@/config/empresa";
import { abonoExtra, aplicarPago, cuotasIniciales, refinanciar, resumen, tablaAmortizacion, type Cuota, type Modelo, type RefinanciacionInput } from "@/lib/finance";
import type { Cliente, EstadoLote, Lote, MedioPago, Pago, Separacion, Venta } from "@/lib/types";

export const HOY = data.HOY;
export const TASA_MORA = CONDICIONES.tasaMoraMensual;

interface State {
  lotes: Lote[];
  clientes: Cliente[];
  ventas: Venta[];
  separaciones: Separacion[];
  recibo: number;
}

export interface NuevaVentaInput {
  clienteId: string;
  loteIds: string[];
  precio: number;
  descuento: number;
  modelo: Modelo;
  iniciales: { valor: number; fecha: string }[];
  tasaMensual: number;
  plazo: number;
  cuotaFija?: number;
  fechaDesembolso: string;
  gastosAdmin: number;
  medio: MedioPago;
}

type Action =
  | { type: "crearCliente"; cliente: Omit<Cliente, "id"> }
  | { type: "crearVenta"; input: NuevaVentaInput }
  | { type: "separar"; separacion: Separacion }
  | { type: "liberar"; loteId: string }
  | { type: "pagar"; ventaId: string; monto: number; fecha: string; medio: MedioPago }
  | { type: "abonoExtra"; ventaId: string; monto: number; fecha: string; medio: MedioPago }
  | { type: "refinanciar"; ventaId: string; input: RefinanciacionInput };

export const cuotasDe = (v: Venta): Cuota[] => [...v.iniciales, ...v.plan];

/** Construye las cuotas (iniciales + tabla) de una venta nueva. Se usa también para la vista previa. */
export function construirPlan(i: Omit<NuevaVentaInput, "clienteId" | "loteIds" | "medio" | "gastosAdmin">) {
  const iniciales = cuotasIniciales(i.iniciales.filter((x) => x.valor > 0));
  const totalInicial = iniciales.reduce((a, c) => a + c.valor, 0);
  const montoCredito = Math.max(0, i.precio - i.descuento - totalInicial);
  const tasa = i.modelo === "credito" ? i.tasaMensual : 0;
  const plan = i.modelo === "contado" || montoCredito === 0 ? [] : tablaAmortizacion({ monto: montoCredito, tasaMensual: tasa, plazo: i.plazo, cuotaFija: i.cuotaFija, fechaDesembolso: i.fechaDesembolso });
  return { iniciales, plan, totalInicial, montoCredito, tasa, cuotaFija: plan[0] ? plan[0].interes + plan[0].capital : 0 };
}

function reducer(state: State, action: Action): State {
  let recibo = state.recibo;
  const nuevoPago = (p: Omit<Pago, "id" | "recibo">): Pago => ({ ...p, id: `pg${Date.now()}-${recibo}`, recibo: `RC-${++recibo}` });
  const updVenta = (id: string, fn: (v: Venta) => Venta): State => {
    const ventas = state.ventas.map((v) => (v.id === id ? fn(v) : v));
    return { ...state, ventas, recibo };
  };

  switch (action.type) {
    case "crearCliente":
      return { ...state, clientes: [...state.clientes, { ...action.cliente, id: `c${state.clientes.length + 1}` }] };

    case "crearVenta": {
      const i = action.input;
      const p = construirPlan(i);
      let cuotas = [...p.iniciales, ...p.plan];
      const pagos: Pago[] = [];
      if (i.gastosAdmin > 0) pagos.push(nuevoPago({ fecha: HOY, monto: i.gastosAdmin, tipo: "gastos_admin", medio: i.medio, aplicadoA: "Gastos administrativos" }));
      // La Inicial 1 se recibe al firmar la promesa
      const primera = p.iniciales[0];
      if (primera && primera.fecha <= HOY) {
        const r = aplicarPago(cuotas, primera.valor, HOY);
        cuotas = r.cuotas;
        pagos.push(nuevoPago({ fecha: HOY, monto: primera.valor, tipo: "inicial", medio: i.medio, aplicadoA: r.detalle.join(", "), capital: r.capital }));
      }
      const n = state.ventas.length + 1;
      const venta: Venta = {
        id: `v${n}`,
        codigo: `PCV-${String(n).padStart(4, "0")}`,
        clienteId: i.clienteId,
        loteIds: i.loteIds,
        fecha: HOY,
        precio: i.precio,
        descuento: i.descuento,
        modelo: i.modelo,
        iniciales: cuotas.filter((c) => c.tipo === "inicial"),
        plan: cuotas.filter((c) => c.tipo === "cuota"),
        montoCredito: p.montoCredito,
        tasaMensual: p.tasa,
        plazo: p.plan.length,
        cuotaFija: p.cuotaFija,
        fechaDesembolso: i.fechaDesembolso,
        gastosAdmin: i.gastosAdmin,
        pagos,
        eventos: [{ fecha: HOY, tipo: "venta", descripcion: "Promesa de compraventa firmada" }],
      };
      return { ...state, recibo, ventas: [...state.ventas, venta], separaciones: state.separaciones.filter((s) => !i.loteIds.includes(s.loteId)) };
    }

    case "separar":
      return { ...state, separaciones: [...state.separaciones.filter((s) => s.loteId !== action.separacion.loteId), action.separacion] };

    case "liberar":
      return { ...state, separaciones: state.separaciones.filter((s) => s.loteId !== action.loteId) };

    case "pagar":
      return updVenta(action.ventaId, (v) => {
        const r = aplicarPago(cuotasDe(v), action.monto, action.fecha, TASA_MORA);
        const pago = nuevoPago({ fecha: action.fecha, monto: action.monto - r.sobrante, tipo: r.detalle.every((d) => d.startsWith("Inicial")) ? "inicial" : "cuota", medio: action.medio, aplicadoA: [r.mora ? "Intereses de mora" : "", ...r.detalle].filter(Boolean).join(", "), mora: r.mora, intereses: r.intereses, capital: r.capital });
        return { ...v, iniciales: r.cuotas.filter((c) => c.tipo === "inicial"), plan: r.cuotas.filter((c) => c.tipo === "cuota"), pagos: [...v.pagos, pago] };
      });

    case "abonoExtra":
      return updVenta(action.ventaId, (v) => {
        const plan = abonoExtra(v.plan, action.monto, v.tasaMensual, v.cuotaFija);
        const n = plan.find((c, k) => c.abonoExtra !== (v.plan[k]?.abonoExtra ?? 0))?.n;
        return {
          ...v,
          plan,
          pagos: [...v.pagos, nuevoPago({ fecha: action.fecha, monto: action.monto, tipo: "abono_extra", medio: action.medio, aplicadoA: `Abono extra en cuota ${n}`, capital: action.monto })],
          eventos: [...v.eventos, { fecha: action.fecha, tipo: "abono_extra", descripcion: `Abono extra a capital de $${action.monto.toLocaleString("es-CO")} en la cuota ${n}: la cuota se mantiene y el plazo baja de ${v.plan.length} a ${plan.length} cuotas`, planAnterior: v.plan }],
        };
      });

    case "refinanciar":
      return updVenta(action.ventaId, (v) => {
        const r = refinanciar(v.plan, action.input);
        const nuevas = r.plan.filter((c) => !v.plan.some((o) => o.n === c.n && o.pagado >= o.valor));
        return {
          ...v,
          plan: r.plan,
          tasaMensual: action.input.tasaMensual,
          modelo: action.input.tasaMensual > 0 ? "credito" : v.modelo,
          cuotaFija: nuevas[0] ? nuevas[0].interes + nuevas[0].capital : v.cuotaFija,
          eventos: [...v.eventos, { fecha: action.input.hoy, tipo: "refinanciacion", descripcion: `Refinanciación (otrosí): ${action.input.plazo} cuotas al ${(action.input.tasaMensual * 100).toFixed(2).replace(".", ",")} % mensual${action.input.capitalizarIntereses ? ", con intereses vencidos capitalizados" : ""}`, planAnterior: v.plan }],
        };
      });
  }
}

const Ctx = createContext<{ state: State; dispatch: (a: Action) => void } | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, undefined, () => ({
    lotes: data.lotes,
    clientes: data.clientes,
    ventas: data.ventas,
    separaciones: data.separaciones,
    recibo: 2000,
  }));
  // Los datos simulados dependen de la fecha del navegador: solo se renderiza en cliente.
  const [montado, setMontado] = useState(false);
  useEffect(() => setMontado(true), []);
  if (!montado) return <div className="grid min-h-screen place-items-center text-sm text-black/40">Cargando SDLCFD SP…</div>;
  return <Ctx.Provider value={{ state, dispatch }}>{children}</Ctx.Provider>;
}

export function useStore() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useStore fuera de StoreProvider");
  const { state, dispatch } = ctx;

  return useMemo(() => {
    const ventaPorLote = new Map(state.ventas.flatMap((v) => v.loteIds.map((id) => [id, v] as const)));
    const sepPorLote = new Map(state.separaciones.map((s) => [s.loteId, s]));
    const estadoLote = (l: Lote): EstadoLote => (ventaPorLote.has(l.id) ? "vendido" : sepPorLote.has(l.id) ? "separado" : l.bloqueado ? "bloqueado" : "disponible");
    const cliente = (id: string) => state.clientes.find((c) => c.id === id)!;
    const lote = (id: string) => state.lotes.find((l) => l.id === id)!;
    const resumenVenta = (v: Venta) => resumen(cuotasDe(v), HOY, TASA_MORA);
    return { ...state, dispatch, estadoLote, cliente, lote, ventaPorLote, sepPorLote, resumenVenta };
  }, [state, dispatch]);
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
