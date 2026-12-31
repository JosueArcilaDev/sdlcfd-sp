import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { aplicacion, cliente, documento, pago, separacion, venta, ventaLote } from "../db/schema";
import type { Db } from "../db/schema";
import { aplicarPago, refinanciar, type Cuota, type RefinanciacionInput } from "../lib/finance";
import { desglosarAplicacion, type FilaAplicacion } from "../lib/finance/aplicaciones";
import { construirPlan } from "../lib/finance/construir-plan";
import type { NuevaVentaInput } from "../lib/types";
import { buscarLote, esViolacionUnica, restriccionViolada, validar } from "./catalogo";
import { conAuditoria, ErrorNegocio, NoEncontrado, siguienteConsecutivo, type Actor } from "./comun";
import { exigir } from "./permisos";
import { bloquearVenta, insertarMedios } from "./pagos";
import { crearVersion, cuotasVenta } from "./plan";

const texto = z.string().trim().min(1, "es obligatorio");
const fechaIso = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "debe ser AAAA-MM-DD");
const pesos = z.number().int().min(0);

const VentaSchema = z.object({
  proyectoId: z.string().min(1),
  clienteId: z.string().min(1),
  loteIds: z.array(texto).min(1, "debe incluir al menos un lote").refine((l) => new Set(l).size === l.length, "lotes repetidos"),
  precio: pesos,
  descuento: pesos,
  modelo: z.enum(["contado", "sin_interes", "credito"]),
  iniciales: z.array(z.object({ valor: pesos, fecha: fechaIso })),
  tasaMensual: z.number().finite().min(0),
  plazo: z.number().int().min(0),
  cuotaFija: z.number().int().positive().optional(),
  fechaDesembolso: fechaIso,
  gastosAdmin: pesos,
  medio: z.enum(["efectivo", "transferencia", "consignacion"]),
  hoy: fechaIso,
  claveIdempotencia: z.string().uuid(),
});
export type CrearVentaInput = NuevaVentaInput & { proyectoId: string; hoy: string; claveIdempotencia: string };

async function ventaPorClave(db: Db, clave: string): Promise<{ ventaId: string; codigo: string } | undefined> {
  const [v] = await db.select({ ventaId: venta.id, codigo: venta.codigo }).from(venta).where(eq(venta.claveIdempotencia, clave));
  return v;
}

