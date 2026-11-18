/**
 * Puente puro entre la BD y el motor financiero: las aplicaciones de pago se guardan
 * inmutables (por etiqueta de cuota y concepto) y de ellas se reconstruyen las cuotas.
 */
import type { Cuota } from "./index";

export type FilaCuota = Omit<Cuota, "pagado" | "moraPagada">;

export type FilaAplicacion = {
  cuotaEtiqueta: string | null;
  concepto: "mora" | "interes" | "capital" | "abono_extra" | "gastos_admin";
  valor: number;
};

export function aFilas(c: Cuota[]): FilaCuota[] {
  return c.map(({ pagado: _p, moraPagada: _m, ...fila }) => fila);
}

export function armarCuotas(filas: FilaCuota[], aplicaciones: FilaAplicacion[]): Cuota[] {
  const pagado = new Map<string, number>();
  const mora = new Map<string, number>();
  for (const a of aplicaciones) {
    if (a.cuotaEtiqueta === null) continue;
    if (a.concepto === "mora") mora.set(a.cuotaEtiqueta, (mora.get(a.cuotaEtiqueta) ?? 0) + a.valor);
    else if (a.concepto === "interes" || a.concepto === "capital" || a.concepto === "abono_extra")
      pagado.set(a.cuotaEtiqueta, (pagado.get(a.cuotaEtiqueta) ?? 0) + a.valor);
  }
  return filas.map((f) => ({ ...f, pagado: pagado.get(f.etiqueta) ?? 0, moraPagada: mora.get(f.etiqueta) ?? 0 }));
}

/** Diferencia entre dos estados de la misma tabla -> filas de aplicación (mora, interés, capital). */
export function desglosarAplicacion(antes: Cuota[], despues: Cuota[]): FilaAplicacion[] {
  const previo = new Map(antes.map((c) => [c.etiqueta, c]));
  const out: FilaAplicacion[] = [];
  for (const d of despues) {
    const a = previo.get(d.etiqueta);
    if (!a) continue;
    const dMora = d.moraPagada - a.moraPagada;
    const dOrd = (d.pagado - d.abonoExtra) - (a.pagado - a.abonoExtra);
    const interesPend = Math.max(0, a.interes - (a.pagado - a.abonoExtra));
    const interes = Math.min(Math.max(dOrd, 0), interesPend);
    const capital = dOrd - interes;
    if (dMora) out.push({ cuotaEtiqueta: d.etiqueta, concepto: "mora", valor: dMora });
    if (interes) out.push({ cuotaEtiqueta: d.etiqueta, concepto: "interes", valor: interes });
    if (capital) out.push({ cuotaEtiqueta: d.etiqueta, concepto: "capital", valor: capital });
  }
  return out;
}
