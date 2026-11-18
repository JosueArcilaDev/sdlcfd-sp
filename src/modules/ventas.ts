import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { aplicacion, cliente, documento, pago, separacion, venta, ventaLote } from "../db/schema";
import type { Db } from "../db/schema";
import { aplicarPago, type Cuota } from "../lib/finance";
import { desglosarAplicacion, type FilaAplicacion } from "../lib/finance/aplicaciones";
import { construirPlan } from "../lib/finance/construir-plan";
import type { NuevaVentaInput } from "../lib/types";
import { buscarLote, esViolacionUnica, restriccionViolada, validar } from "./catalogo";
import { conAuditoria, ErrorNegocio, NoEncontrado, siguienteConsecutivo, type Actor } from "./comun";
import { exigir } from "./permisos";
import { crearVersion } from "./plan";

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
        if (vendido) throw new ErrorNegocio(`El lote ${codigo} ya está vendido`);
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
      const planVersionId = await crearVersion(
        tx,
        v.id,
        {
          motivo: "venta", tasaMensual: p.tasa, plazo: p.plan.length, cuotaFija: p.cuotaFija,
          fechaDesembolso: d.fechaDesembolso, montoBase: p.montoCredito,
          descripcion: "Promesa de compraventa firmada", creadoPor: actor.usuarioId,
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
            planVersionId, claveIdempotencia: randomUUID(), creadoPor: actor.usuarioId, ...datos,
          })
          .returning({ id: pago.id });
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
      throw new ErrorNegocio(`El lote ${d.loteIds.join(", ")} ya está vendido`);
    }
    throw e;
  }
}
