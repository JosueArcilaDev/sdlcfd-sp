/**
 * Histórico de pagos mes a mes (desprendible del cliente y reporte mensual para el contador).
 * Cuenta lo que se pagó en cada mes (caja), según la fecha del pago; un reverso resta en el mes en que
 * se hizo, así un mes ya entregado al contador no cambia. Funciones puras sobre las `Venta` de la UI.
 */
import { textoMedios } from "./medios-pago";
import type { Pago, Venta } from "./types";

export type Rango = { desde: string; hasta: string };

export type Conceptos = { interes: number; mora: number; capital: number; abonoExtra: number; gastosAdmin: number; total: number };
export type MesVenta = Conceptos & { mes: string; recibos: string[]; medios: string; saldoCapital: number };
export type MesTotal = Conceptos & { mes: string };

const CEROS: Conceptos = { interes: 0, mora: 0, capital: 0, abonoExtra: 0, gastosAdmin: 0, total: 0 };
const CLAVES = Object.keys(CEROS) as (keyof Conceptos)[];

const mesDe = (fecha: string) => fecha.slice(0, 7);
const ultimoDia = (mes: string) => {
  const [a, m] = mes.split("-").map(Number);
  return `${mes}-${String(new Date(Date.UTC(a, m, 0)).getUTCDate()).padStart(2, "0")}`;
};
const sumar = (a: Conceptos, b: Conceptos): Conceptos => Object.fromEntries(CLAVES.map((k) => [k, a[k] + b[k]])) as Conceptos;

/** Lo que aporta un pago a cada concepto; un reverso trae sus montos en negativo. */
function conceptosDe(p: Pago, pagos: Pago[]): Conceptos {
  const origen = p.tipo === "reverso" ? pagos.find((x) => x.id === p.reversaDe) : p;
  const c = { ...CEROS };
  if (origen?.tipo === "gastos_admin") c.gastosAdmin = p.tipo === "reverso" ? -origen.monto : p.monto;
  else if (origen?.tipo === "abono_extra") c.abonoExtra = p.capital ?? 0;
  else {
    c.interes = p.intereses ?? 0;
    c.mora = p.mora ?? 0;
    c.capital = p.capital ?? 0;
  }
  c.total = c.interes + c.mora + c.capital + c.abonoExtra + c.gastosAdmin;
  return c;
}

/** Meses con pagos de la venta dentro del rango, con el saldo de capital al cierre de cada uno. */
export function historialVenta(v: Venta, r: Rango): { meses: MesVenta[]; totales: Conceptos } {
  const pagos = [...v.pagos].sort((a, b) => a.fecha.localeCompare(b.fecha));
  const enRango = pagos.filter((p) => p.fecha >= r.desde && p.fecha <= r.hasta);
  const meses = [...new Set(enRango.map((p) => mesDe(p.fecha)))].sort().map((mes): MesVenta => {
    const del = enRango.filter((p) => mesDe(p.fecha) === mes);
    const c = del.reduce((t, p) => sumar(t, conceptosDe(p, pagos)), { ...CEROS });
    const cierre = ultimoDia(mes);
    const pagadoCapital = pagos.filter((p) => p.fecha <= cierre).reduce((s, p) => {
      const x = conceptosDe(p, pagos);
      return s + x.capital + x.abonoExtra;
    }, 0);
    const medios = [...new Set(del.filter((p) => p.tipo !== "reverso").map(textoMedios))].join(" / ");
    return { mes, ...c, recibos: del.map((p) => p.recibo), medios, saldoCapital: v.precio - v.descuento - pagadoCapital };
  });
  return { meses, totales: meses.reduce((t, m) => sumar(t, m), { ...CEROS }) };
}

