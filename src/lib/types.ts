import type { Cuota, Modelo } from "./finance";

export type EstadoLote = "disponible" | "separado" | "vendido" | "bloqueado";

export interface Lindero {
  norte: string;
  sur: string;
  oriente: string;
  occidente: string;
}

export interface Lote {
  id: string; // = id de la figura en el plano SVG, p. ej. "G-07"
  manzana: string;
  numero: number;
  area: number; // m²
  frente: number; // norte / sur (m)
  fondo: number; // oriente / occidente (m)
  esquinero: boolean;
  precio: number;
  linderos: Lindero;
  matricula: string;
  nomenclatura: string;
  bloqueado?: boolean;
}

export interface Cliente {
  id: string;
  nombre: string;
  genero: "F" | "M";
  documento: string;
  expedida: string;
  estadoCivil: string;
  direccion: string;
  telefono: string;
  celular: string;
  email: string;
  ciudad: string;
}

export interface Separacion {
  loteId: string;
  clienteId: string;
  fecha: string;
  valor: number;
  vence: string;
}

export type TipoPago = "inicial" | "cuota" | "abono_extra" | "gastos_admin";
export type MedioPago = "efectivo" | "transferencia" | "consignacion";

export interface Pago {
  id: string;
  recibo: string;
  fecha: string;
  monto: number;
  tipo: TipoPago;
  medio: MedioPago;
  aplicadoA: string; // "Inicial 1", "Cuota 3, Cuota 4"...
  mora?: number;
  intereses?: number;
  capital?: number;
}

export interface EventoVenta {
  fecha: string;
  tipo: "venta" | "abono_extra" | "refinanciacion";
  descripcion: string;
  planAnterior?: Cuota[];
}

export interface Venta {
  id: string;
  codigo: string;
  clienteId: string;
  loteIds: string[]; // una promesa puede incluir varios lotes (ej. "LOTES MANZANA R #17 Y #18")
  fecha: string; // firma de la promesa
  precio: number;
  descuento: number;
  modelo: Modelo;
  iniciales: Cuota[]; // Inicial 1, 1.1, 1.2...
  plan: Cuota[]; // tabla de amortización / cuotas mensuales
  montoCredito: number;
  tasaMensual: number;
  plazo: number;
  cuotaFija: number;
  fechaDesembolso: string;
  gastosAdmin: number;
  pagos: Pago[];
  eventos: EventoVenta[];
}

export interface NuevaVentaInput {
  clienteId: string;
  loteIds: string[]; // códigos de lote del proyecto, p. ej. "R-16"
  precio: number;
  descuento: number;
  modelo: Modelo;
  iniciales: { valor: number; fecha: string }[];
  tasaMensual: number;
  plazo: number;
  cuotaFija?: number;
  fechaDesembolso: string;
  gastosAdmin: number;
  medio: MedioPago;
}
