import { SIN_ETAPA, TODAS } from "./etapas";
import type { Etapa, EstadoLote } from "./types";

type LoteInforme = { id: string; manzana: string; numero: number; etapaId: string | null };
type Conteo = { disponibles: number; separados: number; vendidos: number; bloqueados: number; total: number };
export type FilaManzana = Omit<Conteo, "disponibles"> & { manzana: string; disponibles: number[] };
export type InformeEtapa = { id: string; nombre: string; manzanas: FilaManzana[]; totales: Conteo };

/**
 * Informe de lotes por etapa: para cada etapa (en su orden) y cada manzana, los números de lote
 * disponibles y cuántos hay en cada estado. «Sin etapa» aparece solo si hay lotes sin etapa.
 * Con `seleccion` (id de etapa o SIN_ETAPA) devuelve solo esa etapa.
 */
export function informePorEtapa<L extends LoteInforme>(etapas: Etapa[], lotes: L[], estadoDe: (l: L) => EstadoLote, seleccion: string = TODAS): InformeEtapa[] {
  const grupos: { id: string; nombre: string; lotes: L[] }[] = [...etapas]
    .sort((a, b) => a.orden - b.orden)
    .map((e) => ({ id: e.id, nombre: e.nombre, lotes: lotes.filter((l) => l.etapaId === e.id) }));
  const sinEtapa = lotes.filter((l) => !l.etapaId || !etapas.some((e) => e.id === l.etapaId));
  if (sinEtapa.length) grupos.push({ id: SIN_ETAPA, nombre: "Sin etapa", lotes: sinEtapa });

  return grupos
    .filter((g) => seleccion === TODAS || g.id === seleccion)
    .map((g) => {
      const porManzana = new Map<string, L[]>();
      for (const l of g.lotes) porManzana.set(l.manzana, [...(porManzana.get(l.manzana) ?? []), l]);
      const manzanas = [...porManzana.entries()]
        .sort(([a], [b]) => a.localeCompare(b, "es"))
        .map(([manzana, ls]): FilaManzana => {
          const cuenta = (e: EstadoLote) => ls.filter((l) => estadoDe(l) === e).length;
          return {
            manzana,
            disponibles: ls.filter((l) => estadoDe(l) === "disponible").map((l) => l.numero).sort((a, b) => a - b),
            separados: cuenta("separado"),
            vendidos: cuenta("vendido"),
            bloqueados: cuenta("bloqueado"),
            total: ls.length,
          };
        });
      const suma = (f: (m: FilaManzana) => number) => manzanas.reduce((a, m) => a + f(m), 0);
      return {
        id: g.id,
        nombre: g.nombre,
        manzanas,
        totales: { disponibles: suma((m) => m.disponibles.length), separados: suma((m) => m.separados), vendidos: suma((m) => m.vendidos), bloqueados: suma((m) => m.bloqueados), total: suma((m) => m.total) },
      };
    });
}
