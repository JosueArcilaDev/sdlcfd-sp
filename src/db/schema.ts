import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  check,
  customType,
  date,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
  type PgDatabase,
  type PgQueryResultHKT,
} from "drizzle-orm/pg-core";

/** numeric de Postgres leído como number (áreas, medidas y tasas). */
const numerico = (precision: number, scale: number) =>
  customType<{ data: number; driverData: string }>({
    dataType: () => `numeric(${precision}, ${scale})`,
    fromDriver: (v) => Number(v),
    toDriver: (v) => String(v),
  });
const medida = numerico(12, 3);
const tasa = numerico(9, 6);

/** Dinero en pesos enteros (COP). */
const dinero = (nombre: string) => bigint(nombre, { mode: "number" });
const fecha = (nombre: string) => date(nombre, { mode: "string" });
const id = () => uuid("id").primaryKey().defaultRandom();
const creadoAt = () => timestamp("creado_at", { withTimezone: true }).notNull().defaultNow();

export type CondicionesProyecto = {
  tasaMensual: number;
  plazoMeses: number;
  gastosAdministrativos: number;
  arrasPct: number;
  clausulaPenalPct: number;
  tasaMoraMensual: number;
  diasSeparacion: number;
};
export type UrbanismoProyecto = { anden: number; zonaVerde: number; calzada: number };
export type LinderosLote = { norte: string; sur: string; oriente: string; occidente: string };

export const empresa = pgTable("empresa", {
  id: id(),
  razonSocial: text().notNull(),
  nit: text().notNull(),
  representanteLegal: text().notNull(),
  cedulaRepresentante: text().notNull(),
  cedulaRepresentanteExpedida: text().notNull(),
  direccion: text().notNull(),
  ciudadFirma: text().notNull(),
  cuentaRecaudo: text().notNull(),
  notaria: text().notNull(),
  creadoAt: creadoAt(),
});

export const proyecto = pgTable("proyecto", {
  id: id(),
  nombre: text().notNull(),
  nombreDocs: text().notNull(),
  ubicacion: text().notNull(),
  municipio: text().notNull(),
  licencia: text().notNull(),
  /** Cadena de tradición del inmueble (cláusula SEGUNDA de la promesa); vacío hasta que se complete en Configuración. */
  tradicion: text(),
  matriculaGlobal: text().notNull(),
  cedulaCatastralGlobal: text().notNull(),
  condiciones: jsonb().$type<CondicionesProyecto>().notNull(),
  urbanismo: jsonb().$type<UrbanismoProyecto>().notNull(),
  planoSvg: text(),
  activo: boolean().notNull().default(true),
  creadoAt: creadoAt(),
});

export const etapa = pgTable(
  "etapa",
  {
    id: id(),
    proyectoId: uuid().notNull().references(() => proyecto.id),
    nombre: text().notNull(),
    orden: integer().notNull(),
    creadoAt: creadoAt(),
  },
  (t) => [unique("etapa_proyecto_nombre_uq").on(t.proyectoId, t.nombre)],
);

export const lote = pgTable(
  "lote",
  {
    id: id(),
    proyectoId: uuid().notNull().references(() => proyecto.id),
    /** Nulo = sin etapa. */
    etapaId: uuid().references(() => etapa.id),
    codigo: text().notNull(),
    manzana: text().notNull(),
    numero: integer().notNull(),
    area: medida().notNull(),
    frente: medida().notNull(),
    fondo: medida().notNull(),
    esquinero: boolean().notNull().default(false),
    precio: dinero("precio").notNull(),
    linderos: jsonb().$type<LinderosLote>().notNull(),
    matricula: text().notNull(),
    nomenclatura: text().notNull(),
    bloqueado: boolean().notNull().default(false),
    creadoAt: creadoAt(),
  },
  (t) => [unique("lote_proyecto_codigo_uq").on(t.proyectoId, t.codigo)],
);

export const cliente = pgTable(
  "cliente",
  {
    id: id(),
    nombre: text().notNull(),
    genero: text().$type<"F" | "M">().notNull(),
    documento: text().notNull(),
    expedida: text().notNull(),
    estadoCivil: text().notNull(),
    direccion: text().notNull(),
    telefono: text().notNull().default(""),
    celular: text().notNull().default(""),
    email: text().notNull().default(""),
    ciudad: text().notNull(),
    autorizacionDatosAt: timestamp({ withTimezone: true }),
    aceptaWhatsapp: boolean().notNull().default(false),
    aceptaSms: boolean().notNull().default(false),
    aceptaCorreo: boolean().notNull().default(false),
    creadoPor: text(),
    creadoAt: creadoAt(),
  },
  (t) => [unique("cliente_documento_uq").on(t.documento), check("cliente_genero_ck", sql`${t.genero} in ('F','M')`)],
);