/** Crea la promesa: venta, lotes, plan v1, pagos al firmar (gastos admin e Inicial 1), recibos y documentos. */
export async function crearVenta(db: Db, actor: Actor, input: CrearVentaInput): Promise<{ ventaId: string; codigo: string }> {
  exigir(actor, "vender");
  const d = validar(VentaSchema, input);
  const existente = await ventaPorClave(db, d.claveIdempotencia);
  if (existente) return existente;

  try {
    return await conAuditoria(db, actor, { accion: "crearVenta", entidad: "venta" }, async (tx) => {
      const [c] = await tx.select({ id: cliente.id }).from(cliente).where(eq(cliente.id, d.clienteId));
      if (!c) throw new NoEncontrado("Cliente no encontrado");

      // Disponibilidad con los lotes bloqueados (orden fijo para evitar interbloqueos).
      const lotes = [];
      for (const codigo of [...d.loteIds].sort()) {
        const l = await buscarLote(tx, d.proyectoId, codigo);
        if (l.bloqueado) throw new ErrorNegocio(`El lote ${codigo} ya está bloqueado`);
        const [vendido] = await tx.select({ id: ventaLote.id }).from(ventaLote).where(and(eq(ventaLote.loteId, l.id), eq(ventaLote.activa, true)));
        if (vendido) throw new ErrorNegocio(`El lote ${codigo} ya está escriturado`);
        const [sep] = await tx.select().from(separacion).where(and(eq(separacion.loteId, l.id), eq(separacion.estado, "activa")));
        if (sep && sep.clienteId !== d.clienteId) throw new ErrorNegocio(`El lote ${codigo} está separado para otro cliente`);
        lotes.push({ id: l.id, codigo, separacionId: sep?.id });
      }

      const p = construirPlan(d);
      const codigo = await siguienteConsecutivo(tx, "promesa");
      const [v] = await tx
        .insert(venta)
        .values({
          proyectoId: d.proyectoId, codigo, clienteId: d.clienteId, asesorId: actor.usuarioId, fecha: d.hoy,
          precio: d.precio, descuento: d.descuento, modelo: d.modelo, gastosAdmin: d.gastosAdmin,
          estado: "activa", claveIdempotencia: d.claveIdempotencia,
        })
        .returning({ id: venta.id });

      await tx.insert(ventaLote).values(lotes.map((l) => ({ ventaId: v.id, loteId: l.id, activa: true })));
      for (const l of lotes) {
        if (l.separacionId) await tx.update(separacion).set({ estado: "convertida" }).where(eq(separacion.id, l.separacionId));
      }

      const cuotas: Cuota[] = [...p.iniciales, ...p.plan];
      await crearVersion(
        tx,
        v.id,
        {
          motivo: "venta", tasaMensual: p.tasa, plazo: p.plan.length, cuotaFija: p.cuotaFija,
          fechaDesembolso: d.fechaDesembolso, montoBase: p.montoCredito,
          descripcion: "Promesa de compraventa registrada", creadoPor: actor.usuarioId,
        },
        cuotas,
      );
      await tx.insert(documento).values({ tipo: "promesa", numero: codigo, ventaId: v.id });

      const recibos: string[] = [];
      const registrarPago = async (
        datos: { monto: number; tipo: "inicial" | "gastos_admin"; aplicadoA: string },
        aps: FilaAplicacion[],
      ) => {
        const recibo = await siguienteConsecutivo(tx, "recibo");
        // La clave de la venta protege estos pagos; la columna exige valor, así que se genera uno propio.
        const [pg] = await tx
          .insert(pago)
          .values({
            ventaId: v.id, recibo, fecha: d.hoy, medio: d.medio, origen: "manual", estado: "vigente",
            claveIdempotencia: randomUUID(), creadoPor: actor.usuarioId, ...datos,
          })
          .returning({ id: pago.id });
        await insertarMedios(tx, pg.id, [{ medio: d.medio, monto: datos.monto }]);
        if (aps.length) await tx.insert(aplicacion).values(aps.map((a) => ({ ...a, pagoId: pg.id, ventaId: v.id })));
        await tx.insert(documento).values({ tipo: "recibo", numero: recibo, ventaId: v.id, pagoId: pg.id });
        recibos.push(recibo);
      };

      if (d.gastosAdmin > 0) {
        await registrarPago(
          { monto: d.gastosAdmin, tipo: "gastos_admin", aplicadoA: "Gastos administrativos" },
          [{ cuotaEtiqueta: null, concepto: "gastos_admin", valor: d.gastosAdmin }],
        );
      }
      // La Inicial 1 se recibe al firmar la promesa.
      const primera = p.iniciales[0];
      if (primera && primera.fecha <= d.hoy) {
        const r = aplicarPago(cuotas, primera.valor, d.hoy);
        await registrarPago(
          { monto: primera.valor, tipo: "inicial", aplicadoA: r.detalle.join(", ") },
          desglosarAplicacion(cuotas, r.cuotas),
        );
      }

      return {
        resultado: { ventaId: v.id, codigo },
        entidadId: v.id,
        despues: {
          codigo, clienteId: d.clienteId, lotes: lotes.map((l) => l.codigo), precio: d.precio, descuento: d.descuento,
          modelo: d.modelo, montoCredito: p.montoCredito, tasaMensual: p.tasa, plazo: p.plan.length, cuotaFija: p.cuotaFija,
          gastosAdmin: d.gastosAdmin, recibos,
        },
      };
    });
  } catch (e) {
    if (!esViolacionUnica(e)) throw e;
    // Carrera con la misma clave: devolver la venta que ganó.
    const ganadora = await ventaPorClave(db, d.claveIdempotencia);
    if (ganadora) return ganadora;
    if (restriccionViolada(e) === "venta_lote_lote_activa_uq") {
      throw new ErrorNegocio(`El lote ${d.loteIds.join(", ")} ya está escriturado`);
    }
    throw e;
  }
}

const RefinanciacionSchema = z.object({
  tasaMensual: z.number().finite().min(0),
  plazo: z.number().int().min(1),
  fechaDesembolso: fechaIso,
  capitalizarIntereses: z.boolean(),
  hoy: fechaIso,
});

