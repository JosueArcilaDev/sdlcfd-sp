/** Pagos de una venta: pago ordinario, abono extra a capital (versiona el plan) y reverso. */
import { randomUUID } from "node:crypto";
import { and, asc, eq } from "drizzle-orm";
import { z } from "zod";
import { aplicacion, cuota, documento, pago, pagoMedio, planVersion, proyecto, venta } from "../db/schema";
import type { Db } from "../db/schema";
import { abonoExtra, aplicarPago, resumen, type Cuota } from "../lib/finance";
import { armarCuotas, desglosarAplicacion, type FilaAplicacion, type FilaCuota } from "../lib/finance/aplicaciones";
import { cop } from "../lib/format";
import { esViolacionUnica, validar } from "./catalogo";
import { conAuditoria, ErrorNegocio, NoEncontrado, siguienteConsecutivo, type Actor } from "./comun";
import { exigir } from "./permisos";
import { crearVersion, cuotasVenta, planVigente } from "./plan";

const fechaIso = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "debe ser AAAA-MM-DD");

const MedioSchema = z.enum(["efectivo", "transferencia", "consignacion"]);
export type Medio = z.infer<typeof MedioSchema>;
const ParteSchema = z.object({ medio: MedioSchema, monto: z.number().int().positive(), referencia: z.string().trim().max(120).optional() });
export type PartePago = z.infer<typeof ParteSchema>;

/** Un medio (`medio`) o el desglose (`medios`, 1 o 2 partes: efectivo + transferencia o consignación). */
const PagoSchema = z
  .object({
    ventaId: z.string().uuid(),
    monto: z.number().int().positive(),
    fecha: fechaIso,
    medio: MedioSchema.optional(),
    medios: z.array(ParteSchema).min(1).max(2).optional(),
    hoy: fechaIso,
    claveIdempotencia: z.string().uuid(),
  })
  .refine((p) => p.medio || p.medios, { message: "falta el medio de pago", path: ["medio"] });
export type PagoInput = z.input<typeof PagoSchema>;

/** Partes del pago validadas: suman el monto y, si son dos, una es efectivo y la otra no. */
export function partesDelPago(monto: number, medio: Medio | undefined, medios: PartePago[] | undefined): PartePago[] {
  const partes = medios ?? [{ medio: medio!, monto }];
  if (partes.length === 2 && !(partes.some((p) => p.medio === "efectivo") && partes.some((p) => p.medio !== "efectivo"))) {
    throw new ErrorNegocio("Un pago mixto es efectivo más transferencia o consignación");
  }
  if (partes.reduce((s, p) => s + p.monto, 0) !== monto) throw new ErrorNegocio(`Las partes del pago deben sumar ${cop(monto)}`);
  return partes;
}

/** Medio que se guarda en `pago.medio`: el único, o "mixto". */
export const medioDe = (partes: PartePago[]) => (partes.length === 1 ? partes[0].medio : "mixto");

/** Guarda el desglose del pago en `pago_medio`. */
export async function insertarMedios(tx: Db, pagoId: string, partes: PartePago[]) {
  await tx.insert(pagoMedio).values(partes.map((p) => ({ pagoId, medio: p.medio, monto: p.monto, referencia: p.referencia || null })));
}

const ReversoSchema = z.object({
  pagoId: z.string().uuid(),
  motivo: z.string().trim().min(1, "es obligatorio"),
  hoy: fechaIso,
});
export type ReversoInput = z.infer<typeof ReversoSchema>;

type Resultado = { pagoId: string; recibo: string };
type DatosPago = z.infer<typeof PagoSchema> & { partes: PartePago[] };

async function pagoPorClave(db: Db, clave: string): Promise<Resultado | undefined> {
  const [p] = await db.select({ pagoId: pago.id, recibo: pago.recibo }).from(pago).where(eq(pago.claveIdempotencia, clave));
  return p;
}

/** Bloquea la venta (serializa pagos concurrentes) y verifica que admita movimientos. */
export async function bloquearVenta(tx: Db, ventaId: string) {
  const [v] = await tx.select().from(venta).where(eq(venta.id, ventaId)).for("update");
  if (!v) throw new NoEncontrado("Venta no encontrada");
  if (v.estado === "anulada") throw new ErrorNegocio("La venta está anulada");
  return v;
}

