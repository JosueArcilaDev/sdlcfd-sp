import type { NuevaVentaInput } from "../types";
import { cuotasIniciales, tablaAmortizacion } from "./index";

/** Construye las cuotas (iniciales + tabla) de una venta nueva. Se usa también para la vista previa. */
export function construirPlan(i: Omit<NuevaVentaInput, "clienteId" | "loteIds" | "medio" | "gastosAdmin">) {
  const iniciales = cuotasIniciales(i.iniciales.filter((x) => x.valor > 0));
  const totalInicial = iniciales.reduce((a, c) => a + c.valor, 0);
  const montoCredito = Math.max(0, i.precio - i.descuento - totalInicial);
  const tasa = i.modelo === "credito" ? i.tasaMensual : 0;
  const plan = i.modelo === "contado" || montoCredito === 0 ? [] : tablaAmortizacion({ monto: montoCredito, tasaMensual: tasa, plazo: i.plazo, cuotaFija: i.cuotaFija, fechaDesembolso: i.fechaDesembolso });
  return { iniciales, plan, totalInicial, montoCredito, tasa, cuotaFija: plan[0] ? plan[0].interes + plan[0].capital : 0 };
}
