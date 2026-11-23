/**
 * Datos de las pantallas "Vista previa" del Pro (Entregas 2 y 3) en la demostración.
 * No hay backend: todo se arma, de forma determinista, a partir de la foto real de la UI (`Datos`).
 */
import { addDays, addMonths, diasEntre, resumen, tablaAmortizacion, type Cuota } from "./finance";
import type { Cliente, MedioPago, Venta } from "./types";

const cuotas = (v: Venta): Cuota[] => [...v.iniciales, ...v.plan];
const pendiente = (c: Cuota) => c.valor - c.pagado;
const etiquetaCuota = (c: Cuota) => (c.tipo === "inicial" ? c.etiqueta : `Cuota ${c.n}`);
/** Hash entero estable de un texto (para "aleatorios" deterministas). */
const hash = (t: string) => [...t].reduce((h, ch) => (Math.imul(h, 31) + ch.charCodeAt(0)) | 0, 7) >>> 0;

// ---------- recordatorios (E2) ----------

export type Canal = "whatsapp" | "sms" | "correo";
export type Regla = { id: string; dias: number; nombre: string };

/** Reglas por defecto: 3 días antes, el día del vencimiento y 1, 7 y 15 días después. */
export const REGLAS: Regla[] = [
  { id: "r-3", dias: -3, nombre: "3 días antes" },
  { id: "r0", dias: 0, nombre: "Día del vencimiento" },
  { id: "r1", dias: 1, nombre: "1 día después" },
  { id: "r7", dias: 7, nombre: "7 días después" },
  { id: "r15", dias: 15, nombre: "15 días después" },
];

export const PLANTILLA_WHATSAPP =
  "Hola {nombre}, le recordamos que la {cuota} de su {lote} en {proyecto} por {valor} vence el {fecha}. Si ya pagó, por favor ignore este mensaje.";

export const VARIABLES_PLANTILLA = ["{nombre}", "{cuota}", "{lote}", "{proyecto}", "{valor}", "{fecha}"];

export function aplicarPlantilla(plantilla: string, vars: Record<string, string>): string {
  return plantilla.replace(/\{(\w+)\}/g, (m, k: string) => vars[k] ?? m);
}

export type Mensaje = {
  id: string;
  ventaId: string;
  cliente: string;
  destino: string;
  canal: Canal;
  regla: Regla;
  cuota: string;
  vence: string;
  valor: number;
  enviado: string;
  estado: "enviado" | "fallido";
  error?: string;
};

/**
 * Bandeja simulada: por cada cuota con saldo que vence entre hace 15 días y dentro de 3, un mensaje por cada regla
 * cuya fecha ya llegó y por cada canal que tiene el cliente. Unos pocos salen "fallidos" para mostrar la bandeja de errores.
 */
export function bandejaRecordatorios(ventas: Venta[], cliente: (id: string) => Cliente | undefined, hoy: string): Mensaje[] {
  const out: Mensaje[] = [];
  for (const v of ventas) {
    const c = cliente(v.clienteId);
    if (!c) continue;
    for (const q of cuotas(v)) {
      if (pendiente(q) <= 0) continue;
      const atraso = diasEntre(q.fecha, hoy);
      if (atraso < -3 || atraso > 15) continue;
      for (const regla of REGLAS.filter((r) => r.dias <= atraso)) {
        const canales: [Canal, string][] = [];
        if (c.celular) canales.push(["whatsapp", c.celular]);
        if (c.email) canales.push(["correo", c.email]);
        for (const [canal, destino] of canales) {
          const id = `${v.id}-${q.etiqueta}-${regla.id}-${canal}`;
          const falla = hash(id) % 9 === 0;
          out.push({
            id, ventaId: v.id, cliente: c.nombre, destino, canal, regla, cuota: etiquetaCuota(q), vence: q.fecha, valor: pendiente(q),
            enviado: addDays(q.fecha, regla.dias), estado: falla ? "fallido" : "enviado",
            ...(falla ? { error: canal === "whatsapp" ? "El número no tiene WhatsApp" : "Buzón lleno (rebote temporal)" } : {}),
          });
        }
      }
    }
  }
  return out.sort((a, b) => b.enviado.localeCompare(a.enviado) || a.cliente.localeCompare(b.cliente));
}

// ---------- conciliación Davivienda (E2) ----------

export type Coincidencia = "alta" | "media" | "baja" | "sin sugerencia";

export type LineaExtracto = {
  id: string;
  fecha: string;
  descripcion: string;
  referencia: string;
  valor: number;
  sugerencia?: { ventaId: string; codigo: string; cliente: string; cuota: string; valorCuota: number };
  coincidencia: Coincidencia;
  motivo: string;
};