/** Meses "AAAA-MM" desde el mes de `desde` hasta el de `hasta`. */
function mesesDelRango(r: Rango): string[] {
  const out: string[] = [];
  let [a, m] = mesDe(r.desde).split("-").map(Number);
  const fin = mesDe(r.hasta);
  for (let mes = mesDe(r.desde); mes <= fin; ) {
    out.push(mes);
    m++;
    if (m > 12) { m = 1; a++; }
    mes = `${a}-${String(m).padStart(2, "0")}`;
  }
  return out;
}

/** Reporte mensual para el contador: una fila por cada mes del rango (también sin pagos), todas las ventas. */
export function informeMensual(ventas: Venta[], r: Rango): { meses: MesTotal[]; totales: Conceptos } {
  const porMes = new Map(mesesDelRango(r).map((mes) => [mes, { ...CEROS }]));
  for (const v of ventas) for (const m of historialVenta(v, r).meses) porMes.set(m.mes, sumar(porMes.get(m.mes) ?? { ...CEROS }, m));
  const meses = [...porMes].map(([mes, c]) => ({ mes, ...c }));
  return { meses, totales: meses.reduce((t, m) => sumar(t, m), { ...CEROS }) };
}

export const rangoMeses = (desdeMes: string, hastaMes: string): Rango => ({ desde: `${desdeMes}-01`, hasta: ultimoDia(hastaMes) });
export const rangoAnio = (anio: number): Rango => ({ desde: `${anio}-01-01`, hasta: `${anio}-12-31` });
/** Del primer día de hace 11 meses al último del mes de `hoy`. */
export function ultimos12Meses(hoy: string): Rango {
  const [a, m] = mesDe(hoy).split("-").map(Number);
  const k = a * 12 + (m - 1) - 11;
  return rangoMeses(`${Math.floor(k / 12)}-${String((k % 12) + 1).padStart(2, "0")}`, mesDe(hoy));
}

const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
/** "2025-03" → "marzo 2025". */
export const nombreMes = (mes: string) => `${MESES[Number(mes.slice(5, 7)) - 1]} ${mes.slice(0, 4)}`;

export const COLUMNAS_MES: [keyof Conceptos, string][] = [
  ["interes", "Intereses corrientes"],
  ["mora", "Intereses de mora"],
  ["capital", "Capital"],
  ["abonoExtra", "Abono extra"],
  ["gastosAdmin", "Gastos administrativos"],
  ["total", "Total pagado"],
];

type Celda = string | number;

/** Hojas del Excel del informe (filas de celdas): "Por venta", "Mes a mes" y "Total mensual", con su fila de total. */
export function hojasExcel(ventas: Venta[], r: Rango, nombreCliente: (clienteId: string) => string | undefined): Record<string, Celda[][]> {
  const cols = COLUMNAS_MES.map(([, t]) => t);
  const valores = (c: Conceptos) => COLUMNAS_MES.map(([k]) => c[k]);
  const hist = ventas.map((v) => ({ v, h: historialVenta(v, r) }));
  const porVenta: Celda[][] = [["Promesa", "Cliente", "Lote(s)", ...cols]];
  for (const { v, h } of hist) porVenta.push([v.codigo, nombreCliente(v.clienteId) ?? "", v.loteIds.join(", "), ...valores(h.totales)]);
  const mensual = informeMensual(ventas, r);
  porVenta.push(["TOTAL", "", "", ...valores(mensual.totales)]);

  const mesAMes: Celda[][] = [["Promesa", "Cliente", "Mes", "Recibos", "Medio de pago", ...cols, "Saldo de capital al cierre"]];
  for (const { v, h } of hist) {
    for (const m of h.meses) mesAMes.push([v.codigo, nombreCliente(v.clienteId) ?? "", m.mes, m.recibos.join(", "), m.medios, ...valores(m), m.saldoCapital]);
  }

  const total: Celda[][] = [["Mes", ...cols], ...mensual.meses.map((m) => [m.mes, ...valores(m)]), ["TOTAL", ...valores(mensual.totales)]];
  return { "Por venta": porVenta, "Mes a mes": mesAMes, "Total mensual": total };
}
