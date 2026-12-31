const copFmt = new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", maximumFractionDigits: 0 });
const numFmt = new Intl.NumberFormat("es-CO", { maximumFractionDigits: 0 });
const fechaFmt = new Intl.DateTimeFormat("es-CO", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" });

export const cop = (n: number) => copFmt.format(n);
export const num = (n: number) => numFmt.format(n);
export const fecha = (iso: string) => fechaFmt.format(new Date(iso + "T00:00:00Z")).replace(".", "");
export const pct = (x: number, dec = 2) => `${(x * 100).toFixed(dec).replace(".", ",")} %`;

/** Millones abreviados para KPIs: 1.234.567.890 → "$1.234,6 M" */
export const millones = (n: number) => `$${(n / 1_000_000).toLocaleString("es-CO", { maximumFractionDigits: 1 })} M`;

export const MODELO_LABEL = { contado: "Contado", sin_interes: "Cuotas sin interés", credito: "Financiación directa" } as const;

/** Parsea "1.500.000" o "1500000" → 1500000 */
export const parseMonto = (s: string) => Number(s.replace(/[^\d]/g, "")) || 0;

export const MESES = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];
export const MESES_CORTOS = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];

/** Partes de la fecha como en la plantilla (Día | Mes | Año). */
export const partesFecha = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return { dia: d, mes: m, mesCorto: MESES_CORTOS[m - 1], mesLargo: MESES[m - 1], anio: y };
};

/** "22 días del mes de mayo del año 2025" (cierre de la promesa). */
export const fechaContrato = (iso: string) => {
  const p = partesFecha(iso);
  return `${p.dia} días del mes de ${p.mesLargo.toLowerCase()} del año ${p.anio}`;
};

/** Fracción -> texto de porcentaje para un campo (0.021 -> "2,1"; 0.02 -> "2"). */
export const pctATexto = (fraccion: number) => String(Math.round(fraccion * 1e6) / 1e4).replace(".", ",");

/** Texto de porcentaje -> fracción ("2,1" -> 0.021). `NaN` si no es un número válido. */
export const textoAPct = (texto: string) => {
  const limpio = texto.trim().replace("%", "").trim().replace(",", ".");
  return limpio === "" || Number.isNaN(Number(limpio)) ? NaN : Math.round(Number(limpio) * 1e4) / 1e6;
};
