/**
 * Detalle de las tarjetas del Resumen general (inicio). Funciones puras sobre la foto `Datos`:
 * la tarjeta y su detalle salen de aquí, así que las cifras siempre cuadran.
 */
import { resumen, type Cuota } from "./finance";
import type { EstadoLote, Lote, Pago, TipoPago, Venta } from "./types";

const cuotas = (v: Venta): Cuota[] => [...v.iniciales, ...v.plan];
const estadoDe = (l: Lote): EstadoLote => l.estado ?? (l.bloqueado ? "bloqueado" : "disponible");
type NombreCliente = (clienteId: string) => string | undefined;

/** Pagos que cuentan como recaudo: vigentes y que no son reversos (el original reversado queda "reversado"). */
export const esRecaudo = (p: Pago) => p.estado === "vigente" && p.tipo !== "reverso";

export type TipoRecaudo = Exclude<TipoPago, "reverso">;

export function indicadores(d: { lotes: Lote[]; ventas: Venta[]; hoy: string; tasaMoraMensual: number }) {
  const conteo: Record<EstadoLote, number> = { disponible: 0, separado: 0, vendido: 0, bloqueado: 0 };
  d.lotes.forEach((l) => conteo[estadoDe(l)]++);
  const resumenes = d.ventas.map((v) => resumen(cuotas(v), d.hoy, d.tasaMoraMensual));
  const mes = d.hoy.slice(0, 7);
  return {
    conteo,
    vendido: d.ventas.reduce((a, v) => a + v.precio - v.descuento, 0),
    cartera: resumenes.reduce((a, r) => a + r.saldoCapital, 0),
    enMora: resumenes.filter((r) => r.cuotasVencidas > 0).length,
    valorMora: resumenes.filter((r) => r.cuotasVencidas > 0).reduce((a, r) => a + r.totalParaPonerseAlDia, 0),
    recaudoMes: d.ventas.flatMap((v) => v.pagos).filter((p) => esRecaudo(p) && p.fecha.startsWith(mes)).reduce((a, p) => a + p.monto, 0),
  };
}

// ---------- lotes ----------

export type FiltroLotes = EstadoLote | "todos";

export function detalleLotes(lotes: Lote[], filtro: FiltroLotes): (Lote & { estado: EstadoLote })[] {
  return lotes
    .map((l) => ({ ...l, estado: estadoDe(l) }))
    .filter((l) => filtro === "todos" || l.estado === filtro)
    .sort((a, b) => a.manzana.localeCompare(b.manzana) || a.numero - b.numero);
}

// ---------- total vendido ----------

export type FilaVendido = { ventaId: string; codigo: string; cliente: string; lotes: string[]; valor: number; fecha: string; asesor?: string };

export function detalleVendido(ventas: Venta[], cliente: NombreCliente): { filas: FilaVendido[]; total: number } {
  const filas = ventas
    .map((v) => ({ ventaId: v.id, codigo: v.codigo, cliente: cliente(v.clienteId) ?? "—", lotes: v.loteIds, valor: v.precio - v.descuento, fecha: v.fecha, asesor: v.asesor }))
    .sort((a, b) => b.fecha.localeCompare(a.fecha) || b.codigo.localeCompare(a.codigo));
  return { filas, total: filas.reduce((s, f) => s + f.valor, 0) };
}

// ---------- cartera por cobrar ----------

export type FilaCartera = { ventaId: string; codigo: string; cliente: string; lotes: string[]; saldoCapital: number; cuotasRestantes: number };

export function detalleCartera(ventas: Venta[], hoy: string, tasaMoraMensual: number, cliente: NombreCliente): { filas: FilaCartera[]; total: number } {
  const filas = ventas
    .map((v) => {
      const r = resumen(cuotas(v), hoy, tasaMoraMensual);
      return { ventaId: v.id, codigo: v.codigo, cliente: cliente(v.clienteId) ?? "—", lotes: v.loteIds, saldoCapital: r.saldoCapital, cuotasRestantes: r.cuotasRestantes };
    })
    .filter((f) => f.saldoCapital > 0)
    .sort((a, b) => b.saldoCapital - a.saldoCapital);
  return { filas, total: filas.reduce((s, f) => s + f.saldoCapital, 0) };
}

// ---------- en mora ----------

export type FilaMora = {
  ventaId: string;
  codigo: string;
  cliente: string;
  lotes: string[];
  cuotasVencidas: number;
  valorVencido: number;
  diasMora: number;
  moraCausada: number;
  total: number;
};

export function detalleMora(ventas: Venta[], hoy: string, tasaMoraMensual: number, cliente: NombreCliente) {
  const filas: FilaMora[] = ventas
    .map((v) => ({ v, r: resumen(cuotas(v), hoy, tasaMoraMensual) }))
    .filter(({ r }) => r.cuotasVencidas > 0)
    .map(({ v, r }) => ({
      ventaId: v.id, codigo: v.codigo, cliente: cliente(v.clienteId) ?? "—", lotes: v.loteIds, cuotasVencidas: r.cuotasVencidas,
      valorVencido: r.valorVencido, diasMora: r.diasMora, moraCausada: r.moraCausada, total: r.totalParaPonerseAlDia,
    }))
    .sort((a, b) => b.diasMora - a.diasMora || b.total - a.total);
  const totales = {
    valorVencido: filas.reduce((s, f) => s + f.valorVencido, 0),
    moraCausada: filas.reduce((s, f) => s + f.moraCausada, 0),
    total: filas.reduce((s, f) => s + f.total, 0),
  };
  return { filas, totales };
}

// ---------- recaudo del mes ----------

export type FilaRecaudo = { pagoId: string; ventaId: string; fecha: string; recibo: string; cliente: string; tipo: TipoRecaudo; monto: number };

export function detalleRecaudoMes(ventas: Venta[], hoy: string, cliente: NombreCliente) {
  const mes = hoy.slice(0, 7);
  const filas: FilaRecaudo[] = ventas
    .flatMap((v) =>
      v.pagos
        .filter((p) => esRecaudo(p) && p.fecha.startsWith(mes))
        .map((p) => ({ pagoId: p.id, ventaId: v.id, fecha: p.fecha, recibo: p.recibo, cliente: cliente(v.clienteId) ?? "—", tipo: p.tipo as TipoRecaudo, monto: p.monto })),
    )
    .sort((a, b) => b.fecha.localeCompare(a.fecha) || b.recibo.localeCompare(a.recibo));
  const subtotales: Record<TipoRecaudo, number> = { inicial: 0, cuota: 0, abono_extra: 0, gastos_admin: 0 };
  for (const f of filas) subtotales[f.tipo] += f.monto;
  return { filas, subtotales, total: filas.reduce((s, f) => s + f.monto, 0) };
}
