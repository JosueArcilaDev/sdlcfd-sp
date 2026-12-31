/**
 * Informe de intereses por venta/lote: corrientes pactados, pagados y pendientes, y de mora causados y pagados.
 * Funciones puras sobre las `Venta` de la foto de la UI, calculadas con el motor; cuadran con `resumen()`.
 *
 *   valor del lote = precio − descuento;  refinanciaciones = eventos de refinanciación (otrosí)
 *   pactados   = Σ interés de las cuotas del plan vigente (las cerradas antes de una refinanciación conservan lo pagado)
 *   pagados    = Σ min(interés, lo pagado de la cuota sin el abono extra)   (los pagos van primero a intereses)
 *   pendientes = pactados − pagados = interesVencido + interesesFuturos de resumen()
 *   mora causada (a hoy, sin pagar) = resumen().moraCausada;  mora pagada = Σ moraPagada
 *   capital pagado = Σ capitalPagado + Σ abonos extra;  capital pagado + saldo de capital = precio − descuento
 */
import { capitalPagado, resumen, type Cuota } from "./finance";
import type { Venta } from "./types";

export type FiltroIntereses = { tipo: "todos" } | { tipo: "manzana"; manzana: string } | { tipo: "lote"; loteId: string };

export type Montos = {
  /** Precio de venta menos descuento (de la venta completa si tiene varios lotes). */
  valorLote: number;
  /** Número de refinanciaciones (otrosí) de la venta. */
  refinanciaciones: number;
  interesPactado: number;
  interesPagado: number;
  interesPendiente: number;
  moraCausada: number;
  moraPagada: number;
  capitalPagado: number;
  saldoCapital: number;
};

export type FilaIntereses = Montos & { ventaId: string; codigo: string; clienteId: string; loteIds: string[]; manzana: string };

export type InformeIntereses = {
  filas: FilaIntereses[];
  totales: Montos;
  /** Solo con el filtro "todos": subtotales por manzana (la del primer lote de cada venta). */
  porManzana: { manzana: string; ventas: number; totales: Montos }[];
};

const CEROS: Montos = { valorLote: 0, refinanciaciones: 0, interesPactado: 0, interesPagado: 0, interesPendiente: 0, moraCausada: 0, moraPagada: 0, capitalPagado: 0, saldoCapital: 0 };
const CLAVES = Object.keys(CEROS) as (keyof Montos)[];

/** Manzana de un código de lote "R-16" → "R". */
export const manzanaDe = (loteId: string) => loteId.split("-")[0];

const pagadoOrdinario = (c: Cuota) => Math.max(0, c.pagado - c.abonoExtra);

export function filaIntereses(v: Venta, hoy: string, tasaMoraMensual: number): FilaIntereses {
  const cuotas = [...v.iniciales, ...v.plan];
  const r = resumen(cuotas, hoy, tasaMoraMensual);
  let interesPactado = 0, interesPagado = 0, moraPagada = 0, capital = 0;
  for (const c of cuotas) {
    interesPactado += c.interes;
    interesPagado += Math.min(c.interes, pagadoOrdinario(c));
    moraPagada += c.moraPagada;
    capital += capitalPagado(c) + c.abonoExtra;
  }
  return {
    ventaId: v.id,
    codigo: v.codigo,
    clienteId: v.clienteId,
    loteIds: v.loteIds,
    manzana: manzanaDe(v.loteIds[0] ?? ""),
    valorLote: v.precio - v.descuento,
    refinanciaciones: v.eventos.filter((e) => e.tipo === "refinanciacion").length,
    interesPactado,
    interesPagado,
    interesPendiente: interesPactado - interesPagado,
    moraCausada: r.moraCausada,
    moraPagada,
    capitalPagado: capital,
    saldoCapital: r.saldoCapital,
  };
}

function sumar(filas: Montos[]): Montos {
  const t = { ...CEROS };
  for (const f of filas) for (const k of CLAVES) t[k] += f[k];
  return t;
}

function incluye(v: Venta, filtro: FiltroIntereses): boolean {
  if (filtro.tipo === "manzana") return v.loteIds.some((id) => manzanaDe(id) === filtro.manzana);
  if (filtro.tipo === "lote") return v.loteIds.includes(filtro.loteId);
  return true;
}

export function informeIntereses(ventas: Venta[], hoy: string, tasaMoraMensual: number, filtro: FiltroIntereses): InformeIntereses {
  const filas = ventas
    .filter((v) => incluye(v, filtro))
    .map((v) => filaIntereses(v, hoy, tasaMoraMensual))
    .sort((a, b) => a.manzana.localeCompare(b.manzana) || (a.loteIds[0] ?? "").localeCompare(b.loteIds[0] ?? "") || a.codigo.localeCompare(b.codigo));
  const porManzana =
    filtro.tipo === "todos"
      ? [...new Set(filas.map((f) => f.manzana))].sort().map((manzana) => {
          const deMz = filas.filter((f) => f.manzana === manzana);
          return { manzana, ventas: deMz.length, totales: sumar(deMz) };
        })
      : [];
  return { filas, totales: sumar(filas), porManzana };
}

export const COLUMNAS_INTERESES: [keyof Montos, string][] = [
  ["valorLote", "Valor del lote"],
  ["refinanciaciones", "Refinanciaciones"],
  ["interesPactado", "Intereses corrientes pactados"],
  ["interesPagado", "Intereses corrientes pagados"],
  ["interesPendiente", "Intereses corrientes pendientes"],
  ["moraCausada", "Intereses de mora causados a hoy"],
  ["moraPagada", "Intereses de mora pagados"],
  ["capitalPagado", "Capital pagado"],
  ["saldoCapital", "Saldo de capital"],
];

const celda = (x: string | number) => {
  const t = String(x);
  return /[";\r\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
};

/** CSV (separado por punto y coma, como lo abre Excel en español) con una fila por venta, la de totales y los subtotales por manzana. */
export function csvInforme(inf: InformeIntereses, nombreCliente: (clienteId: string) => string | undefined): string {
  const cab = ["Promesa", "Cliente", "Lote(s)", "Manzana", ...COLUMNAS_INTERESES.map(([, t]) => t)];
  const filas = inf.filas.map((f) => [f.codigo, nombreCliente(f.clienteId) ?? "", f.loteIds.join(", "), f.manzana, ...COLUMNAS_INTERESES.map(([k]) => f[k])]);
  const total = ["TOTAL", "", "", "", ...COLUMNAS_INTERESES.map(([k]) => inf.totales[k])];
  const mz = inf.porManzana.map((m) => [`Subtotal manzana ${m.manzana}`, `${m.ventas} ventas`, "", m.manzana, ...COLUMNAS_INTERESES.map(([k]) => m.totales[k])]);
  return [cab, ...filas, total, ...mz].map((l) => l.map(celda).join(";")).join("\r\n");
}