/** Valida, aplica idempotencia y ejecuta la operación de pago en una transacción auditada. */
async function conPago(
  db: Db,
  actor: Actor,
  accion: string,
  input: PagoInput,
  fn: (tx: Db, d: DatosPago) => Promise<{ resultado: Resultado; despues: unknown }>,
): Promise<Resultado> {
  exigir(actor, "pago.registrar");
  const v = validar(PagoSchema, input);
  if (v.fecha > v.hoy) throw new ErrorNegocio("La fecha del pago no puede ser futura");
  const d: DatosPago = { ...v, partes: partesDelPago(v.monto, v.medio, v.medios) };
  const existente = await pagoPorClave(db, d.claveIdempotencia);
  if (existente) return existente;
  try {
    return await conAuditoria(db, actor, { accion, entidad: "pago" }, async (tx) => {
      const { resultado, despues } = await fn(tx, d);
      return { resultado, entidadId: resultado.pagoId, despues };
    });
  } catch (e) {
    if (!esViolacionUnica(e)) throw e;
    // Carrera con la misma clave: devolver el pago que ganó.
    const ganador = await pagoPorClave(db, d.claveIdempotencia);
    if (ganador) return ganador;
    throw e;
  }
}

/** Inserta el pago con su recibo consecutivo, sus aplicaciones y el documento del recibo. */
async function insertarPago(
  tx: Db,
  actor: Actor,
  d: DatosPago,
  datos: { tipo: "inicial" | "cuota" | "abono_extra"; aplicadoA: string; planVersionId?: string },
  aps: FilaAplicacion[],
): Promise<Resultado> {
  const recibo = await siguienteConsecutivo(tx, "recibo");
  const [p] = await tx
    .insert(pago)
    .values({
      ventaId: d.ventaId, recibo, fecha: d.fecha, monto: d.monto, medio: medioDe(d.partes), origen: "manual", estado: "vigente",
      claveIdempotencia: d.claveIdempotencia, creadoPor: actor.usuarioId, ...datos,
    })
    .returning({ id: pago.id });
  await insertarMedios(tx, p.id, d.partes);
  if (aps.length) await tx.insert(aplicacion).values(aps.map((a) => ({ ...a, pagoId: p.id, ventaId: d.ventaId })));
  await tx.insert(documento).values({ tipo: "recibo", numero: recibo, ventaId: d.ventaId, pagoId: p.id });
  return { pagoId: p.id, recibo };
}

/** Estado de la venta según queden o no cuotas por pagar. */
async function actualizarEstadoVenta(tx: Db, ventaId: string, cuotas: Cuota[], hoy: string): Promise<"activa" | "pagada"> {
  const estado = resumen(cuotas, hoy).cuotasRestantes === 0 ? "pagada" : "activa";
  await tx.update(venta).set({ estado }).where(eq(venta.id, ventaId));
  return estado;
}

/** Pago ordinario: mora → intereses → capital en orden de vencimiento (cláusula TERCERA). */
export async function registrarPago(db: Db, actor: Actor, input: PagoInput): Promise<Resultado> {
  return conPago(db, actor, "registrarPago", input, async (tx, d) => {
    const v = await bloquearVenta(tx, d.ventaId);
    const [pr] = await tx.select({ condiciones: proyecto.condiciones }).from(proyecto).where(eq(proyecto.id, v.proyectoId));
    const tasaMora = pr.condiciones.tasaMoraMensual;

    const cuotas = await cuotasVenta(tx, d.ventaId);
    const r = aplicarPago(cuotas, d.monto, d.fecha, tasaMora);
    if (r.sobrante > 0) {
      throw new ErrorNegocio(`El pago supera lo que se debe (${cop(d.monto - r.sobrante)}). Registre el excedente como abono extra.`);
    }
    // "inicial" solo si todas las cuotas tocadas (abono o mora) son de la inicial; un pago solo de mora es "cuota".
    const tocadas = r.cuotas.filter((c, k) => c.pagado !== cuotas[k].pagado || c.moraPagada !== cuotas[k].moraPagada);
    const tipo = tocadas.length > 0 && tocadas.every((c) => c.tipo === "inicial") ? "inicial" : "cuota";
    const aplicadoA = [r.mora ? "Intereses de mora" : "", ...r.detalle].filter(Boolean).join(", ");
    const resultado = await insertarPago(tx, actor, d, { tipo, aplicadoA }, desglosarAplicacion(cuotas, r.cuotas));
    const estadoVenta = await actualizarEstadoVenta(tx, d.ventaId, r.cuotas, d.fecha);
    return {
      resultado,
      despues: { ...resultado, ventaId: d.ventaId, monto: d.monto, fecha: d.fecha, tipo, aplicadoA, mora: r.mora, intereses: r.intereses, capital: r.capital, estadoVenta },
    };
  });
}

