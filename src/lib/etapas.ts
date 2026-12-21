/** Selección de etapa en la UI: "" = todas, "sin" = lotes sin etapa, si no el id de la etapa. */
export const TODAS = "";
export const SIN_ETAPA = "sin";

export function loteEnEtapa(l: { etapaId: string | null }, sel: string): boolean {
  if (sel === TODAS) return true;
  if (sel === SIN_ETAPA) return l.etapaId === null;
  return l.etapaId === sel;
}