/** Extracto de ejemplo con consignaciones que corresponden (o casi) a cuotas reales con saldo. */
export function extractoEjemplo(ventas: Venta[], cliente: (id: string) => Cliente | undefined, hoy: string): LineaExtracto[] {
  const candidatas = ventas
    .flatMap((v) => cuotas(v).filter((q) => pendiente(q) > 0 && Math.abs(diasEntre(q.fecha, hoy)) <= 40).map((q) => ({ v, q })))
    .sort((a, b) => a.q.fecha.localeCompare(b.q.fecha))
    .slice(0, 7);
  const lineas: LineaExtracto[] = candidatas.map(({ v, q }, i) => {
    const c = cliente(v.clienteId);
    const doc = (c?.documento ?? "").replace(/\D/g, "");
    const sug = { ventaId: v.id, codigo: v.codigo, cliente: c?.nombre ?? "—", cuota: etiquetaCuota(q), valorCuota: pendiente(q) };
    const fecha = addDays(hoy, -((i * 3) % 12) - 1);
    const tipo = i % 3;
    if (tipo === 0) {
      return { id: `l${i}`, fecha, descripcion: `CONSIGNACION CORRESPONSAL CC ${doc}`, referencia: doc, valor: pendiente(q), sugerencia: sug, coincidencia: "alta", motivo: "Cédula del cliente en la descripción y valor igual a la cuota" };
    }
    if (tipo === 1) {
      return { id: `l${i}`, fecha, descripcion: `TRANSFERENCIA PSE ${(c?.nombre ?? "").split(" ")[0].toUpperCase()}`, referencia: `PSE${hash(v.id) % 1_000_000}`, valor: pendiente(q), sugerencia: sug, coincidencia: "media", motivo: "Valor igual a la cuota exigible" };
    }
    const valor = Math.round((pendiente(q) * 0.97) / 1000) * 1000;
    return { id: `l${i}`, fecha, descripcion: "CONSIGNACION EFECTIVO OFICINA TULUA", referencia: `${hash(q.etiqueta + v.id) % 100_000}`, valor, sugerencia: sug, coincidencia: "baja", motivo: "Valor y fecha cercanos a una cuota" };
  });
  lineas.push({ id: "lx", fecha: addDays(hoy, -2), descripcion: "ABONO INTERESES AHORROS", referencia: "", valor: 1_843, coincidencia: "sin sugerencia", motivo: "No corresponde a ninguna venta" });
  return lineas.sort((a, b) => b.fecha.localeCompare(a.fecha));
}

// ---------- tasa de mora (E2) ----------

/** Tasa de mora mensual desde el IBC efectivo anual: mora EA = 1,5 × IBC; mensual = (1 + EA)^(1/12) − 1. */
export function moraMensualDesdeIbc(ibcEA: number): number {
  return Math.pow(1 + 1.5 * ibcEA, 1 / 12) - 1;
}

export type TasaMes = { mes: string; ibcEA: number; registradaPor: string };

/** Histórico de ejemplo de los últimos meses (falta el mes en curso, para mostrar la alerta). */
export function tasasEjemplo(hoy: string): TasaMes[] {
  const ibc = [0.1925, 0.1919, 0.1902, 0.1888, 0.1867, 0.1851, 0.1838, 0.1822, 0.1809, 0.1795, 0.1781];
  return ibc.map((x, i) => ({ mes: addMonths(hoy, -(ibc.length - i)).slice(0, 7), ibcEA: x, registradaPor: i % 2 ? "Cartera Demo" : "Gerencia Demo" }));
}

// ---------- importar ventas (E3) ----------

export type FilaImportar = {
  fila: number;
  documento: string;
  nombre: string;
  lote: string;
  precio: number;
  inicial: number;
  tasa: number;
  plazo: number;
  cuotasPagadas: number;
  saldoReportado: number;
};

export const COLUMNAS_IMPORTAR = ["documento", "nombre", "lote", "precio", "inicial", "tasa_mensual", "plazo", "cuotas_pagadas", "saldo_reportado"];

/** Saldo de capital que da el motor tras `cuotasPagadas` cuotas completas. */
export function saldoEsperado(f: Pick<FilaImportar, "precio" | "inicial" | "tasa" | "plazo" | "cuotasPagadas">, hoy: string): number {
  const plan = tablaAmortizacion({ monto: f.precio - f.inicial, tasaMensual: f.tasa, plazo: f.plazo, fechaDesembolso: hoy });
  return f.cuotasPagadas <= 0 ? f.precio - f.inicial : plan[Math.min(f.cuotasPagadas, plan.length) - 1]?.saldo ?? 0;
}

/** Archivo de ejemplo: lotes disponibles reales, un documento duplicado y un saldo que no cuadra. */
export function archivoEjemplo(lotesDisponibles: { id: string; precio: number }[], clientes: Cliente[], hoy: string): FilaImportar[] {
  const nombres = ["Martha Lucía Grajales Ríos", "Edwin Fernando Arango Toro", "Leidy Johana Muñoz Cano", "Jorge Iván Salcedo Peña", "Claudia Patricia Mora Lenis", "Rubén Darío Ospina Vélez"];
  const filas: FilaImportar[] = nombres.map((nombre, i) => {
    const l = lotesDisponibles[(i * 5) % Math.max(1, lotesDisponibles.length)] ?? { id: "G-01", precio: 62_000_000 };
    const base = { precio: l.precio, inicial: 15_000_000 + i * 1_000_000, tasa: 0.017, plazo: 72, cuotasPagadas: 3 + i };
    return { fila: i + 2, documento: String(1_115_000_000 + i * 7_919), nombre, lote: l.id, ...base, saldoReportado: saldoEsperado(base, hoy) };
  });
  if (clientes[0]) filas[2] = { ...filas[2], documento: clientes[0].documento.replace(/\D/g, ""), nombre: clientes[0].nombre };
  filas[4] = { ...filas[4], saldoReportado: filas[4].saldoReportado + 1_250_000 };
  return filas;
}

