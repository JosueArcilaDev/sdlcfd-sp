const formato = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Bogota",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** Fecha calendario de Bogotá (UTC-5) en formato YYYY-MM-DD. */
export function hoyBogota(ahora: Date = new Date()): string {
  return formato.format(ahora);
}
