import type { Rol } from "../modules/comun";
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
  /** Etapa de venta; null = sin etapa. */
  etapaId: string | null;
  /** Calculado en el servidor (cargarDatos) para todos los lotes, sin importar la visibilidad de ventas. */
  estado?: EstadoLote;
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

export type TipoPago = "inicial" | "cuota" | "abono_extra" | "gastos_admin" | "reverso";
export type MedioPago = "efectivo" | "transferencia" | "consignacion";

export interface Pago {
  id: string;
  recibo: string;
  fecha: string;
  monto: number;
  tipo: TipoPago;
  /** El único medio, o "mixto" si se pagó con dos (ver `medios`). */
  medio: MedioPago | "mixto";
  /** Desglose por medio; un pago de un solo medio tiene una parte. */
  medios?: { medio: MedioPago; monto: number; referencia?: string }[];
  /** Voucher subido de un pago por transferencia o consignación. */
  voucherId?: string;
  /** Etiquetas de las cuotas a las que se aplicó el pago. */
  cuotas?: string[];
  aplicadoA: string; // "Inicial 1", "Cuota 3, Cuota 4"...
  mora?: number;
  intereses?: number;
  capital?: number;
  estado: "vigente" | "reversado";
  reversaDe?: string;
  documentoId?: string;
}

export interface EventoVenta {
  fecha: string;
  tipo: "venta" | "abono_extra" | "refinanciacion" | "reverso" | "promesa_firmada";
  descripcion: string;
  planAnterior?: Cuota[];
}

/** Una versión del plan de pagos (la de la venta, y una nueva por cada abono extra, refinanciación o reverso). */
export interface PlanVenta {
  version: number;
  motivo: "venta" | "abono_extra" | "refinanciacion" | "reverso";
  /** Día (Bogotá) en que se creó la versión. */
  fecha: string;
  otrosi: string | null;
  descripcion: string;
  tasaMensual: number;
  plazo: number;
  cuotaFija: number;
  fechaDesembolso: string;
  montoBase: number;
  /** Suma de los intereses de las cuotas de esta versión. */
  interesPactado: number;
  vigente: boolean;
}

export interface Venta {
  id: string;
  codigo: string;
  clienteId: string;
  loteIds: string[]; // una promesa puede incluir varios lotes (ej. "LOTES MANZANA R #17 Y #18")
  fecha: string; // registro de la venta
  /** Fecha en que el cliente firmó la promesa; null = sin firmar. */
  promesaFirmadaEl: string | null;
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
  /** Versiones del plan, de la primera a la vigente. */
  planes: PlanVenta[];
  documentoId?: string; // documento de la promesa (PDF guardado)
  /** Promesa firmada escaneada (archivo subido) vigente. */
  promesaFirmadaId?: string;
  /** Nombre del asesor que firmó la venta (si se conoce). */
  asesor?: string;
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

export interface Empresa {
  razonSocial: string;
  nit: string;
  representanteLegal: string;
  cedulaRepresentante: string;
  cedulaRepresentanteExpedida: string;
  direccion: string;
  ciudadFirma: string;
  cuentaRecaudo: string;
  notaria: string;
}

export interface Proyecto {
  id: string;
  nombre: string;
  nombreDocs: string;
  ubicacion: string;
  municipio: string;
  licencia: string;
  /** Cadena de tradición del inmueble para la cláusula SEGUNDA; vacío = pendiente. */
  tradicion: string;
  matriculaGlobal: string;
  cedulaCatastralGlobal: string;
}

export interface Condiciones {
  tasaMensual: number;
  plazoMeses: number;
  gastosAdministrativos: number;
  arrasPct: number;
  clausulaPenalPct: number;
  tasaMoraMensual: number;
  diasSeparacion: number;
}

export interface Urbanismo {
  anden: number;
  zonaVerde: number;
  calzada: number;
}

export type Etapa = { id: string; nombre: string; orden: number; lotes: number };

export type Usuario = { id: string; nombre: string; rol: Rol };

/** Foto de lectura del proyecto para la UI, ya filtrada según el rol del usuario. */
export type Datos = {
  hoy: string;
  usuario: Usuario;
  empresa: Empresa;
  proyecto: Proyecto;
  proyectos: { id: string; nombre: string }[];
  condiciones: Condiciones;
  urbanismo: Urbanismo;
  planoSvg: string;
  etapas: Etapa[];
  /** Etapa elegida en el menú (ver lib/etapas): "" = todas, "sin" = sin etapa, o el id. */
  etapaSeleccionada: string;
  lotes: Lote[];
  clientes: Cliente[];
  ventas: Venta[];
  separaciones: Separacion[];
};
