/**
 * Datos simulados de la Urbanización Alejandría. Todo vive en memoria: al recargar vuelve a este estado.
 * Varias ventas reproducen los casos de la plantilla de Gemma (R-16, Q-15, R-17/18, Q-3/4) para
 * poder comparar los números con el Excel.
 */
import { CONDICIONES } from "@/config/empresa";
import { abonoExtra, addDays, addMonths, aplicarPago, cuotasIniciales, tablaAmortizacion, type Cuota, type Modelo } from "@/lib/finance";
import type { Cliente, Lote, MedioPago, Pago, Separacion, Venta } from "@/lib/types";
import { MANZANAS, figuras, loteId } from "./plano";

export const HOY = new Date(Date.now() - new Date().getTimezoneOffset() * 60_000).toISOString().slice(0, 10);

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rnd = mulberry32(20261111);

// ---------- lotes ----------

/** Precio de un lote medianero de 84 m² por manzana (valores de la plantilla y la promesa). */
const PRECIO_BASE: Record<string, number> = { G: 62_000_000, O: 62_000_000, P: 55_000_000, Q: 48_000_000, R: 62_000_000 };

export const lotes: Lote[] = figuras.map((f) => {
  const m = MANZANAS.find((x) => x.letra === f.manzana)!;
  const N = m.porFila;
  const esquinero = f.pos === 1 || f.pos === N;
  const frente = esquinero ? 7 : 6;
  const fondo = 14;
  const lote = (n: number) => `lote No. ${n} de la manzana ${f.manzana}`;
  const linderos =
    f.fila === "sur"
      ? { norte: lote(2 * N + 1 - f.pos), sur: m.calles.sur, occidente: f.pos === 1 ? m.calles.occidente : lote(f.numero - 1), oriente: f.pos === N ? m.calles.oriente : lote(f.numero + 1) }
      : { norte: m.calles.norte, sur: lote(f.pos), occidente: f.pos === 1 ? m.calles.occidente : lote(f.numero + 1), oriente: f.pos === N ? m.calles.oriente : lote(f.numero - 1) };
  return {
    id: f.id,
    manzana: f.manzana,
    numero: f.numero,
    area: frente * fondo,
    frente,
    fondo,
    esquinero,
    precio: Math.round((PRECIO_BASE[f.manzana] * (esquinero ? 1.15 : 1)) / 500_000) * 500_000,
    linderos,
    matricula: `384-${135_200 + MANZANAS.indexOf(m) * 100 + f.numero}`,
    nomenclatura: `Mz ${f.manzana} Lt ${f.numero}`,
    bloqueado: ["O-30", "P-13"].includes(f.id),
    etapaId: null,
  };
});

// ---------- clientes ----------

const BASE_CLIENTES: [string, "F" | "M", string, string][] = [
  ["Luz Mery Rendón Cardona", "F", "Tuluá", "Casada"],
  ["Jhon Jairo Valencia Ospina", "M", "Bugalagrande", "Unión libre"],
  ["María Eugenia Rojas Patiño", "F", "Andalucía", "Soltera"],
  ["Carlos Alberto Mejía Giraldo", "M", "Tuluá", "Casado"],
  ["Diana Patricia Hoyos Arias", "F", "Buga", "Casada"],
  ["Hernán Darío Gutiérrez López", "M", "Cali", "Soltero"],
  ["Sandra Milena Quintero Marín", "F", "Tuluá", "Unión libre"],
  ["Óscar Fernando Lozano Ruiz", "M", "Bugalagrande", "Casado"],
  ["Yolanda Castaño Bedoya", "F", "Zarzal", "Viuda"],
  ["Julián Andrés Cardona Muñoz", "M", "Tuluá", "Soltero"],
  ["Paula Andrea Restrepo Díaz", "F", "Cali", "Casada"],
  ["Fabio Nelson Ramírez Torres", "M", "Andalucía", "Casado"],
  ["Gloria Inés Sánchez Velasco", "F", "Tuluá", "Soltera"],
  ["Wilmer Alexis Ocampo Henao", "M", "Buga", "Unión libre"],
  ["Ana Lucía Betancourt Mora", "F", "Bugalagrande", "Casada"],
  ["Diego Armando Salazar Rincón", "M", "Tuluá", "Soltero"],
];

export const clientes: Cliente[] = BASE_CLIENTES.map(([nombre, genero, ciudad, estadoCivil], i) => {
  const cel = `31${Math.floor(rnd() * 8) + 0} ${Math.floor(rnd() * 900 + 100)} ${Math.floor(rnd() * 9000 + 1000)}`;
  return {
    id: `c${i + 1}`,
    nombre,
    genero,
    ciudad,
    estadoCivil,
    documento: (genero === "F" ? 29_000_000 : 94_000_000) + Math.floor(rnd() * 900_000),
    expedida: ciudad,
    direccion: `Calle ${Math.floor(rnd() * 40) + 1} # ${Math.floor(rnd() * 30) + 1}-${Math.floor(rnd() * 80) + 10}, ${ciudad}`,
    telefono: "N/A",
    celular: cel,
    email: nombre.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").split(" ").slice(0, 2).join(".") + "@correo.com",
  };
}).map((c) => ({ ...c, documento: Number(c.documento).toLocaleString("es-CO") }));