/** Abono extra a capital: la cuota se mantiene y el plazo baja; crea una versión nueva del plan. */
export async function registrarAbonoExtra(db: Db, actor: Actor, input: PagoInput): Promise<Resultado> {
  return conPago(db, actor, "registrarAbonoExtra", input, async (tx, d) => {
    await bloquearVenta(tx, d.ventaId);
    const { version: v } = await planVigente(tx, d.ventaId);
    const cuotas = await cuotasVenta(tx, d.ventaId);
    const iniciales = cuotas.filter((c) => c.tipo === "inicial");
    const plan = cuotas.filter((c) => c.tipo === "cuota");

    const i = plan.findIndex((c) => c.pagado < c.valor);
    const nuevo = abonoExtra(plan, d.monto, v.tasaMensual, v.cuotaFija);
    if (i === -1 || !nuevo[i] || nuevo[i].abonoExtra - plan[i].abonoExtra !== d.monto) {
      throw new ErrorNegocio("El abono extra supera el saldo de capital");
    }
    const fila = nuevo[i];
    const descripcion = `Abono extra a capital de $${d.monto.toLocaleString("es-CO")} en la cuota ${fila.n}: la cuota se mantiene y el plazo baja de ${plan.length} a ${nuevo.length} cuotas`;
    const versionId = await crearVersion(
      tx,
      d.ventaId,
      {
        motivo: "abono_extra", tasaMensual: v.tasaMensual, plazo: nuevo.length, cuotaFija: v.cuotaFija,
        fechaDesembolso: v.fechaDesembolso, montoBase: v.montoBase, descripcion, creadoPor: actor.usuarioId,
      },
      [...iniciales, ...nuevo],
    );
    const aplicadoA = `Abono extra en cuota ${fila.n}`;
    const resultado = await insertarPago(
      tx, actor, d,
      { tipo: "abono_extra", aplicadoA, planVersionId: versionId },
      [{ cuotaEtiqueta: fila.etiqueta, concepto: "abono_extra", valor: d.monto }],
    );
    return {
      resultado,
      despues: { ...resultado, ventaId: d.ventaId, monto: d.monto, fecha: d.fecha, aplicadoA, planVersionId: versionId, plazoAntes: plan.length, plazoDespues: nuevo.length },
    };
  });
}

/** Filas de cuota de una versión concreta del plan. */
async function filasDeVersion(tx: Db, planVersionId: string): Promise<FilaCuota[]> {
  const rows = await tx.select().from(cuota).where(eq(cuota.planVersionId, planVersionId)).orderBy(asc(cuota.orden));
  return rows.map((r) => ({
    n: r.n, etiqueta: r.etiqueta, tipo: r.tipo as FilaCuota["tipo"], fecha: r.fecha,
    interes: r.interes, capital: r.capital, abonoExtra: r.abonoExtra, valor: r.valor, saldo: r.saldo,
  }));
}

/**
 * Reversa un pago: crea un pago `reverso` con las aplicaciones negadas, marca el original como
 * reversado y anula su recibo. Un abono extra solo se reversa si su versión del plan sigue vigente.
 */
