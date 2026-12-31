/** Snapshot de lectura para la UI: arma `Datos` (forma del store del prototipo) desde la BD, filtrado por rol. */
import { and, asc, count, desc, eq, gte, inArray, isNotNull, lt, or } from "drizzle-orm";
import { aplicacion, bitacora, cliente, documento, empresa, etapa, lote, pago, pagoMedio, proyecto, separacion, user, venta, ventaLote } from "../db/schema";
import type { Db } from "../db/schema";
import type { Cuota } from "../lib/finance";
import { armarCuotas } from "../lib/finance/aplicaciones";
import { hoyBogota } from "../lib/fecha";
import { SIN_ETAPA, TODAS } from "../lib/etapas";
import type { Cliente, Datos, Etapa, EstadoLote, EventoVenta, Lote, Pago, Separacion, Venta } from "../lib/types";
import { ErrorNegocio, NoEncontrado, type Actor } from "./comun";
import { planesDeVentas } from "./plan";
import { exigir, puede } from "./permisos";

type VentaRow = typeof venta.$inferSelect;

const enLotes = <T>(ids: string[], fn: (ids: string[]) => Promise<T[]>) => (ids.length ? fn(ids) : Promise.resolve([] as T[]));

/** Construye las `Venta` de la UI para un conjunto de ventas con consultas por lote (sin N+1 por venta). */
async function construirVentas(db: Db, filas: VentaRow[]): Promise<Venta[]> {
  const ids = filas.map((v) => v.id);
  const asesorIds = [...new Set(filas.map((v) => v.asesorId))];
  const [planes, lotesVenta, pagos, aps, docs, asesores, medios, subidos] = await Promise.all([
    planesDeVentas(db, ids),
    enLotes(ids, (x) =>
      db.select({ ventaId: ventaLote.ventaId, codigo: lote.codigo }).from(ventaLote).innerJoin(lote, eq(lote.id, ventaLote.loteId))
        .where(and(inArray(ventaLote.ventaId, x), eq(ventaLote.activa, true))).orderBy(asc(lote.codigo)),
    ),
    enLotes(ids, (x) => db.select().from(pago).where(inArray(pago.ventaId, x)).orderBy(asc(pago.fecha), asc(pago.creadoAt))),
    enLotes(ids, (x) => db.select().from(aplicacion).where(inArray(aplicacion.ventaId, x))),
    enLotes(ids, (x) => db.select({ id: documento.id, pagoId: documento.pagoId, ventaId: documento.ventaId, tipo: documento.tipo }).from(documento).where(and(inArray(documento.ventaId, x), inArray(documento.tipo, ["recibo", "promesa"]), eq(documento.origen, "generado")))),
    enLotes(asesorIds, (x) => db.select({ id: user.id, nombre: user.name }).from(user).where(inArray(user.id, x))),
    enLotes(ids, (x) =>
      db.select({ pagoId: pagoMedio.pagoId, medio: pagoMedio.medio, monto: pagoMedio.monto, referencia: pagoMedio.referencia })
        .from(pagoMedio).innerJoin(pago, eq(pago.id, pagoMedio.pagoId)).where(inArray(pago.ventaId, x)),
    ),
    // Archivos subidos ya confirmados y vigentes (el más reciente gana).
    enLotes(ids, (x) =>
      db.select({ id: documento.id, pagoId: documento.pagoId, ventaId: documento.ventaId, tipo: documento.tipo }).from(documento)
        .where(and(inArray(documento.ventaId, x), eq(documento.origen, "subido"), isNotNull(documento.generadoAt), eq(documento.anulado, false)))
        .orderBy(asc(documento.generadoAt)),
    ),
  ]);
  const ORDEN_MEDIO = { efectivo: 0, transferencia: 1, consignacion: 2 } as const;
  const mediosPorPago = new Map<string, Pago["medios"] & object>();
  for (const m of [...medios].sort((a, b) => ORDEN_MEDIO[a.medio] - ORDEN_MEDIO[b.medio])) {
    mediosPorPago.set(m.pagoId, [...(mediosPorPago.get(m.pagoId) ?? []), { medio: m.medio, monto: m.monto, ...(m.referencia ? { referencia: m.referencia } : {}) }]);
  }
  const voucherPorPago = new Map(subidos.filter((d) => d.tipo === "soporte_pago" && d.pagoId).map((d) => [d.pagoId!, d.id]));
  const firmadaPorVenta = new Map(subidos.filter((d) => d.tipo === "promesa_firmada").map((d) => [d.ventaId, d.id]));
  const nombreAsesor = new Map(asesores.map((a) => [a.id, a.nombre]));

  const codigosPorVenta = new Map<string, string[]>();
  for (const l of lotesVenta) codigosPorVenta.set(l.ventaId, [...(codigosPorVenta.get(l.ventaId) ?? []), l.codigo]);
  const docPorPago = new Map(docs.filter((d) => d.pagoId).map((d) => [d.pagoId!, d.id]));
  const promesaPorVenta = new Map(docs.filter((d) => d.tipo === "promesa").map((d) => [d.ventaId, d.id]));
  const apsPorPago = new Map<string, typeof aps>();
  const apsPorVenta = new Map<string, typeof aps>();
  for (const a of aps) {
    apsPorPago.set(a.pagoId, [...(apsPorPago.get(a.pagoId) ?? []), a]);
    apsPorVenta.set(a.ventaId, [...(apsPorVenta.get(a.ventaId) ?? []), a]);
  }
  const pagosPorVenta = new Map<string, typeof pagos>();
  for (const p of pagos) pagosPorVenta.set(p.ventaId, [...(pagosPorVenta.get(p.ventaId) ?? []), p]);

  return filas.map((v): Venta => {
    const versiones = planes.get(v.id) ?? [];
    const vigente = versiones.find((x) => x.version.vigente);
    if (!vigente) throw new NoEncontrado("La venta no tiene plan vigente");
    const apsVenta = apsPorVenta.get(v.id) ?? [];
    const cuotas = armarCuotas(vigente.filas, apsVenta);

    const eventos: EventoVenta[] = versiones.map(({ version }, k) => {
      const evento: EventoVenta = {
        fecha: hoyBogota(version.creadoAt),
        tipo: version.motivo,
        descripcion: version.descripcion,
      };
      if (k > 0) {
        // Plan N-1 con lo pagado hasta justo antes de crearse la versión N (aplicaciones anteriores a su creado_at).
        const previas = apsVenta.filter((a) => a.creadoAt < version.creadoAt);
        evento.planAnterior = armarCuotas(versiones[k - 1].filas, previas).filter((c: Cuota) => c.tipo === "cuota");
      }
      return evento;
    });
    if (v.promesaFirmadaEl) {
      eventos.push({ fecha: v.promesaFirmadaEl, tipo: "promesa_firmada", descripcion: "Promesa firmada" });
      eventos.sort((x, y) => x.fecha.localeCompare(y.fecha));
    }

    const pagosUi: Pago[] = (pagosPorVenta.get(v.id) ?? []).map((p) => {
      const suma = (...conceptos: string[]) =>
        (apsPorPago.get(p.id) ?? []).filter((a) => conceptos.includes(a.concepto)).reduce((s, a) => s + a.valor, 0);
      return {
        id: p.id,
        recibo: p.recibo,
        fecha: p.fecha,
        monto: p.monto,
        tipo: p.tipo,
        medio: p.medio,
        medios: mediosPorPago.get(p.id) ?? [{ medio: p.medio === "mixto" ? "efectivo" : p.medio, monto: p.monto }],
        cuotas: [...new Set((apsPorPago.get(p.id) ?? []).filter((a) => a.cuotaEtiqueta && a.valor > 0).map((a) => a.cuotaEtiqueta!))],
        aplicadoA: p.aplicadoA,
        mora: suma("mora"),
        intereses: suma("interes"),
        capital: suma("capital", "abono_extra"),
        estado: p.estado,
        ...(p.reversaDe ? { reversaDe: p.reversaDe } : {}),
        ...(docPorPago.has(p.id) ? { documentoId: docPorPago.get(p.id) } : {}),
        ...(voucherPorPago.has(p.id) ? { voucherId: voucherPorPago.get(p.id) } : {}),
      };
    });

    return {
      id: v.id,
      codigo: v.codigo,
      clienteId: v.clienteId,
      loteIds: codigosPorVenta.get(v.id) ?? [],
      fecha: v.fecha,
      promesaFirmadaEl: v.promesaFirmadaEl,
      precio: v.precio,
      descuento: v.descuento,
      modelo: v.modelo,
      iniciales: cuotas.filter((c) => c.tipo === "inicial"),
      plan: cuotas.filter((c) => c.tipo === "cuota"),
      montoCredito: versiones[0].version.montoBase,
      tasaMensual: vigente.version.tasaMensual,
      plazo: vigente.version.plazo,
      cuotaFija: vigente.version.cuotaFija,
      fechaDesembolso: vigente.version.fechaDesembolso,
      gastosAdmin: v.gastosAdmin,
      pagos: pagosUi,
      eventos,
      planes: versiones.map(({ version: pv, filas: fs }) => ({
        version: pv.version, motivo: pv.motivo, fecha: hoyBogota(pv.creadoAt), otrosi: pv.otrosiNumero, descripcion: pv.descripcion,
        tasaMensual: pv.tasaMensual, plazo: pv.plazo, cuotaFija: pv.cuotaFija, fechaDesembolso: pv.fechaDesembolso, montoBase: pv.montoBase,
        interesPactado: fs.reduce((s, c) => s + c.interes, 0), vigente: pv.vigente,
      })),
      ...(promesaPorVenta.has(v.id) ? { documentoId: promesaPorVenta.get(v.id) } : {}),
      ...(firmadaPorVenta.has(v.id) ? { promesaFirmadaId: firmadaPorVenta.get(v.id) } : {}),
      ...(nombreAsesor.has(v.asesorId) ? { asesor: nombreAsesor.get(v.asesorId) } : {}),
    };
  });
}

