import { randomUUID as uuid } from "node:crypto";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { aplicacion, bitacora, cliente, documento, lote, pago, planVersion, separacion, venta, ventaLote } from "../db/schema";
import { clienteMin, montarVentaR16 } from "../db/fixtures";
import { SinPermiso, type Actor } from "./comun";
import { restriccionViolada, separarLote } from "./catalogo";
import { cuotasVenta, planVigente } from "./plan";
import { crearVenta } from "./ventas";

const asesor: Actor = { usuarioId: "asesor-a", rol: "asesor" };
const HOY = "2024-10-11";

describe("crearVenta", () => {
  it("venta a crédito: 62M, inicial 15M, 1,7 %, 72 meses → cuota 1.136.707 y 72 cuotas", async () => {
    const { db, ventaR16 } = await montarVentaR16();
    const { ventaId, codigo } = await crearVenta(db, asesor, { ...ventaR16, hoy: HOY, claveIdempotencia: uuid() });
    expect(codigo).toBe("PCV-0001");
    const c = await cuotasVenta(db, ventaId);
    expect(c.filter((x) => x.tipo === "cuota")).toHaveLength(72);
    expect(c.find((x) => x.etiqueta === "1")!.valor).toBe(1_136_707);
    expect(c.find((x) => x.etiqueta === "Inicial 1")!.pagado).toBe(15_000_000);
  });

  it("guarda venta, plan v1, pagos con recibo, aplicaciones, documentos y bitácora", async () => {
    const { db, ventaR16, loteId } = await montarVentaR16();
    const { ventaId } = await crearVenta(db, asesor, { ...ventaR16, hoy: HOY, claveIdempotencia: uuid() });

    const [v] = await db.select().from(venta).where(eq(venta.id, ventaId));
    expect(v).toMatchObject({ asesorId: "asesor-a", fecha: HOY, precio: 62_000_000, modelo: "credito", gastosAdmin: 100_000, estado: "activa" });

    const vl = await db.select().from(ventaLote).where(eq(ventaLote.ventaId, ventaId));
    expect(vl).toEqual([expect.objectContaining({ loteId, activa: true })]);

    const { version, filas } = await planVigente(db, ventaId);
    expect(version).toMatchObject({ version: 1, motivo: "venta", vigente: true, plazo: 72, cuotaFija: 1_136_707, montoBase: 47_000_000, tasaMensual: 0.017, fechaDesembolso: HOY, descripcion: "Promesa de compraventa firmada", creadoPor: "asesor-a" });
    expect(filas).toHaveLength(73);
    expect(filas[0].etiqueta).toBe("Inicial 1");

    const pagos = await db.select().from(pago).where(eq(pago.ventaId, ventaId)).orderBy(pago.recibo);
    expect(pagos.map((p) => [p.recibo, p.tipo, p.monto, p.aplicadoA])).toEqual([
      ["RC-2001", "gastos_admin", 100_000, "Gastos administrativos"],
      ["RC-2002", "inicial", 15_000_000, "Inicial 1"],
    ]);
    expect(pagos.every((p) => p.estado === "vigente" && p.origen === "manual" && p.creadoPor === "asesor-a" && p.fecha === HOY && p.medio === "efectivo")).toBe(true);
    // plan_version_id solo marca la versión que creó un pago (abono extra); los de la firma no crean versión.
    expect(pagos.map((p) => p.planVersionId)).toEqual([null, null]);

    const aps = await db.select().from(aplicacion).where(eq(aplicacion.ventaId, ventaId));
    expect(aps).toHaveLength(2);
    expect(aps.find((a) => a.concepto === "gastos_admin")).toMatchObject({ cuotaEtiqueta: null, valor: 100_000 });
    expect(aps.find((a) => a.concepto === "capital")).toMatchObject({ cuotaEtiqueta: "Inicial 1", valor: 15_000_000 });

    const docs = await db.select().from(documento).where(eq(documento.ventaId, ventaId));
    expect(docs.map((d) => `${d.tipo}:${d.numero}`).sort()).toEqual(["promesa:PCV-0001", "recibo:RC-2001", "recibo:RC-2002"]);
    expect(docs.filter((d) => d.tipo === "recibo").every((d) => d.pagoId)).toBe(true);

    const b = await db.select().from(bitacora).where(eq(bitacora.accion, "crearVenta"));
    expect(b).toEqual([expect.objectContaining({ entidad: "venta", entidadId: ventaId, usuarioId: "asesor-a" })]);
  });

  it("si la Inicial 1 vence después de hoy no se registra pago inicial", async () => {
    const { db, ventaR16 } = await montarVentaR16();
    const { ventaId } = await crearVenta(db, asesor, { ...ventaR16, gastosAdmin: 0, hoy: "2024-10-01", claveIdempotencia: uuid() });
    expect(await db.select().from(pago).where(eq(pago.ventaId, ventaId))).toHaveLength(0);
    const c = await cuotasVenta(db, ventaId);
    expect(c.find((x) => x.etiqueta === "Inicial 1")!.pagado).toBe(0);
  });

  it("convierte la separación del mismo cliente", async () => {
    const { db, ventaR16, proyectoId, clienteId } = await montarVentaR16();
    const { id } = await separarLote(db, asesor, { proyectoId, codigo: "R-16", clienteId, valor: 500_000, hoy: "2024-10-01" });
    await crearVenta(db, asesor, { ...ventaR16, hoy: HOY, claveIdempotencia: uuid() });
    const [s] = await db.select().from(separacion).where(eq(separacion.id, id));
    expect(s.estado).toBe("convertida");
  });

  it("rechaza vender un lote que otro cliente tiene separado", async () => {
    const { db, ventaR16, proyectoId } = await montarVentaR16();
    const [otro] = await db.insert(cliente).values({ ...clienteMin, documento: "999" }).returning({ id: cliente.id });
    await separarLote(db, asesor, { proyectoId, codigo: "R-16", clienteId: otro.id, valor: 500_000, hoy: "2024-10-01" });
    await expect(crearVenta(db, asesor, { ...ventaR16, hoy: HOY, claveIdempotencia: uuid() })).rejects.toThrow(
      "El lote R-16 está separado para otro cliente",
    );
    expect(await db.select().from(venta)).toHaveLength(0);
  });

  it("rechaza vender un lote ya vendido", async () => {
    const { db, ventaR16 } = await montarVentaR16();
    await crearVenta(db, asesor, { ...ventaR16, hoy: HOY, claveIdempotencia: uuid() });
    await expect(crearVenta(db, asesor, { ...ventaR16, hoy: HOY, claveIdempotencia: uuid() })).rejects.toThrow("El lote R-16 ya está vendido");
    expect(await db.select().from(venta)).toHaveLength(1);
  });

  it("rechaza un lote inexistente o bloqueado", async () => {
    const { db, ventaR16 } = await montarVentaR16();
    await expect(crearVenta(db, asesor, { ...ventaR16, loteIds: ["Z-99"], hoy: HOY, claveIdempotencia: uuid() })).rejects.toThrow("Lote Z-99 no encontrado");
    await db.update(lote).set({ bloqueado: true }).where(eq(lote.codigo, "R-16"));
    await expect(crearVenta(db, asesor, { ...ventaR16, hoy: HOY, claveIdempotencia: uuid() })).rejects.toThrow("El lote R-16 ya está bloqueado");
  });

  it("el índice parcial de venta_lote se reconoce por nombre (traducción de la carrera)", async () => {
    const { db, ventaR16, loteId } = await montarVentaR16();
    const { ventaId } = await crearVenta(db, asesor, { ...ventaR16, hoy: HOY, claveIdempotencia: uuid() });
    const e = await db.insert(ventaLote).values({ ventaId, loteId }).catch((x: unknown) => x);
    expect(restriccionViolada(e)).toBe("venta_lote_lote_activa_uq");
  });

  it("la misma claveIdempotencia no crea dos ventas", async () => {
    const { db, ventaR16 } = await montarVentaR16();
    const clave = uuid();
    const a = await crearVenta(db, asesor, { ...ventaR16, hoy: HOY, claveIdempotencia: clave });
    const b = await crearVenta(db, asesor, { ...ventaR16, hoy: HOY, claveIdempotencia: clave });
    expect(b).toEqual(a);
    expect(await db.select().from(venta)).toHaveLength(1);
    expect(await db.select().from(pago)).toHaveLength(2);
    expect(await db.select().from(planVersion)).toHaveLength(1);
  });

  it("un rol contabilidad no puede vender → SinPermiso", async () => {
    const { db, ventaR16 } = await montarVentaR16();
    await expect(
      crearVenta(db, { usuarioId: "conta", rol: "contabilidad" }, { ...ventaR16, hoy: HOY, claveIdempotencia: uuid() }),
    ).rejects.toBeInstanceOf(SinPermiso);
  });
});
