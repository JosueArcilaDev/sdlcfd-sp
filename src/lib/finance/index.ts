/**
 * Motor financiero de SDLCFD SP.
 * Replica las fórmulas de la "PLANTILLA TABLA AMORTIZACION.xls" de Constructora Gemma:
 *
 *   Cuota (N)          = ROUND(-PMT(tasa; plazo; monto))  (+ abono extra de la fila)
 *   Intereses (M)      = ROUNDDOWN(saldo_anterior * tasa)
 *   Abono capital (K)  = MIN(cuota - intereses; saldo_anterior)
 *   Saldo capital (F)  = ROUNDDOWN(saldo_anterior - abono capital - abono extra)
 *   Vencimiento        = mismo día del desembolso, mes siguiente
 *   Abono extra (I)    = se suma a la fila; la cuota NO cambia, por lo tanto se reduce el plazo
 *
 * Y las reglas de la promesa de compraventa (cláusula TERCERA):
 *   - Los pagos se aplican primero a intereses pendientes (incluida mora) y el excedente a capital.
 *   - En mora se causan intereses moratorios (art. 884 C. de Co.).
 *
 * TypeScript puro: sin React, sin BD. Pesos colombianos enteros.
 */

export type Modelo = "contado" | "sin_interes" | "credito";
export type EstadoCuota = "pagada" | "parcial" | "vencida" | "pendiente";

export interface Cuota {
  n: number;
  etiqueta: string; // "Inicial 1", "Inicial 1.1", "1", "2"...
  tipo: "inicial" | "cuota";
  fecha: string; // YYYY-MM-DD
  interes: number;
  capital: number;
  abonoExtra: number;
  valor: number; // total cuota = interes + capital + abonoExtra
  saldo: number; // saldo capital después de la fila
  pagado: number;
  moraPagada: number;
}

// ---------- fechas ----------

export function addMonths(iso: string, months: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const target = new Date(Date.UTC(y, m - 1 + months, 1));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(d, lastDay));
  return target.toISOString().slice(0, 10);
}

