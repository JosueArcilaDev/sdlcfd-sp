/** Medios de pago en la UI: desglose de un pago, cuándo falta el voucher y las partes de un pago mixto. */
import { cop } from "./format";
import type { MedioPago, Pago } from "./types";

export const MEDIO_LABEL: Record<MedioPago, string> = { efectivo: "Efectivo", transferencia: "Transferencia", consignacion: "Consignación" };

type Parte = { medio: MedioPago; monto: number };

/** Partes del pago; los pagos sin desglose (anteriores a pago_medio) tienen una sola, con su medio. */
export const partesDe = (p: Pago): Parte[] =>
  p.medios?.length ? p.medios : [{ medio: p.medio === "mixto" ? "efectivo" : p.medio, monto: p.monto }];

/** "Transferencia", o "Efectivo $ 500.000 · Transferencia $ 636.707" si es mixto. */
export function textoMedios(p: Pago): string {
  const partes = partesDe(p);
  if (partes.length === 1) return MEDIO_LABEL[partes[0].medio];
  return partes.map((x) => `${MEDIO_LABEL[x.medio]} ${cop(x.monto)}`).join(" · ");
}

/** El voucher es obligatorio en transferencia y consignación (también la parte no efectivo de un mixto). */
export const pideVoucher = (p: Pago) => partesDe(p).some((x) => x.medio !== "efectivo");

/** Un pago vigente (no reverso) que pide voucher y no lo tiene. */
export const faltaVoucher = (p: Pago) => p.estado === "vigente" && p.tipo !== "reverso" && pideVoucher(p) && !p.voucherId;

export const pagosSinVoucher = (pagos: Pago[]) => pagos.filter(faltaVoucher);

export type MedioFormulario = MedioPago | "mixto";

/** Partes del pago desde el formulario; en mixto, efectivo + el otro medio deben sumar el total. */
export function armarPartes(f: { medio: MedioFormulario; total: number; efectivo: number; otro: number; otroMedio: Exclude<MedioPago, "efectivo"> }): {
  partes: Parte[];
  error?: string;
} {
  if (f.medio !== "mixto") return { partes: [{ medio: f.medio, monto: f.total }] };
  if (f.efectivo <= 0 || f.otro <= 0) return { partes: [], error: "Un pago mixto tiene dos partes: efectivo y " + MEDIO_LABEL[f.otroMedio].toLowerCase() };
  if (f.efectivo + f.otro !== f.total) return { partes: [], error: `Las partes suman ${cop(f.efectivo + f.otro)} y el pago es de ${cop(f.total)}` };
  return { partes: [{ medio: "efectivo", monto: f.efectivo }, { medio: f.otroMedio, monto: f.otro }] };
}

const MEDIO_RECIBO: Record<MedioPago, string> = { efectivo: "efectivo", transferencia: "transferencia bancaria", consignacion: "consignación" };

/** "transferencia bancaria", o "efectivo ($ 500.000) y transferencia bancaria ($ 636.707)" en un mixto. */
export function medioRecibo(p: Pago): string {
  const partes = partesDe(p);
  if (partes.length === 1) return MEDIO_RECIBO[partes[0].medio];
  return partes.map((x) => `${MEDIO_RECIBO[x.medio]} (${cop(x.monto)})`).join(" y ");
}