// ---------- ventas ----------

interface Semilla {
  lotes: string[];
  cliente: string;
  fecha: string; // firma de promesa
  modelo: Modelo;
  precio?: number;
  iniciales: [number, number][]; // [valor, meses después de la firma]
  tasa?: number;
  plazo?: number;
  cuotaFija?: number;
  desembolso?: string;
  atraso?: number; // cuotas sin pagar al final (mora)
  extra?: [number, number]; // [cuota n, monto] abono extra histórico
  medio?: MedioPago;
}

const hace = (meses: number) => addMonths(HOY, -meses);

const semillas: Semilla[] = [
  // Casos de la plantilla de amortización
  { lotes: ["R-16"], cliente: "c1", fecha: "2024-10-11", modelo: "credito", precio: 62_000_000, iniciales: [[15_000_000, 0]], tasa: 0.017, plazo: 72, desembolso: "2024-10-11" },
  { lotes: ["Q-15"], cliente: "c2", fecha: hace(9), modelo: "credito", iniciales: [[8_000_000, 0]], tasa: 0.015, plazo: 72, atraso: 2 },
  { lotes: ["R-17", "R-18"], cliente: "c4", fecha: "2024-10-09", modelo: "credito", precio: 124_000_000, iniciales: [[48_974_000, 0]], tasa: 0.015, cuotaFija: 2_000_000, desembolso: "2024-10-09", medio: "transferencia" },
  { lotes: ["Q-03", "Q-04"], cliente: "c5", fecha: hace(14), modelo: "credito", precio: 96_000_000, iniciales: [[15_000_000, 0], [8_000_000, 1]], tasa: 0.015, plazo: 72, extra: [8, 5_000_000] },
  // Recibo de cuota inicial: $25.000.000 lote 1 manzana R
  { lotes: ["R-01"], cliente: "c3", fecha: hace(4), modelo: "credito", iniciales: [[25_000_000, 0]], tasa: 0.017, plazo: 72 },
  // Forma de pago de la promesa: Inicial 1, Inicial 1.1 y 12 cuotas mensuales
  { lotes: ["G-03"], cliente: "c6", fecha: hace(6), modelo: "sin_interes", iniciales: [[20_000_000, 0], [10_000_000, 1]], plazo: 12 },
  { lotes: ["G-04"], cliente: "c7", fecha: hace(10), modelo: "sin_interes", iniciales: [[25_000_000, 0], [7_000_000, 1]], plazo: 12, atraso: 1 },
  { lotes: ["P-02"], cliente: "c8", fecha: hace(3), modelo: "sin_interes", iniciales: [[15_000_000, 0], [10_000_000, 1], [5_000_000, 2]], plazo: 24 },
  { lotes: ["O-05"], cliente: "c9", fecha: hace(7), modelo: "contado", iniciales: [[62_000_000, 0]], medio: "transferencia" },
  { lotes: ["O-06"], cliente: "c10", fecha: hace(18), modelo: "credito", iniciales: [[18_000_000, 0]], tasa: 0.017, plazo: 60, atraso: 3 },
  { lotes: ["O-07"], cliente: "c11", fecha: hace(12), modelo: "credito", iniciales: [[20_000_000, 0], [5_000_000, 2]], tasa: 0.017, plazo: 72 },
  { lotes: ["O-20"], cliente: "c12", fecha: hace(5), modelo: "credito", iniciales: [[15_000_000, 0]], tasa: 0.017, plazo: 48 },
  { lotes: ["G-15"], cliente: "c13", fecha: hace(20), modelo: "credito", iniciales: [[16_000_000, 0]], tasa: 0.017, plazo: 72, extra: [10, 3_000_000] },
  { lotes: ["P-10"], cliente: "c14", fecha: hace(8), modelo: "credito", iniciales: [[12_000_000, 0], [6_000_000, 1]], tasa: 0.017, plazo: 72, atraso: 1 },
  { lotes: ["P-20"], cliente: "c15", fecha: hace(2), modelo: "sin_interes", iniciales: [[20_000_000, 0]], plazo: 18 },
  { lotes: ["G-22"], cliente: "c16", fecha: hace(15), modelo: "credito", iniciales: [[15_000_000, 0]], tasa: 0.015, plazo: 72 },
  { lotes: ["Q-08"], cliente: "c1", fecha: hace(1), modelo: "credito", iniciales: [[10_000_000, 0], [5_000_000, 1]], tasa: 0.017, plazo: 72 },
];

let reciboN = 1000;
const recibo = () => `RC-${++reciboN}`;

