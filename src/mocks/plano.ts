/**
 * Plano de ejemplo de la Urbanización Alejandría (simplificado a partir de la ficha del lote).
 * En el sistema real este SVG sale del CAD: cada lote es una figura cuyo id es "MANZANA-NÚMERO" (ej. "G-07").
 * El mapa no depende de cómo se dibujó el SVG: solo busca figuras por id.
 *
 * Numeración (igual que la ficha del lote G-07): fila sur 1..N de occidente a oriente,
 * fila norte N+1..2N de oriente a occidente. Así el lote 7 colinda al norte con el 20.
 */

export interface Manzana {
  letra: string;
  x: number;
  y: number;
  porFila: number;
  calles: { norte: string; sur: string; occidente: string; oriente: string };
}

export const LOTE_W = 30; // 6 m
export const LOTE_H = 70; // 14 m

export const MANZANAS: Manzana[] = [
  { letra: "G", x: 70, y: 80, porFila: 13, calles: { norte: "Calle 5 S", sur: "Calle 4 AS", occidente: "Carrera 1", oriente: "Carrera 2" } },
  { letra: "O", x: 520, y: 80, porFila: 16, calles: { norte: "Calle 5 S", sur: "Calle 4 AS", occidente: "Carrera 2", oriente: "Carrera 3" } },
  { letra: "P", x: 70, y: 280, porFila: 13, calles: { norte: "Calle 4 AS", sur: "Calle 4 BS", occidente: "Carrera 1", oriente: "Carrera 2" } },
  { letra: "Q", x: 520, y: 280, porFila: 10, calles: { norte: "Calle 4 AS", sur: "Calle 4 BS", occidente: "Carrera 2", oriente: "zona verde" } },
  { letra: "R", x: 70, y: 480, porFila: 10, calles: { norte: "Calle 4 BS", sur: "Calle 4 CS", occidente: "Carrera 1", oriente: "zona comunal" } },
];

export interface FiguraLote {
  id: string;
  manzana: string;
  numero: number;
  fila: "sur" | "norte";
  pos: number; // posición de occidente a oriente (1..N)
  x: number;
  y: number;
}

export const loteId = (mz: string, n: number) => `${mz}-${String(n).padStart(2, "0")}`;

export const figuras: FiguraLote[] = MANZANAS.flatMap((m) => {
  const out: FiguraLote[] = [];
  for (let p = 1; p <= m.porFila; p++) {
    out.push({ id: loteId(m.letra, p), manzana: m.letra, numero: p, fila: "sur", pos: p, x: m.x + (p - 1) * LOTE_W, y: m.y + LOTE_H });
    const n = 2 * m.porFila + 1 - p;
    out.push({ id: loteId(m.letra, n), manzana: m.letra, numero: n, fila: "norte", pos: p, x: m.x + (p - 1) * LOTE_W, y: m.y });
  }
  return out.sort((a, b) => a.numero - b.numero);
});

const via = (x: number, y: number, w: number, h: number) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" class="via"/>`;
const viaLbl = (x: number, y: number, t: string, vertical = false) =>
  `<text x="${x}" y="${y}" class="via-lbl"${vertical ? ` transform="rotate(-90 ${x} ${y})"` : ""}>${t.toUpperCase()}</text>`;

export function planoSvg(): string {
  const lotes = figuras.map((f) => `<rect id="${f.id}" class="lote" x="${f.x}" y="${f.y}" width="${LOTE_W}" height="${LOTE_H}"/>`).join("");
  const etiquetas = figuras.map((f) => `<text x="${f.x + LOTE_W / 2}" y="${f.y + LOTE_H / 2 + 4}" class="lbl">${f.numero}</text>`).join("");
  const mzs = MANZANAS.map((m) => `<g class="mz-tag"><circle cx="${m.x + (m.porFila * LOTE_W) / 2}" cy="${m.y + LOTE_H}" r="15"/><text x="${m.x + (m.porFila * LOTE_W) / 2}" y="${m.y + LOTE_H + 5}">${m.letra}</text></g>`).join("");
  const arboles = Array.from({ length: 22 }, (_, i) => {
    const x = 870 + (i % 6) * 48 + ((i * 7) % 13);
    const y = 300 + Math.floor(i / 6) * 90 + ((i * 11) % 17);
    return `<circle cx="${x}" cy="${y}" r="9" class="arbol"/>`;
  }).join("");

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 700" font-family="system-ui, sans-serif">
  <rect width="1200" height="700" class="fondo"/>
  ${via(0, 30, 1200, 50)}${via(0, 220, 1200, 60)}${via(0, 420, 850, 60)}${via(0, 620, 850, 50)}
  ${via(20, 30, 50, 640)}${via(460, 30, 60, 590)}${via(1000, 30, 50, 190)}
  ${viaLbl(600, 61, "Calle 5 S")}${viaLbl(330, 256, "Calle 4 AS")}${viaLbl(330, 456, "Calle 4 BS")}${viaLbl(330, 651, "Calle 4 CS")}
  ${viaLbl(50, 380, "Carrera 1", true)}${viaLbl(495, 560, "Carrera 2", true)}${viaLbl(1030, 160, "Carrera 3", true)}
  <rect x="830" y="280" width="340" height="390" rx="10" class="verde"/>${arboles}
  <text x="1000" y="650" class="verde-lbl">ZONA VERDE · PARQUE</text>
  <rect x="378" y="480" width="82" height="140" rx="6" class="verde"/>
  <text x="419" y="555" class="verde-lbl" font-size="10">Z. COMUNAL</text>
  <rect x="1050" y="80" width="130" height="140" rx="6" class="verde"/>
  <g class="lotes">${lotes}</g>
  <g class="etiquetas" pointer-events="none">${etiquetas}</g>
  <g pointer-events="none">${mzs}</g>
  <text x="1185" y="22" class="norte">N ↑</text>
</svg>`;
}