/** Una venta; `NoEncontrado` si no existe o si el asesor no es su dueño. */
export async function cargarVenta(db: Db, actor: Actor, ventaId: string): Promise<Venta> {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(ventaId)) throw new NoEncontrado("Venta no encontrada");
  const [v] = await db.select().from(venta).where(eq(venta.id, ventaId));
  if (!v || (!puede(actor.rol, "ventas.ver_todas") && v.asesorId !== actor.usuarioId)) throw new NoEncontrado("Venta no encontrada");
  return (await construirVentas(db, [v]))[0];
}

/**
 * Datos de un proyecto para la UI. Gerencia, cartera y contabilidad ven todo; el asesor solo sus ventas,
 * los clientes de ellas, de sus separaciones o creados por él. Los lotes llevan `estado` calculado en el
 * servidor sobre todas las ventas y separaciones, de modo que el mapa es correcto para el asesor.
 */
export async function cargarDatos(db: Db, actor: Actor, proyectoId: string, hoy: string, etapaPedida: string = TODAS): Promise<Datos> {
  const [p] = await db.select().from(proyecto).where(eq(proyecto.id, proyectoId));
  if (!p) throw new NoEncontrado("Proyecto no encontrado");
  const todo = puede(actor.rol, "ventas.ver_todas");

  const [emp, proyectos, lotes, ventasTodas, vendidos, seps, etapasFilas] = await Promise.all([
    db.select().from(empresa).limit(1),
    db.select({ id: proyecto.id, nombre: proyecto.nombre }).from(proyecto).where(eq(proyecto.activo, true)).orderBy(asc(proyecto.nombre)),
    db.select().from(lote).where(eq(lote.proyectoId, proyectoId)).orderBy(asc(lote.manzana), asc(lote.numero)),
    db.select().from(venta).where(eq(venta.proyectoId, proyectoId)).orderBy(asc(venta.creadoAt)),
    db.select({ loteId: ventaLote.loteId }).from(ventaLote).innerJoin(venta, eq(venta.id, ventaLote.ventaId))
      .where(and(eq(venta.proyectoId, proyectoId), eq(ventaLote.activa, true))),
    db.select({ s: separacion, codigo: lote.codigo }).from(separacion).innerJoin(lote, eq(lote.id, separacion.loteId))
      .where(and(eq(lote.proyectoId, proyectoId), eq(separacion.estado, "activa"))).orderBy(asc(separacion.creadoAt)),
    db.select({ id: etapa.id, nombre: etapa.nombre, orden: etapa.orden }).from(etapa).where(eq(etapa.proyectoId, proyectoId)).orderBy(asc(etapa.orden)),
  ]);
  const e = emp[0];
  if (!e) throw new ErrorNegocio("Empresa no configurada");

  const vendidosIds = new Set(vendidos.map((v) => v.loteId));
  const separadosIds = new Set(seps.map((s) => s.s.loteId));
  const lotesUi: Lote[] = lotes.map((l) => {
    const estado: EstadoLote = vendidosIds.has(l.id) ? "vendido" : separadosIds.has(l.id) ? "separado" : l.bloqueado ? "bloqueado" : "disponible";
    return {
      id: l.codigo, manzana: l.manzana, numero: l.numero, area: l.area, frente: l.frente, fondo: l.fondo, esquinero: l.esquinero,
      precio: l.precio, linderos: l.linderos, matricula: l.matricula, nomenclatura: l.nomenclatura, bloqueado: l.bloqueado, estado,
      etapaId: l.etapaId,
    };
  });
  const etapas: Etapa[] = etapasFilas.map((x) => ({ ...x, lotes: lotes.filter((l) => l.etapaId === x.id).length }));
  const etapaSeleccionada =
    etapas.some((x) => x.id === etapaPedida) ? etapaPedida
    : etapaPedida === SIN_ETAPA && lotes.some((l) => l.etapaId === null) ? SIN_ETAPA
    : TODAS;

  const ventasVisibles = ventasTodas.filter((v) => v.estado !== "anulada" && (todo || v.asesorId === actor.usuarioId));
  const ventas = await construirVentas(db, ventasVisibles);

  const propias = seps.filter((x) => todo || x.s.asesorId === actor.usuarioId);
  const separaciones: Separacion[] = seps.map(({ s, codigo }) => ({
    loteId: codigo,
    clienteId: todo || s.asesorId === actor.usuarioId ? s.clienteId : "",
    fecha: s.fecha,
    valor: s.valor,
    vence: s.vence,
  }));

  let filasCliente;
  if (todo) filasCliente = await db.select().from(cliente).orderBy(asc(cliente.nombre));
  else {
    const visibles = [...new Set([...ventasVisibles.map((v) => v.clienteId), ...propias.map((x) => x.s.clienteId)])];
    filasCliente = await db
      .select()
      .from(cliente)
      .where(visibles.length ? or(inArray(cliente.id, visibles), eq(cliente.creadoPor, actor.usuarioId)) : eq(cliente.creadoPor, actor.usuarioId))
      .orderBy(asc(cliente.nombre));
  }
  const clientes: Cliente[] = filasCliente.map((c) => ({
    id: c.id, nombre: c.nombre, genero: c.genero, documento: c.documento, expedida: c.expedida, estadoCivil: c.estadoCivil,
    direccion: c.direccion, telefono: c.telefono, celular: c.celular, email: c.email, ciudad: c.ciudad,
  }));

  return {
    hoy,
    usuario: { id: actor.usuarioId, nombre: actor.nombre ?? "", rol: actor.rol },
    empresa: {
      razonSocial: e.razonSocial, nit: e.nit, representanteLegal: e.representanteLegal, cedulaRepresentante: e.cedulaRepresentante,
      cedulaRepresentanteExpedida: e.cedulaRepresentanteExpedida, direccion: e.direccion, ciudadFirma: e.ciudadFirma,
      cuentaRecaudo: e.cuentaRecaudo, notaria: e.notaria,
    },
    proyecto: {
      id: p.id, nombre: p.nombre, nombreDocs: p.nombreDocs, ubicacion: p.ubicacion, municipio: p.municipio, licencia: p.licencia, tradicion: p.tradicion ?? "",
      matriculaGlobal: p.matriculaGlobal, cedulaCatastralGlobal: p.cedulaCatastralGlobal,
    },
    proyectos,
    condiciones: p.condiciones,
    urbanismo: p.urbanismo,
    planoSvg: p.planoSvg ?? "",
    etapas,
    etapaSeleccionada,
    lotes: lotesUi,
    clientes,
    ventas,
    separaciones,
  };
}