function crearVenta(s: Semilla, i: number): Venta {
  const precio = s.precio ?? s.lotes.reduce((a, id) => a + lotes.find((l) => l.id === id)!.precio, 0);
  const iniciales = cuotasIniciales(s.iniciales.map(([valor, m]) => ({ valor, fecha: addMonths(s.fecha, m) })));
  const totalInicial = iniciales.reduce((a, c) => a + c.valor, 0);
  const monto = precio - totalInicial;
  const tasa = s.modelo === "credito" ? s.tasa ?? CONDICIONES.tasaMensual : 0;
  const desembolso = s.desembolso ?? iniciales.at(-1)!.fecha;
  let plan: Cuota[] = monto > 0 ? tablaAmortizacion({ monto, tasaMensual: tasa, plazo: s.plazo ?? 0, cuotaFija: s.cuotaFija, fechaDesembolso: desembolso }) : [];
  const cuotaFija = plan[0] ? plan[0].interes + plan[0].capital : 0;

  const pagos: Pago[] = [];
  const medio = s.medio ?? (rnd() > 0.5 ? "efectivo" : "transferencia");
  pagos.push({ id: `p${i}-g`, recibo: recibo(), fecha: s.fecha, monto: CONDICIONES.gastosAdministrativos, tipo: "gastos_admin", medio, aplicadoA: "Gastos administrativos", estado: "vigente" });

  let todo = [...iniciales, ...plan];
  const vencidas = todo.filter((c) => c.fecha <= HOY);
  const aPagar = vencidas.slice(0, Math.max(0, vencidas.length - (s.atraso ?? 0)));
  aPagar.forEach((c, k) => {
    if (s.extra && c.tipo === "cuota" && c.n === s.extra[0]) {
      const [, monto] = s.extra;
      const planNuevo = abonoExtra(todo.filter((x) => x.tipo === "cuota"), monto, tasa, cuotaFija);
      todo = [...todo.filter((x) => x.tipo === "inicial"), ...planNuevo];
      pagos.push({ id: `p${i}-x`, recibo: recibo(), fecha: addDays(c.fecha, -2), monto, tipo: "abono_extra", medio, aplicadoA: `Abono extra en cuota ${c.n}`, capital: monto, estado: "vigente" });
    }
    const actual = todo.find((x) => x.etiqueta === c.etiqueta && x.tipo === c.tipo);
    if (!actual) return;
    const falta = actual.valor - actual.pagado;
    if (falta <= 0) return;
    const fecha = c.tipo === "inicial" ? c.fecha : addDays(c.fecha, -Math.floor(rnd() * 5));
    const r = aplicarPago(todo, falta, fecha, 0);
    todo = r.cuotas;
    pagos.push({ id: `p${i}-${k}`, recibo: recibo(), fecha, monto: falta, tipo: c.tipo === "inicial" ? "inicial" : "cuota", medio, aplicadoA: r.detalle.join(", "), intereses: r.intereses, capital: r.capital, estado: "vigente" });
  });

  return {
    id: `v${i + 1}`,
    codigo: `PCV-${String(i + 1).padStart(4, "0")}`,
    clienteId: s.cliente,
    loteIds: s.lotes,
    fecha: s.fecha,
    promesaFirmadaEl: s.fecha,
    precio,
    descuento: 0,
    modelo: s.modelo,
    iniciales: todo.filter((c) => c.tipo === "inicial"),
    plan: todo.filter((c) => c.tipo === "cuota"),
    montoCredito: monto,
    tasaMensual: tasa,
    plazo: s.plazo ?? plan.length,
    cuotaFija,
    fechaDesembolso: desembolso,
    gastosAdmin: CONDICIONES.gastosAdministrativos,
    pagos: pagos.sort((a, b) => a.fecha.localeCompare(b.fecha)),
    planes: [],
    eventos: [
      { fecha: s.fecha, tipo: "venta", descripcion: "Promesa de compraventa firmada" },
      ...(s.extra ? [{ fecha: addDays(plan.find((c) => c.n === s.extra![0])?.fecha ?? s.fecha, -2), tipo: "abono_extra" as const, descripcion: `Abono extra a capital de $${s.extra[1].toLocaleString("es-CO")} en la cuota ${s.extra[0]} (reduce plazo)` }] : []),
    ],
  };
}

export const ventas: Venta[] = semillas.map(crearVenta);

export const separaciones: Separacion[] = [
  { loteId: "G-08", clienteId: "c3", fecha: addDays(HOY, -6), valor: 2_000_000, vence: addDays(HOY, 9) },
  { loteId: "O-21", clienteId: "c12", fecha: addDays(HOY, -13), valor: 3_000_000, vence: addDays(HOY, 2) },
  { loteId: "P-05", clienteId: "c8", fecha: addDays(HOY, -2), valor: 2_000_000, vence: addDays(HOY, 13) },
  { loteId: loteId("Q", 12), clienteId: "c16", fecha: addDays(HOY, -4), valor: 2_500_000, vence: addDays(HOY, 11) },
];
