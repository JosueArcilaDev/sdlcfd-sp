/**
 * Ventas armadas con el motor para las pruebas de funciones puras de reportes (sin BD).
 * Solo se usa desde archivos *.test.ts.
 */
import { aplicarPago, cuotasIniciales, tablaAmortizacion, type Cuota } from "./finance";
import type { Pago, TipoPago, Venta } from "./types";

export type OpcionesVenta = {
  id: string;
  clienteId?: string;
  loteIds?: string[];
  fecha?: string;
  precio?: number;
  inicial?: number;
  tasa?: number;
  plazo?: number;
  /** Número de cuotas ordinarias que se pagan completas (en su fecha). */
  cuotasPagadas?: number;
  /** Pagos explícitos (se agregan tal cual a `pagos`, no tocan el plan). */
  pagos?: Partial<Pago>[];
  asesor?: string;
};

let consecutivo = 0;

/** Pago de prueba con valores por defecto. */
export function pagoPrueba(p: Partial<Pago> & { tipo: TipoPago; monto: number; fecha: string }): Pago {
  consecutivo++;
  return { id: `p${consecutivo}`, recibo: `RC-${1000 + consecutivo}`, medio: "efectivo", aplicadoA: "", estado: "vigente", ...p };
}

/** Venta a crédito: inicial pagada, `cuotasPagadas` cuotas al día y el resto pendiente. */
export function ventaPrueba(o: OpcionesVenta): Venta {
  const fecha = o.fecha ?? "2025-01-10";
  const precio = o.precio ?? 62_000_000;
  const inicial = o.inicial ?? 15_000_000;
  const tasa = o.tasa ?? 0.017;
  const plazo = o.plazo ?? 72;
  let cuotas: Cuota[] = [
    ...cuotasIniciales([{ valor: inicial, fecha }]),
    ...tablaAmortizacion({ monto: precio - inicial, tasaMensual: tasa, plazo, fechaDesembolso: fecha }),
  ];
  const pagos: Pago[] = [];
  cuotas = aplicarPago(cuotas, inicial, fecha, 0).cuotas;
  pagos.push(pagoPrueba({ tipo: "inicial", monto: inicial, fecha, capital: inicial }));
  for (let k = 1; k <= (o.cuotasPagadas ?? 0); k++) {
    const c = cuotas.find((x) => x.tipo === "cuota" && x.n === k)!;
    const r = aplicarPago(cuotas, c.valor - c.pagado, c.fecha, 0);
    cuotas = r.cuotas;
    pagos.push(pagoPrueba({ tipo: "cuota", monto: c.valor, fecha: c.fecha, intereses: r.intereses, capital: r.capital }));
  }
  for (const p of o.pagos ?? []) pagos.push(pagoPrueba({ tipo: "cuota", monto: 0, fecha, ...p }));
  return {
    id: o.id,
    codigo: `PCV-${o.id}`,
    clienteId: o.clienteId ?? "c1",
    loteIds: o.loteIds ?? ["R-16"],
    fecha,
    promesaFirmadaEl: fecha,
    precio,
    descuento: 0,
    modelo: "credito",
    iniciales: cuotas.filter((c) => c.tipo === "inicial"),
    plan: cuotas.filter((c) => c.tipo === "cuota"),
    montoCredito: precio - inicial,
    tasaMensual: tasa,
    plazo,
    cuotaFija: cuotas.find((c) => c.tipo === "cuota")?.valor ?? 0,
    fechaDesembolso: fecha,
    gastosAdmin: 100_000,
    pagos,
    eventos: [],
    planes: [],
    ...(o.asesor ? { asesor: o.asesor } : {}),
  };
}