export function addDays(iso: string, days: number): string {
  const d = new Date(iso + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export const diasEntre = (desde: string, hasta: string) => Math.round((Date.parse(hasta) - Date.parse(desde)) / 86_400_000);

// ---------- fórmulas de Excel ----------

/** -PMT(tasa; n; va) de Excel, redondeado como en la plantilla. */
export function pmt(tasa: number, n: number, monto: number): number {
  if (n <= 0) return 0;
  if (tasa === 0) return Math.round(monto / n);
  return Math.round((monto * tasa) / (1 - Math.pow(1 + tasa, -n)));
}

/** Tasa efectiva anual desde la mensual (bloque "CONVERSIÓN DE TASAS"). */
export const tasaEA = (tasaMensual: number) => Math.pow(1 + tasaMensual, 12) - 1;

export interface TablaInput {
  monto: number; // monto del crédito = valor lote - total abonado
  tasaMensual: number;
  plazo: number; // meses
  fechaDesembolso: string; // la cuota 1 vence un mes después, mismo día
  cuotaFija?: number; // si se pacta un valor de cuota (hoja "LOTES MANZANA R #17 Y #18")
  abonosExtra?: Record<number, number>; // columna "Abono extra" por número de cuota
  nInicial?: number;
}

/** Genera la tabla de amortización cuota fija exactamente como la plantilla. */
export function tablaAmortizacion(input: TablaInput): Cuota[] {
  const { monto, tasaMensual: t, plazo, fechaDesembolso, abonosExtra = {}, nInicial = 1 } = input;
  const cuota = input.cuotaFija ?? pmt(t, plazo, monto);
  if (monto <= 0 || cuota <= 0) return [];
  if (cuota <= Math.floor(monto * t)) throw new Error("La cuota no alcanza a cubrir los intereses");

  const filas: Cuota[] = [];
  let saldo = monto;
  for (let k = 1; saldo > 0 && k <= 600; k++) {
    const n = nInicial + k - 1;
    const interes = Math.floor(saldo * t);
    let capital = Math.min(cuota - interes, saldo);
    // Sin interés, el redondeo de la cuota puede dejar pesos sueltos: se liquidan en la última cuota pactada.
    if (t === 0 && k === plazo && !input.cuotaFija) capital = saldo;
    const extra = Math.min(abonosExtra[n] ?? 0, saldo - capital);
    saldo = Math.floor(saldo - capital - extra);
    filas.push({ n, etiqueta: String(n), tipo: "cuota", fecha: addMonths(fechaDesembolso, k), interes, capital, abonoExtra: extra, valor: interes + capital + extra, saldo, pagado: extra, moraPagada: 0 });
  }
  return filas;
}

/** Cuotas de la inicial ("Inicial 1", "Inicial 1.1", "Inicial 1.2"...), como en la promesa. */
export function cuotasIniciales(items: { valor: number; fecha: string }[]): Cuota[] {
  return items.map((it, i) => ({
    n: 0,
    etiqueta: i === 0 ? "Inicial 1" : `Inicial 1.${i}`,
    tipo: "inicial",
    fecha: it.fecha,
    interes: 0,
    capital: it.valor,
    abonoExtra: 0,
    valor: it.valor,
    saldo: 0,
    pagado: 0,
    moraPagada: 0,
  }));
}

// ---------- estado ----------

/** Lo pagado de la cuota ordinaria (sin el abono extra, que se paga al registrarse). */
const pagadoOrdinario = (c: Cuota) => c.pagado - c.abonoExtra;
const valorOrdinario = (c: Cuota) => c.valor - c.abonoExtra;
export const capitalPagado = (c: Cuota) => Math.min(c.capital, Math.max(0, pagadoOrdinario(c) - c.interes));

export function estadoCuota(c: Cuota, hoy: string): EstadoCuota {
  if (c.pagado >= c.valor) return "pagada";
  if (c.fecha < hoy) return "vencida";
  if (pagadoOrdinario(c) > 0) return "parcial";
  return "pendiente";
}

/** Intereses moratorios causados y no pagados de una cuota vencida (sobre el capital en mora). */
export function moraCuota(c: Cuota, hoy: string, tasaMoraMensual: number): number {
  if (c.pagado >= c.valor || c.fecha >= hoy) return 0;
  const base = c.capital - capitalPagado(c) + Math.max(0, c.interes - pagadoOrdinario(c));
  const causada = Math.floor(base * (tasaMoraMensual / 30) * diasEntre(c.fecha, hoy));
  return Math.max(0, causada - c.moraPagada);
}

export interface Resumen {
  saldoCapital: number; // lo que falta del precio
  totalPagado: number;
  cuotasPagadas: number;
  cuotasRestantes: number;
  cuotasVencidas: number;
  valorVencido: number;
  interesVencido: number;
  moraCausada: number;
  totalParaPonerseAlDia: number;
  proximaCuota: Cuota | null;
  diasMora: number;
  interesesFuturos: number;
}

export function resumen(cuotas: Cuota[], hoy: string, tasaMoraMensual = 0): Resumen {
  const r: Resumen = { saldoCapital: 0, totalPagado: 0, cuotasPagadas: 0, cuotasRestantes: 0, cuotasVencidas: 0, valorVencido: 0, interesVencido: 0, moraCausada: 0, totalParaPonerseAlDia: 0, proximaCuota: null, diasMora: 0, interesesFuturos: 0 };
  let primeraVencida: string | null = null;
  for (const c of cuotas) {
    r.saldoCapital += c.capital - capitalPagado(c);
    r.totalPagado += c.pagado + c.moraPagada;
    const e = estadoCuota(c, hoy);
    if (e === "pagada") {
      r.cuotasPagadas++;
      continue;
    }
    r.cuotasRestantes++;
    r.proximaCuota ??= c;
    if (e === "vencida") {
      r.cuotasVencidas++;
      r.valorVencido += c.valor - c.pagado;
      r.interesVencido += Math.max(0, c.interes - pagadoOrdinario(c));
      r.moraCausada += moraCuota(c, hoy, tasaMoraMensual);
      primeraVencida ??= c.fecha;
    } else {
      r.interesesFuturos += Math.max(0, c.interes - pagadoOrdinario(c));
    }
  }
  r.totalParaPonerseAlDia = r.valorVencido + r.moraCausada;
  r.diasMora = primeraVencida ? diasEntre(primeraVencida, hoy) : 0;
  return r;
}

// ---------- operaciones ----------

export interface Aplicacion {
  cuotas: Cuota[];
  mora: number;
  intereses: number;
  capital: number;
  sobrante: number;
  detalle: string[]; // etiquetas de cuotas tocadas
}

/**
 * Aplica un pago según la cláusula TERCERA: primero intereses de mora, luego cada cuota
 * en orden de vencimiento (intereses y después capital).
 */
export function aplicarPago(cuotas: Cuota[], monto: number, hoy: string, tasaMoraMensual = 0): Aplicacion {
  const orden = cuotas.map((c, i) => ({ c: { ...c }, i })).sort((a, b) => a.c.fecha.localeCompare(b.c.fecha) || a.i - b.i);
  let resto = monto;
  let mora = 0, intereses = 0, capital = 0;
  const tocadas = new Set<string>();

  for (const o of orden) {
    if (resto <= 0) break;
    const m = Math.min(resto, moraCuota(o.c, hoy, tasaMoraMensual));
    if (m > 0) {
      o.c.moraPagada += m;
      resto -= m;
      mora += m;
    }
  }
  for (const o of orden) {
    if (resto <= 0) break;
    const falta = o.c.valor - o.c.pagado;
    if (falta <= 0) continue;
    const abono = Math.min(resto, falta);
    const interesPend = Math.max(0, o.c.interes - pagadoOrdinario(o.c));
    intereses += Math.min(abono, interesPend);
    capital += Math.max(0, abono - interesPend);
    o.c.pagado += abono;
    resto -= abono;
    tocadas.add(o.c.tipo === "inicial" ? o.c.etiqueta : `Cuota ${o.c.etiqueta}`);
  }
  const out = [...cuotas];
  orden.forEach((o) => (out[o.i] = o.c));
  return { cuotas: out, mora, intereses, capital, sobrante: resto, detalle: [...tocadas] };
}

/**
 * Abono extra a capital (columna "Abono extra" de la plantilla): se registra en la primera cuota
 * sin pagar, se rehace la tabla desde ahí con la MISMA cuota y por eso se acorta el plazo.
 */
export function abonoExtra(plan: Cuota[], monto: number, tasaMensual: number, cuotaFija: number): Cuota[] {
  const i = plan.findIndex((c) => c.pagado < c.valor);
  if (i === -1 || monto <= 0) return plan;
  const fila = plan[i];
  const saldoAnterior = i > 0 ? plan[i - 1].saldo : fila.saldo + fila.capital + fila.abonoExtra;
  const extras: Record<number, number> = { [fila.n]: fila.abonoExtra + monto };
  const fechaBase = addMonths(fila.fecha, -1);
  const nueva = tablaAmortizacion({ monto: saldoAnterior, tasaMensual, plazo: 0, cuotaFija, fechaDesembolso: fechaBase, abonosExtra: extras, nInicial: fila.n });
  // conserva lo ya pagado de la fila actual
  nueva[0] = { ...nueva[0], pagado: fila.pagado - fila.abonoExtra + nueva[0].abonoExtra, moraPagada: fila.moraPagada };
  return [...plan.slice(0, i), ...nueva];
}

export interface RefinanciacionInput {
  tasaMensual: number;
  plazo: number;
  fechaDesembolso: string;
  capitalizarIntereses: boolean;
  hoy: string;
}

/** Rehace la tabla sobre el saldo pendiente del crédito (cuotas ya pagadas no cambian). */
export function refinanciar(plan: Cuota[], input: RefinanciacionInput): { plan: Cuota[]; base: number } {
  const i = plan.findIndex((c) => c.pagado < c.valor);
  if (i === -1) return { plan, base: 0 };
  const cerradas = plan.slice(0, i);
  const actual = plan[i];
  let siguienteN = actual.n;
  let capital = plan.slice(i).reduce((s, c) => s + c.capital, 0);
  if (pagadoOrdinario(actual) > 0) {
    const interes = Math.min(actual.interes, pagadoOrdinario(actual));
    const cap = pagadoOrdinario(actual) - interes;
    capital -= cap;
    const saldoPrevio = i > 0 ? plan[i - 1].saldo : actual.saldo + actual.capital + actual.abonoExtra;
    cerradas.push({ ...actual, interes, capital: cap, valor: actual.pagado, saldo: saldoPrevio - cap - actual.abonoExtra });
    siguienteN++;
  }
  const interesNoPagado = input.capitalizarIntereses ? resumen(plan, input.hoy).interesVencido : 0;
  const base = capital + interesNoPagado;
  const nuevo = tablaAmortizacion({ monto: base, tasaMensual: input.tasaMensual, plazo: input.plazo, fechaDesembolso: input.fechaDesembolso, nInicial: siguienteN });
  return { plan: [...cerradas, ...nuevo], base };
}

export const total = (cuotas: Cuota[], k: "interes" | "capital" | "abonoExtra" | "valor" | "pagado") => cuotas.reduce((s, c) => s + c[k], 0);

// ---------- números a letras (recibos y promesa) ----------

const U = ["", "UN", "DOS", "TRES", "CUATRO", "CINCO", "SEIS", "SIETE", "OCHO", "NUEVE", "DIEZ", "ONCE", "DOCE", "TRECE", "CATORCE", "QUINCE", "DIECISÉIS", "DIECISIETE", "DIECIOCHO", "DIECINUEVE", "VEINTE", "VEINTIUN", "VEINTIDÓS", "VEINTITRÉS", "VEINTICUATRO", "VEINTICINCO", "VEINTISÉIS", "VEINTISIETE", "VEINTIOCHO", "VEINTINUEVE"];
const D = ["", "", "", "TREINTA", "CUARENTA", "CINCUENTA", "SESENTA", "SETENTA", "OCHENTA", "NOVENTA"];
const C = ["", "CIENTO", "DOSCIENTOS", "TRESCIENTOS", "CUATROCIENTOS", "QUINIENTOS", "SEISCIENTOS", "SETECIENTOS", "OCHOCIENTOS", "NOVECIENTOS"];

function cientos(n: number): string {
  if (n === 0) return "";
  if (n === 100) return "CIEN";
  const c = Math.floor(n / 100), r = n % 100;
  const dec = r < 30 ? U[r] : D[Math.floor(r / 10)] + (r % 10 ? " Y " + U[r % 10] : "");
  return [C[c], dec].filter(Boolean).join(" ");
}

export function numeroALetras(n: number): string {
  n = Math.floor(Math.abs(n));
  if (n === 0) return "CERO PESOS";
  const millones = Math.floor(n / 1_000_000), miles = Math.floor((n % 1_000_000) / 1000), resto = n % 1000;
  const partes: string[] = [];
  if (millones) partes.push(millones === 1 ? "UN MILLÓN" : `${numeroALetrasSimple(millones)} MILLONES`);
  if (miles) partes.push(miles === 1 ? "MIL" : `${cientos(miles)} MIL`);
  if (resto) partes.push(cientos(resto));
  const texto = partes.join(" ");
  return `${texto}${!miles && !resto && millones ? " DE" : ""} PESOS`;
}

function numeroALetrasSimple(n: number): string {
  const miles = Math.floor(n / 1000), resto = n % 1000;
  return [miles ? (miles === 1 ? "MIL" : `${cientos(miles)} MIL`) : "", cientos(resto)].filter(Boolean).join(" ");
}