export const separacion = pgTable(
  "separacion",
  {
    id: id(),
    loteId: uuid().notNull().references(() => lote.id),
    clienteId: uuid().notNull().references(() => cliente.id),
    asesorId: text().notNull(),
    fecha: fecha("fecha").notNull(),
    valor: dinero("valor").notNull(),
    vence: fecha("vence").notNull(),
    estado: text().$type<"activa" | "liberada" | "convertida">().notNull().default("activa"),
    creadoAt: creadoAt(),
  },
  (t) => [
    uniqueIndex("separacion_lote_activa_uq").on(t.loteId).where(sql`${t.estado} = 'activa'`),
    check("separacion_estado_ck", sql`${t.estado} in ('activa','liberada','convertida')`),
  ],
);

export const venta = pgTable(
  "venta",
  {
    id: id(),
    proyectoId: uuid().notNull().references(() => proyecto.id),
    codigo: text().notNull(),
    clienteId: uuid().notNull().references(() => cliente.id),
    asesorId: text().notNull(),
    fecha: fecha("fecha").notNull(),
    precio: dinero("precio").notNull(),
    descuento: dinero("descuento").notNull().default(0),
    modelo: text().$type<"contado" | "sin_interes" | "credito">().notNull(),
    gastosAdmin: dinero("gastos_admin").notNull().default(0),
    estado: text().$type<"activa" | "pagada" | "anulada">().notNull().default("activa"),
    /** Fecha en que el cliente firmó la promesa; null = sin firmar. */
    promesaFirmadaEl: fecha("promesa_firmada_el"),
    claveIdempotencia: uuid(),
    creadoAt: creadoAt(),
  },
  (t) => [
    unique("venta_codigo_uq").on(t.codigo),
    unique("venta_clave_idempotencia_uq").on(t.claveIdempotencia),
    check("venta_estado_ck", sql`${t.estado} in ('activa','pagada','anulada')`),
    check("venta_modelo_ck", sql`${t.modelo} in ('contado','sin_interes','credito')`),
  ],
);

export const ventaLote = pgTable(
  "venta_lote",
  {
    id: id(),
    ventaId: uuid().notNull().references(() => venta.id),
    loteId: uuid().notNull().references(() => lote.id),
    activa: boolean().notNull().default(true),
    creadoAt: creadoAt(),
  },
  (t) => [uniqueIndex("venta_lote_lote_activa_uq").on(t.loteId).where(sql`${t.activa}`)],
);

export const planVersion = pgTable(
  "plan_version",
  {
    id: id(),
    ventaId: uuid().notNull().references(() => venta.id),
    version: integer().notNull(),
    motivo: text().$type<"venta" | "abono_extra" | "refinanciacion" | "reverso">().notNull(),
    otrosiNumero: text(),
    tasaMensual: tasa().notNull(),
    plazo: integer().notNull(),
    cuotaFija: dinero("cuota_fija").notNull(),
    fechaDesembolso: fecha("fecha_desembolso").notNull(),
    montoBase: dinero("monto_base").notNull(),
    descripcion: text().notNull().default(""),
    vigente: boolean().notNull().default(true),
    creadoPor: text().notNull(),
    creadoAt: creadoAt(),
  },
  (t) => [
    unique("plan_version_venta_version_uq").on(t.ventaId, t.version),
    uniqueIndex("plan_version_vigente_uq").on(t.ventaId).where(sql`${t.vigente}`),
    check("plan_version_motivo_ck", sql`${t.motivo} in ('venta','abono_extra','refinanciacion','reverso')`),
  ],
);

export const cuota = pgTable(
  "cuota",
  {
    id: id(),
    planVersionId: uuid().notNull().references(() => planVersion.id),
    orden: integer().notNull(),
    etiqueta: text().notNull(),
    tipo: text().notNull(),
    n: integer().notNull(),
    fecha: fecha("fecha").notNull(),
    interes: dinero("interes").notNull(),
    capital: dinero("capital").notNull(),
    abonoExtra: dinero("abono_extra").notNull().default(0),
    valor: dinero("valor").notNull(),
    saldo: dinero("saldo").notNull(),
    creadoAt: creadoAt(),
  },
  (t) => [unique("cuota_plan_etiqueta_uq").on(t.planVersionId, t.etiqueta)],
);