export type Validacion = { fila: FilaImportar; errores: string[]; saldoMotor: number };

export function validarImportacion(filas: FilaImportar[], clientes: Cliente[], hoy: string): Validacion[] {
  const existentes = new Set(clientes.map((c) => c.documento.replace(/\D/g, "")));
  const vistos = new Map<string, number>();
  return filas.map((f) => {
    const errores: string[] = [];
    if (existentes.has(f.documento)) errores.push("Documento duplicado: el cliente ya existe en el sistema");
    if (vistos.has(f.documento)) errores.push(`Documento repetido en la fila ${vistos.get(f.documento)}`);
    vistos.set(f.documento, f.fila);
    const saldoMotor = saldoEsperado(f, hoy);
    if (Math.abs(saldoMotor - f.saldoReportado) > 1_000) errores.push("El saldo reportado no cuadra con el plan reconstruido");
    return { fila: f, errores, saldoMotor };
  });
}

// ---------- reportes (E3) ----------

export const EDADES = ["Al día", "1–30", "31–60", "61–90", "> 90"] as const;
export type Edad = (typeof EDADES)[number];

export const edadDe = (diasMora: number): Edad => (diasMora <= 0 ? "Al día" : diasMora <= 30 ? "1–30" : diasMora <= 60 ? "31–60" : diasMora <= 90 ? "61–90" : "> 90");

/** Cartera por edades de mora: ventas, valor vencido y saldo de capital por tramo. */
export function carteraPorEdades(ventas: Venta[], hoy: string, tasaMora: number) {
  const tramos = EDADES.map((edad) => ({ edad, ventas: 0, valorVencido: 0, saldoCapital: 0 }));
  for (const v of ventas) {
    const r = resumen(cuotas(v), hoy, tasaMora);
    if (r.saldoCapital <= 0 && r.cuotasVencidas === 0) continue;
    const t = tramos[EDADES.indexOf(edadDe(r.diasMora))];
    t.ventas++;
    t.valorVencido += r.valorVencido;
    t.saldoCapital += r.saldoCapital;
  }
  return tramos;
}

const esRecaudo = (p: Venta["pagos"][number]) => p.estado === "vigente" && p.tipo !== "reverso";
export const MEDIOS: MedioPago[] = ["efectivo", "transferencia", "consignacion"];

/** Recaudo de los últimos `n` meses, por medio de pago. */
export function recaudoPorMesYMedio(ventas: Venta[], hoy: string, n = 6) {
  const meses = Array.from({ length: n }, (_, i) => addMonths(hoy, i - n + 1).slice(0, 7));
  const pagos = ventas.flatMap((v) => v.pagos).filter(esRecaudo);
  return meses.map((mes) => {
    const delMes = pagos.filter((p) => p.fecha.startsWith(mes));
    const porMedio = Object.fromEntries(MEDIOS.map((m) => [m, delMes.filter((p) => p.medio === m).reduce((s, p) => s + p.monto, 0)])) as Record<MedioPago, number>;
    return { mes, porMedio, total: delMes.reduce((s, p) => s + p.monto, 0) };
  });
}

/** Tendencia mensual (últimos `n` meses): ventas firmadas (valor) y recaudo. */
export function tendenciaMensual(ventas: Venta[], hoy: string, n = 12) {
  const meses = Array.from({ length: n }, (_, i) => addMonths(hoy, i - n + 1).slice(0, 7));
  const pagos = ventas.flatMap((v) => v.pagos).filter(esRecaudo);
  return meses.map((mes) => ({
    mes,
    ventas: ventas.filter((v) => v.fecha.startsWith(mes)).reduce((s, v) => s + v.precio - v.descuento, 0),
    promesas: ventas.filter((v) => v.fecha.startsWith(mes)).length,
    recaudo: pagos.filter((p) => p.fecha.startsWith(mes)).reduce((s, p) => s + p.monto, 0),
  }));
}

export function ventasPorAsesor(ventas: Venta[]) {
  const m = new Map<string, { asesor: string; ventas: number; valor: number }>();
  for (const v of ventas) {
    const k = v.asesor ?? "Sin asesor";
    const x = m.get(k) ?? { asesor: k, ventas: 0, valor: 0 };
    x.ventas++;
    x.valor += v.precio - v.descuento;
    m.set(k, x);
  }
  return [...m.values()].sort((a, b) => b.valor - a.valor);
}

