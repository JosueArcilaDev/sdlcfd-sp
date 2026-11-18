/** Helpers del plan de pagos versionado de una venta (compartidos por ventas, pagos y refinanciación). */
import { and, asc, eq, max } from "drizzle-orm";
import { aplicacion, cuota, planVersion } from "../db/schema";
import type { Db } from "../db/schema";
import type { Cuota } from "../lib/finance";
import { aFilas, armarCuotas, type FilaCuota } from "../lib/finance/aplicaciones";
import { NoEncontrado } from "./comun";

export type PlanVersionRow = typeof planVersion.$inferSelect;
export type DatosVersion = Omit<typeof planVersion.$inferInsert, "id" | "ventaId" | "version" | "vigente" | "creadoAt">;

/** Versión vigente del plan y sus filas de cuota (sin pagado/moraPagada), en orden. */
export async function planVigente(tx: Db, ventaId: string): Promise<{ version: PlanVersionRow; filas: FilaCuota[] }> {
  const [version] = await tx
    .select()
    .from(planVersion)
    .where(and(eq(planVersion.ventaId, ventaId), eq(planVersion.vigente, true)));
  if (!version) throw new NoEncontrado("La venta no tiene plan vigente");
  const rows = await tx.select().from(cuota).where(eq(cuota.planVersionId, version.id)).orderBy(asc(cuota.orden));
  const filas: FilaCuota[] = rows.map((r) => ({
    n: r.n,
    etiqueta: r.etiqueta,
    tipo: r.tipo as FilaCuota["tipo"],
    fecha: r.fecha,
    interes: r.interes,
    capital: r.capital,
    abonoExtra: r.abonoExtra,
    valor: r.valor,
    saldo: r.saldo,
  }));
  return { version, filas };
}

/** Cuotas del plan vigente con lo pagado reconstruido desde todas las aplicaciones de la venta. */
export async function cuotasVenta(tx: Db, ventaId: string): Promise<Cuota[]> {
  const { filas } = await planVigente(tx, ventaId);
  const aps = await tx
    .select({ cuotaEtiqueta: aplicacion.cuotaEtiqueta, concepto: aplicacion.concepto, valor: aplicacion.valor })
    .from(aplicacion)
    .where(eq(aplicacion.ventaId, ventaId));
  return armarCuotas(filas, aps);
}

/** Inserta una nueva versión (max+1) como vigente, desmarcando antes la anterior; devuelve su id. */
export async function crearVersion(tx: Db, ventaId: string, datos: DatosVersion, cuotas: Cuota[]): Promise<string> {
  const [{ ultima }] = await tx.select({ ultima: max(planVersion.version) }).from(planVersion).where(eq(planVersion.ventaId, ventaId));
  await tx.update(planVersion).set({ vigente: false }).where(and(eq(planVersion.ventaId, ventaId), eq(planVersion.vigente, true)));
  const [v] = await tx
    .insert(planVersion)
    .values({ ...datos, ventaId, version: (ultima ?? 0) + 1, vigente: true })
    .returning({ id: planVersion.id });
  const filas = aFilas(cuotas);
  if (filas.length) await tx.insert(cuota).values(filas.map((f, orden) => ({ ...f, planVersionId: v.id, orden })));
  return v.id;
}
