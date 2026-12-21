/** Geometría del plano en coordenadas del SVG (las de getBBox). */
export type Caja = { x: number; y: number; width: number; height: number };

/** Caja que contiene todas las cajas, ampliada `margen` por cada lado; null si no hay cajas. */
export function encuadre(cajas: Caja[], margen: number): Caja | null {
  if (!cajas.length) return null;
  const x0 = Math.min(...cajas.map((c) => c.x));
  const y0 = Math.min(...cajas.map((c) => c.y));
  const x1 = Math.max(...cajas.map((c) => c.x + c.width));
  const y1 = Math.max(...cajas.map((c) => c.y + c.height));
  return { x: x0 - margen, y: y0 - margen, width: x1 - x0 + 2 * margen, height: y1 - y0 + 2 * margen };
}

/** ¿El centro de `c` cae dentro de alguna de las cajas? (sirve para saber de qué lote es un número). */
export function centroDentro(c: Caja, cajas: Caja[]): boolean {
  const cx = c.x + c.width / 2;
  const cy = c.y + c.height / 2;
  return cajas.some((k) => cx >= k.x && cx <= k.x + k.width && cy >= k.y && cy <= k.y + k.height);
}

const contiene = (k: Caja, c: Caja) => c.x >= k.x && c.y >= k.y && c.x + c.width <= k.x + k.width && c.y + c.height <= k.y + k.height;

/**
 * ¿Se oculta este texto del plano? Solo si cabe completo dentro de un lote oculto y su centro no está en un lote
 * visible: así las etiquetas que montan sobre dos lotes (manzanas) y los números de lotes vecinos inclinados se ven.
 */
export function textoOculto(t: Caja, fuera: Caja[], dentro: Caja[]): boolean {
  return !centroDentro(t, dentro) && fuera.some((k) => contiene(k, t));
}