export const pago = pgTable(
  "pago",
  {
    id: id(),
    ventaId: uuid().notNull().references(() => venta.id),
    recibo: text().notNull(),
    fecha: fecha("fecha").notNull(),
    monto: dinero("monto").notNull(),
    medio: text().$type<"efectivo" | "transferencia" | "consignacion" | "mixto">().notNull(),
    tipo: text().$type<"inicial" | "cuota" | "abono_extra" | "gastos_admin" | "reverso">().notNull(),
    origen: text().$type<"manual" | "conciliacion" | "importacion">().notNull().default("manual"),
    estado: text().$type<"vigente" | "reversado">().notNull().default("vigente"),
    reversaDe: uuid(),
    planVersionId: uuid().references(() => planVersion.id),
    claveIdempotencia: uuid().notNull(),
    aplicadoA: text().notNull().default(""),
    creadoPor: text().notNull(),
    creadoAt: creadoAt(),
  },
  (t) => [
    unique("pago_clave_idempotencia_uq").on(t.claveIdempotencia),
    check("pago_tipo_ck", sql`${t.tipo} in ('inicial','cuota','abono_extra','gastos_admin','reverso')`),
    check("pago_origen_ck", sql`${t.origen} in ('manual','conciliacion','importacion')`),
    check("pago_estado_ck", sql`${t.estado} in ('vigente','reversado')`),
    check("pago_medio_ck", sql`${t.medio} in ('efectivo','transferencia','consignacion','mixto')`),
  ],
);

/** Cómo se pagó cada pago: una fila por medio (dos en un pago mixto). La suma es pago.monto. */
export const pagoMedio = pgTable(
  "pago_medio",
  {
    id: id(),
    pagoId: uuid().notNull().references(() => pago.id),
    medio: text().$type<"efectivo" | "transferencia" | "consignacion">().notNull(),
    monto: dinero("monto").notNull(),
    referencia: text(),
    creadoAt: creadoAt(),
  },
  (t) => [
    index("pago_medio_pago_idx").on(t.pagoId),
    check("pago_medio_medio_ck", sql`${t.medio} in ('efectivo','transferencia','consignacion')`),
    check("pago_medio_monto_ck", sql`${t.monto} > 0`),
  ],
);

export const aplicacion = pgTable(
  "aplicacion",
  {
    id: id(),
    pagoId: uuid().notNull().references(() => pago.id),
    ventaId: uuid().notNull().references(() => venta.id),
    cuotaEtiqueta: text(),
    concepto: text().$type<"mora" | "interes" | "capital" | "abono_extra" | "gastos_admin">().notNull(),
    valor: dinero("valor").notNull(),
    creadoAt: creadoAt(),
  },
  (t) => [check("aplicacion_concepto_ck", sql`${t.concepto} in ('mora','interes','capital','abono_extra','gastos_admin')`)],
);

export const consecutivo = pgTable(
  "consecutivo",
  {
    tipo: text().$type<"recibo" | "promesa" | "otrosi">().primaryKey(),
    prefijo: text().notNull(),
    siguiente: integer().notNull().default(1),
    ancho: integer().notNull().default(4),
    creadoAt: creadoAt(),
  },
  (t) => [check("consecutivo_tipo_ck", sql`${t.tipo} in ('recibo','promesa','otrosi')`)],
);

export const documento = pgTable(
  "documento",
  {
    id: id(),
    tipo: text().$type<"recibo" | "promesa" | "tabla" | "otrosi" | "soporte_pago" | "promesa_firmada">().notNull(),
    numero: text().notNull(),
    ventaId: uuid().notNull().references(() => venta.id),
    pagoId: uuid().references(() => pago.id),
    r2Key: text(),
    sha256: text(),
    generadoAt: timestamp({ withTimezone: true }),
    anulado: boolean().notNull().default(false),
    /** generado = PDF que arma la app; subido = archivo que sube el usuario (voucher, promesa firmada). */
    origen: text().$type<"generado" | "subido">().notNull().default("generado"),
    nombreArchivo: text(),
    mime: text(),
    tamano: integer(),
    subidoPor: text(),
    creadoAt: creadoAt(),
  },
  (t) => [
    check("documento_tipo_ck", sql`${t.tipo} in ('recibo','promesa','tabla','otrosi','soporte_pago','promesa_firmada')`),
    check("documento_origen_ck", sql`${t.origen} in ('generado','subido')`),
  ],
);

export const bitacora = pgTable("bitacora", {
  id: id(),
  usuarioId: text().notNull(),
  accion: text().notNull(),
  entidad: text().notNull(),
  entidadId: text().notNull(),
  antes: jsonb(),
  despues: jsonb(),
  at: timestamp({ withTimezone: true }).notNull().defaultNow(),
  creadoAt: creadoAt(),
});

/** Base de datos tipada con el esquema; la comparten producción (Neon) y pruebas (PGlite). */
export type Db = PgDatabase<PgQueryResultHKT, typeof import("./schema")>;

/** Tablas de Better Auth (usuario/sesión/cuenta/verificación). */
export * from "./auth-schema";