export async function reversarPago(db: Db, actor: Actor, input: ReversoInput): Promise<{ pagoId: string }> {
  exigir(actor, "pago.reversar");
  const d = validar(ReversoSchema, input);
  return conAuditoria(db, actor, { accion: "reversarPago", entidad: "pago" }, async (tx) => {
    const [buscado] = await tx.select({ ventaId: pago.ventaId }).from(pago).where(eq(pago.id, d.pagoId));
    if (!buscado) throw new NoEncontrado("Pago no encontrado");
    await bloquearVenta(tx, buscado.ventaId);
    // Releer con la venta bloqueada: otro reverso concurrente pudo cambiar el estado.
    const [orig] = await tx.select().from(pago).where(eq(pago.id, d.pagoId));
    if (orig.estado === "reversado") throw new ErrorNegocio("Este pago ya fue reversado");
    if (orig.tipo === "reverso") throw new ErrorNegocio("Un reverso no se puede reversar");

    let planVersionId: string | null = null;
    if (orig.tipo === "abono_extra") {
      const { version: vigente } = await planVigente(tx, orig.ventaId);
      if (orig.planVersionId !== vigente.id) {
        throw new ErrorNegocio("Este abono extra ya tiene cambios posteriores al plan; corríjalo con una refinanciación");
      }
      const [anterior] = await tx
        .select()
        .from(planVersion)
        .where(and(eq(planVersion.ventaId, orig.ventaId), eq(planVersion.version, vigente.version - 1)));
      if (!anterior) throw new NoEncontrado("No se encontró la versión anterior del plan");
      planVersionId = await crearVersion(
        tx,
        orig.ventaId,
        {
          motivo: "reverso", tasaMensual: anterior.tasaMensual, plazo: anterior.plazo, cuotaFija: anterior.cuotaFija,
          fechaDesembolso: anterior.fechaDesembolso, montoBase: anterior.montoBase, otrosiNumero: anterior.otrosiNumero,
          descripcion: `Reverso del abono extra ${orig.recibo}`, creadoPor: actor.usuarioId,
        },
        armarCuotas(await filasDeVersion(tx, anterior.id), []),
      );
    }

    const aplicadoA = `Reverso de ${orig.recibo}: ${d.motivo}`;
    // El reverso no consume consecutivo de recibo: lleva el número del original con sufijo.
    const [rev] = await tx
      .insert(pago)
      .values({
        ventaId: orig.ventaId, recibo: `${orig.recibo}-R`, fecha: d.hoy, monto: orig.monto, medio: orig.medio,
        tipo: "reverso", origen: "manual", estado: "vigente", reversaDe: orig.id, planVersionId,
        claveIdempotencia: randomUUID(), aplicadoA, creadoPor: actor.usuarioId,
      })
      .returning({ id: pago.id });
    const medios = await tx.select({ medio: pagoMedio.medio, monto: pagoMedio.monto, referencia: pagoMedio.referencia }).from(pagoMedio).where(eq(pagoMedio.pagoId, orig.id));
    await insertarMedios(tx, rev.id, medios.map((m) => ({ ...m, referencia: m.referencia ?? undefined })));
    const aps = await tx
      .select({ cuotaEtiqueta: aplicacion.cuotaEtiqueta, concepto: aplicacion.concepto, valor: aplicacion.valor })
      .from(aplicacion)
      .where(eq(aplicacion.pagoId, orig.id));
    if (aps.length) await tx.insert(aplicacion).values(aps.map((a) => ({ ...a, valor: -a.valor, pagoId: rev.id, ventaId: orig.ventaId })));

    await tx.update(pago).set({ estado: "reversado" }).where(eq(pago.id, orig.id));
    await tx.update(documento).set({ anulado: true }).where(and(eq(documento.pagoId, orig.id), eq(documento.tipo, "recibo")));
    const estadoVenta = await actualizarEstadoVenta(tx, orig.ventaId, await cuotasVenta(tx, orig.ventaId), d.hoy);

    return {
      resultado: { pagoId: rev.id },
      entidadId: rev.id,
      antes: { pagoId: orig.id, recibo: orig.recibo, estado: orig.estado, tipo: orig.tipo, monto: orig.monto },
      despues: { pagoId: rev.id, reversaDe: orig.id, recibo: `${orig.recibo}-R`, motivo: d.motivo, planVersionId, estadoVenta },
    };
  });
}