/** Refinanciación por otrosí: rehace las cuotas no pagadas sobre el saldo y guarda una nueva versión del plan. */
export async function refinanciarVenta(
  db: Db,
  actor: Actor,
  args: { ventaId: string; input: RefinanciacionInput },
): Promise<{ otrosi: string }> {
  exigir(actor, "refinanciar");
  const d = validar(RefinanciacionSchema, args.input);
  return conAuditoria(db, actor, { accion: "refinanciarVenta", entidad: "venta" }, async (tx) => {
    const v = await bloquearVenta(tx, args.ventaId);
    const cuotas = await cuotasVenta(tx, v.id);
    const soloCuotas = cuotas.filter((c) => c.tipo === "cuota");
    if (!soloCuotas.some((c) => c.pagado < c.valor)) throw new ErrorNegocio("La venta no tiene saldo para refinanciar");

    let r: ReturnType<typeof refinanciar>;
    try {
      r = refinanciar(soloCuotas, d);
    } catch (e) {
      throw new ErrorNegocio(e instanceof Error ? e.message : "No se pudo refinanciar");
    }
    const nuevas = r.plan.filter((c) => !soloCuotas.some((o) => o.n === c.n && o.pagado >= o.valor));
    const cuotaFija = nuevas[0] ? nuevas[0].interes + nuevas[0].capital : 0;
    const otrosi = await siguienteConsecutivo(tx, "otrosi");
    const descripcion = `Refinanciación (otrosí): ${d.plazo} cuotas al ${(d.tasaMensual * 100).toFixed(2).replace(".", ",")} % mensual${d.capitalizarIntereses ? ", con intereses vencidos capitalizados" : ""}`;

    await crearVersion(
      tx,
      v.id,
      {
        motivo: "refinanciacion", tasaMensual: d.tasaMensual, plazo: nuevas.length, cuotaFija,
        fechaDesembolso: d.fechaDesembolso, montoBase: r.base, otrosiNumero: otrosi, descripcion, creadoPor: actor.usuarioId,
      },
      [...cuotas.filter((c) => c.tipo === "inicial"), ...r.plan],
    );
    if (d.tasaMensual > 0) await tx.update(venta).set({ modelo: "credito" }).where(eq(venta.id, v.id));
    await tx.insert(documento).values({ tipo: "otrosi", numero: otrosi, ventaId: v.id });

    return {
      resultado: { otrosi },
      entidadId: v.id,
      despues: { otrosi, base: r.base, tasaMensual: d.tasaMensual, plazo: nuevas.length, cuotaFija, capitalizarIntereses: d.capitalizarIntereses },
    };
  });
}

const FECHA = /^\d{4}-\d{2}-\d{2}$/;

/** Marca la promesa como firmada (con su fecha) o la deja sin firmar. Gerencia y cartera. */
export async function marcarPromesaFirmada(
  db: Db,
  actor: Actor,
  input: { ventaId: string; firmada: boolean; fecha?: string; hoy: string },
): Promise<void> {
  exigir(actor, "promesa.firmada");
  const { ventaId, firmada, fecha, hoy } = input;
  if (firmada && (!fecha || !FECHA.test(fecha))) throw new ErrorNegocio("La fecha de firma es obligatoria");
  await conAuditoria(db, actor, { accion: "marcarPromesaFirmada", entidad: "venta" }, async (tx) => {
    const ok = /^[0-9a-f-]{36}$/i.test(ventaId);
    const [v] = ok ? await tx.select().from(venta).where(eq(venta.id, ventaId)) : [];
    if (!v) throw new NoEncontrado("Venta no encontrada");
    if (v.estado === "anulada") throw new ErrorNegocio("La venta está anulada");
    const nueva = firmada ? fecha! : null;
    if (nueva && nueva < v.fecha) throw new ErrorNegocio("La fecha de firma no puede ser anterior a la venta");
    if (nueva && nueva > hoy) throw new ErrorNegocio("La fecha de firma no puede ser futura");
    await tx.update(venta).set({ promesaFirmadaEl: nueva }).where(eq(venta.id, v.id));
    return { resultado: undefined, entidadId: v.id, antes: { promesaFirmadaEl: v.promesaFirmadaEl }, despues: { promesaFirmadaEl: nueva } };
  });
}