export const TAMANO_PAGINA_BITACORA = 50;

export type FilaBitacora = {
  id: string; at: Date; usuarioId: string; usuarioNombre: string | null;
  accion: string; entidad: string; entidadId: string; antes: unknown; despues: unknown;
};
export type PaginaBitacora = { filas: FilaBitacora[]; total: number; pagina: number; totalPaginas: number };

/** Instante en que empieza el día calendario de Bogotá (UTC-5, sin horario de verano) `dia` (AAAA-MM-DD) más `dias`. */
function inicioDiaBogota(dia: string, dias = 0): Date {
  const d = new Date(`${dia}T05:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d;
}

/** Bitácora paginada (50 por página), la más reciente primero. `desde`/`hasta` son días AAAA-MM-DD de Bogotá, ambos incluidos. */
export async function cargarBitacora(
  db: Db,
  actor: Actor,
  filtros: { desde?: string; hasta?: string; usuarioId?: string; entidad?: string; pagina: number },
): Promise<PaginaBitacora> {
  exigir(actor, "bitacora.ver");
  const esDia = (d?: string) => (d && /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d)) ? d : undefined);
  const desde = esDia(filtros.desde);
  const hasta = esDia(filtros.hasta);
  const donde = and(
    desde ? gte(bitacora.at, inicioDiaBogota(desde)) : undefined,
    hasta ? lt(bitacora.at, inicioDiaBogota(hasta, 1)) : undefined,
    filtros.usuarioId ? eq(bitacora.usuarioId, filtros.usuarioId) : undefined,
    filtros.entidad ? eq(bitacora.entidad, filtros.entidad) : undefined,
  );
  const pagina = Number.isInteger(filtros.pagina) && filtros.pagina >= 1 ? filtros.pagina : 1;
  const [{ total }] = await db.select({ total: count() }).from(bitacora).where(donde);
  const filas = await db
    .select({
      id: bitacora.id, at: bitacora.at, usuarioId: bitacora.usuarioId, usuarioNombre: user.name, accion: bitacora.accion,
      entidad: bitacora.entidad, entidadId: bitacora.entidadId, antes: bitacora.antes, despues: bitacora.despues,
    })
    .from(bitacora)
    .leftJoin(user, eq(user.id, bitacora.usuarioId))
    .where(donde)
    .orderBy(desc(bitacora.at), desc(bitacora.creadoAt), desc(bitacora.id))
    .limit(TAMANO_PAGINA_BITACORA)
    .offset((pagina - 1) * TAMANO_PAGINA_BITACORA);
  return { filas, total, pagina, totalPaginas: Math.max(1, Math.ceil(total / TAMANO_PAGINA_BITACORA)) };
}

/** Opciones de los filtros de la bitácora: usuarios (con nombre cuando existen) y entidades que aparecen en ella. */
export async function opcionesBitacora(db: Db, actor: Actor): Promise<{ usuarios: { id: string; nombre: string }[]; entidades: string[] }> {
  exigir(actor, "bitacora.ver");
  const [usuarios, entidades] = await Promise.all([
    db.selectDistinct({ id: bitacora.usuarioId, nombre: user.name }).from(bitacora).leftJoin(user, eq(user.id, bitacora.usuarioId)).orderBy(asc(user.name)),
    db.selectDistinct({ entidad: bitacora.entidad }).from(bitacora).orderBy(asc(bitacora.entidad)),
  ]);
  return { usuarios: usuarios.map((u) => ({ id: u.id, nombre: u.nombre ?? u.id })), entidades: entidades.map((e) => e.entidad) };
}
