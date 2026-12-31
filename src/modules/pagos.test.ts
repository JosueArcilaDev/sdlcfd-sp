import { randomUUID as uuid } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { describe, expect, it, vi } from "vitest";
import { aplicacion, bitacora, consecutivo, documento, pago, pagoMedio, planVersion, proyecto, venta } from "../db/schema";
import { montarVentaR16 } from "../db/fixtures";
import { resumen } from "../lib/finance";
import { ErrorNegocio, NoEncontrado, SinPermiso, type Actor } from "./comun";
import { registrarAbonoExtra, registrarPago, reversarPago } from "./pagos";
import { cuotasVenta, planVigente } from "./plan";
import { crearVenta } from "./ventas";

const asesor: Actor = { usuarioId: "asesor-a", rol: "asesor" };
const cartera: Actor = { usuarioId: "cartera-c", rol: "cartera" };
const gerente: Actor = { usuarioId: "gerente-g", rol: "gerencia" };
const FIRMA = "2024-10-11";
const CUOTA = 1_136_707;
// Cada prueba monta una BD PGlite y firma una venta: con la suite completa en paralelo supera los 5 s por defecto.
vi.setConfig({ testTimeout: 30_000 });

async function montar() {
  const m = await montarVentaR16();
  const [p] = await m.db.select().from(proyecto).where(eq(proyecto.id, m.proyectoId));
  await m.db.update(proyecto).set({ condiciones: { ...p.condiciones, tasaMoraMensual: 0.02 } }).where(eq(proyecto.id, m.proyectoId));
  const { ventaId } = await crearVenta(m.db, asesor, { ...m.ventaR16, hoy: FIRMA, claveIdempotencia: uuid() });
  return { ...m, ventaId };
}
const pagoBase = (ventaId: string, fecha = "2024-11-11") => ({ ventaId, monto: CUOTA, fecha, medio: "efectivo" as const, hoy: fecha });
const siguienteRecibo = async (db: Awaited<ReturnType<typeof montar>>["db"]) =>
  (await db.select().from(consecutivo).where(eq(consecutivo.tipo, "recibo")))[0].siguiente;

describe("registrarPago", () => {
  it("pago con mora: aplica mora → intereses → capital y emite RC consecutivo", async () => {
    const { db, ventaId } = await montar();
    // Cuota 1 vence 2024-11-11; se paga 30 días después.
    const r = await registrarPago(db, cartera, { ...pagoBase(ventaId, "2024-12-11"), monto: 1_200_000, claveIdempotencia: uuid() });
    expect(r.recibo).toBe("RC-2003");

    const aps = await db.select().from(aplicacion).where(eq(aplicacion.pagoId, r.pagoId));
    expect(aps.map((a) => [a.cuotaEtiqueta, a.concepto])).toEqual([
      ["1", "mora"],
      ["1", "interes"],
      ["1", "capital"],
      ["2", "interes"],
    ]);
    const mora = aps.find((a) => a.concepto === "mora")!.valor;
    expect(mora).toBe(Math.floor(CUOTA * (0.02 / 30) * 30));
    expect(aps.reduce((s, a) => s + a.valor, 0)).toBe(1_200_000);

    const [p] = await db.select().from(pago).where(eq(pago.id, r.pagoId));
    expect(p).toMatchObject({ tipo: "cuota", monto: 1_200_000, aplicadoA: "Intereses de mora, Cuota 1, Cuota 2", estado: "vigente", fecha: "2024-12-11", creadoPor: "cartera-c", planVersionId: null });
    const docs = await db.select().from(documento).where(eq(documento.pagoId, r.pagoId));
    expect(docs).toEqual([expect.objectContaining({ tipo: "recibo", numero: "RC-2003", anulado: false })]);
    const b = await db.select().from(bitacora).where(eq(bitacora.accion, "registrarPago"));
    expect(b).toEqual([expect.objectContaining({ entidad: "pago", entidadId: r.pagoId, usuarioId: "cartera-c" })]);
  });

  it("pago solo de mora (menor que la mora causada) → tipo cuota, no inicial", async () => {
    const { db, ventaId } = await montar();
    const r = await registrarPago(db, cartera, { ...pagoBase(ventaId, "2024-12-11"), monto: 10_000, claveIdempotencia: uuid() });
    const [p] = await db.select().from(pago).where(eq(pago.id, r.pagoId));
    expect(p.tipo).toBe("cuota");
    expect(p.aplicadoA).toContain("Intereses de mora");
    const aps = await db.select().from(aplicacion).where(eq(aplicacion.pagoId, r.pagoId));
    expect(aps.map((a) => [a.cuotaEtiqueta, a.concepto, a.valor])).toEqual([["1", "mora", 10_000]]);
  });

  it("doble clic: misma clave → un solo pago y un solo recibo", async () => {
    const { db, ventaId } = await montar();
    const pagosAntes = (await db.select().from(pago).where(eq(pago.ventaId, ventaId))).length;
    const k = uuid();
    const a = await registrarPago(db, cartera, { ...pagoBase(ventaId), claveIdempotencia: k });
    const b = await registrarPago(db, cartera, { ...pagoBase(ventaId), claveIdempotencia: k });
    expect(b).toEqual(a);
    expect(await db.select().from(pago).where(eq(pago.ventaId, ventaId))).toHaveLength(pagosAntes + 1);
    expect(await siguienteRecibo(db)).toBe(2004);
  });

  it("pago mayor que el saldo total → error y no escribe nada", async () => {
    const { db, ventaId } = await montar();
    const pagosAntes = (await db.select().from(pago)).length;
    const recAntes = await siguienteRecibo(db);
    const err = await registrarPago(db, cartera, { ...pagoBase(ventaId), monto: 100_000_000, claveIdempotencia: uuid() }).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ErrorNegocio);
    expect((err as Error).message).toMatch(/^El pago supera lo que se debe \(.+\)\. Registre el excedente como abono extra\.$/);
    expect(await db.select().from(pago)).toHaveLength(pagosAntes);
    expect(await siguienteRecibo(db)).toBe(recAntes);
  });

  it("fecha futura → error; monto <= 0 → error", async () => {
    const { db, ventaId } = await montar();
    await expect(
      registrarPago(db, cartera, { ...pagoBase(ventaId), fecha: "2024-11-12", hoy: "2024-11-11", claveIdempotencia: uuid() }),
    ).rejects.toThrow("La fecha del pago no puede ser futura");
    await expect(registrarPago(db, cartera, { ...pagoBase(ventaId), monto: 0, claveIdempotencia: uuid() })).rejects.toThrow(/Datos inválidos/);
    await expect(registrarPago(db, cartera, { ...pagoBase(ventaId), monto: -5, claveIdempotencia: uuid() })).rejects.toThrow(/Datos inválidos/);
  });

  it("venta inexistente → NoEncontrado; venta anulada → ErrorNegocio", async () => {
    const { db, ventaId } = await montar();
    await expect(registrarPago(db, cartera, { ...pagoBase(uuid()), claveIdempotencia: uuid() })).rejects.toBeInstanceOf(NoEncontrado);
    await db.update(venta).set({ estado: "anulada" }).where(eq(venta.id, ventaId));
    await expect(registrarPago(db, cartera, { ...pagoBase(ventaId), claveIdempotencia: uuid() })).rejects.toThrow(ErrorNegocio);
  });

  it("pagar todo lo que falta deja la venta pagada; reversarlo la devuelve a activa", async () => {
    const { db, ventaId } = await montar();
    const falta = (await cuotasVenta(db, ventaId)).reduce((s, c) => s + c.valor - c.pagado, 0);
    const r = await registrarPago(db, cartera, { ...pagoBase(ventaId, FIRMA), monto: falta, claveIdempotencia: uuid() });
    expect((await db.select().from(venta).where(eq(venta.id, ventaId)))[0].estado).toBe("pagada");
    await reversarPago(db, gerente, { pagoId: r.pagoId, motivo: "Error de digitación", hoy: FIRMA });
    expect((await db.select().from(venta).where(eq(venta.id, ventaId)))[0].estado).toBe("activa");
  });
});

describe("reversarPago", () => {
  it("reversar deja el resumen igual que antes del pago aunque haya un pago posterior", async () => {
    const { db, ventaId } = await montar();
    const antes = resumen(await cuotasVenta(db, ventaId), "2024-12-11");
    const a = await registrarPago(db, cartera, { ...pagoBase(ventaId), claveIdempotencia: uuid() });
    const b = await registrarPago(db, cartera, { ...pagoBase(ventaId, "2024-12-11"), monto: 500_000, claveIdempotencia: uuid() });
    const recAntes = await siguienteRecibo(db);
    await reversarPago(db, gerente, { pagoId: a.pagoId, motivo: "Cheque devuelto", hoy: "2024-12-11" });

    const despues = resumen(await cuotasVenta(db, ventaId), "2024-12-11");
    expect(despues.totalPagado).toBe(antes.totalPagado + 500_000);
    expect(await siguienteRecibo(db)).toBe(recAntes); // el reverso no consume consecutivo

    const [orig] = await db.select().from(pago).where(eq(pago.id, a.pagoId));
    expect(orig.estado).toBe("reversado");
    const [docA] = await db.select().from(documento).where(eq(documento.pagoId, a.pagoId));
    expect(docA.anulado).toBe(true);
    const [docB] = await db.select().from(documento).where(eq(documento.pagoId, b.pagoId));
    expect(docB.anulado).toBe(false);

    const [rev] = await db.select().from(pago).where(eq(pago.reversaDe, a.pagoId));
    expect(rev).toMatchObject({ tipo: "reverso", monto: CUOTA, recibo: `${a.recibo}-R`, fecha: "2024-12-11", estado: "vigente", aplicadoA: `Reverso de ${a.recibo}: Cheque devuelto`, creadoPor: "gerente-g" });
    const apsA = await db.select().from(aplicacion).where(eq(aplicacion.pagoId, a.pagoId));
    const apsR = await db.select().from(aplicacion).where(eq(aplicacion.pagoId, rev.id));
    expect(apsR.map((x) => [x.cuotaEtiqueta, x.concepto, x.valor])).toEqual(apsA.map((x) => [x.cuotaEtiqueta, x.concepto, -x.valor]));
    expect(await db.select().from(bitacora).where(and(eq(bitacora.accion, "reversarPago"), eq(bitacora.entidad, "pago")))).toHaveLength(1);
  });

  it("no se puede reversar un pago ya reversado ni un reverso; pago inexistente → NoEncontrado", async () => {
    const { db, ventaId } = await montar();
    const a = await registrarPago(db, cartera, { ...pagoBase(ventaId), claveIdempotencia: uuid() });
    await reversarPago(db, gerente, { pagoId: a.pagoId, motivo: "x", hoy: "2024-11-11" });
    await expect(reversarPago(db, gerente, { pagoId: a.pagoId, motivo: "x", hoy: "2024-11-11" })).rejects.toThrow("Este pago ya fue reversado");
    const [rev] = await db.select().from(pago).where(eq(pago.reversaDe, a.pagoId));
    await expect(reversarPago(db, gerente, { pagoId: rev.id, motivo: "x", hoy: "2024-11-11" })).rejects.toThrow("Un reverso no se puede reversar");
    await expect(reversarPago(db, gerente, { pagoId: uuid(), motivo: "x", hoy: "2024-11-11" })).rejects.toBeInstanceOf(NoEncontrado);
    await expect(reversarPago(db, gerente, { pagoId: a.pagoId, motivo: "  ", hoy: "2024-11-11" })).rejects.toThrow(/Datos inválidos/);
  });
});

describe("registrarAbonoExtra", () => {
  it("abono extra 5.000.000 acorta el plazo y mantiene la cuota", async () => {
    const { db, ventaId } = await montar();
    const r = await registrarAbonoExtra(db, cartera, { ...pagoBase(ventaId), monto: 5_000_000, claveIdempotencia: uuid() });
    expect(r.recibo).toBe("RC-2003");

    const { version, filas } = await planVigente(db, ventaId);
    const plan = filas.filter((f) => f.tipo === "cuota");
    expect(plan.length).toBeLessThan(72);
    expect(filas.filter((f) => f.tipo === "inicial")).toHaveLength(1);
    expect(plan[0]).toMatchObject({ etiqueta: "1", abonoExtra: 5_000_000, valor: CUOTA + 5_000_000 });
    expect(plan[1].valor).toBe(CUOTA);
    expect(version).toMatchObject({
      version: 2, motivo: "abono_extra", plazo: plan.length, cuotaFija: CUOTA, tasaMensual: 0.017, montoBase: 47_000_000, fechaDesembolso: FIRMA, creadoPor: "cartera-c",
      descripcion: `Abono extra a capital de $${(5_000_000).toLocaleString("es-CO")} en la cuota 1: la cuota se mantiene y el plazo baja de 72 a ${plan.length} cuotas`,
    });

    const [p] = await db.select().from(pago).where(eq(pago.id, r.pagoId));
    expect(p).toMatchObject({ tipo: "abono_extra", monto: 5_000_000, aplicadoA: "Abono extra en cuota 1", planVersionId: version.id });
    const aps = await db.select().from(aplicacion).where(eq(aplicacion.pagoId, r.pagoId));
    expect(aps.map((a) => [a.cuotaEtiqueta, a.concepto, a.valor])).toEqual([["1", "abono_extra", 5_000_000]]);
    const c1 = (await cuotasVenta(db, ventaId)).find((c) => c.etiqueta === "1")!;
    expect(c1.pagado).toBe(5_000_000);
    expect(await db.select().from(documento).where(eq(documento.pagoId, r.pagoId))).toHaveLength(1);
    expect(await db.select().from(bitacora).where(eq(bitacora.accion, "registrarAbonoExtra"))).toHaveLength(1);
  });

  it("abono mayor que el saldo de capital → error sin escribir", async () => {
    const { db, ventaId } = await montar();
    const versiones = (await db.select().from(planVersion)).length;
    await expect(
      registrarAbonoExtra(db, cartera, { ...pagoBase(ventaId), monto: 60_000_000, claveIdempotencia: uuid() }),
    ).rejects.toThrow("El abono extra supera el saldo de capital");
    expect(await db.select().from(planVersion)).toHaveLength(versiones);
    expect(await siguienteRecibo(db)).toBe(2003);
  });

  it("reversar abono extra vigente restaura el plan anterior; con versión posterior → error", async () => {
    const { db, ventaId } = await montar();
    const v1 = await planVigente(db, ventaId);
    const a = await registrarAbonoExtra(db, cartera, { ...pagoBase(ventaId), monto: 5_000_000, claveIdempotencia: uuid() });
    await reversarPago(db, gerente, { pagoId: a.pagoId, motivo: "Consignación rechazada", hoy: "2024-11-11" });
    const v3 = await planVigente(db, ventaId);
    expect(v3.version).toMatchObject({ version: 3, motivo: "reverso", descripcion: `Reverso del abono extra ${a.recibo}`, plazo: 72, cuotaFija: CUOTA });
    expect(v3.filas).toEqual(v1.filas);
    expect((await cuotasVenta(db, ventaId)).find((c) => c.etiqueta === "1")!.pagado).toBe(0);

    const b = await registrarAbonoExtra(db, cartera, { ...pagoBase(ventaId), monto: 1_000_000, claveIdempotencia: uuid() });
    await registrarAbonoExtra(db, cartera, { ...pagoBase(ventaId), monto: 2_000_000, claveIdempotencia: uuid() });
    await expect(reversarPago(db, gerente, { pagoId: b.pagoId, motivo: "x", hoy: "2024-11-11" })).rejects.toThrow(
      "Este abono extra ya tiene cambios posteriores al plan; corríjalo con una refinanciación",
    );
    const [pb] = await db.select().from(pago).where(eq(pago.id, b.pagoId));
    expect(pb.estado).toBe("vigente");
  });

  it("misma clave → devuelve el abono existente sin crear otra versión", async () => {
    const { db, ventaId } = await montar();
    const k = uuid();
    const a = await registrarAbonoExtra(db, cartera, { ...pagoBase(ventaId), monto: 5_000_000, claveIdempotencia: k });
    const b = await registrarAbonoExtra(db, cartera, { ...pagoBase(ventaId), monto: 5_000_000, claveIdempotencia: k });
    expect(b).toEqual(a);
    expect(await db.select().from(planVersion)).toHaveLength(2);
  });
});

describe("permisos", () => {
  it("asesor no puede registrar pagos; cartera no puede reversar", async () => {
    const { db, ventaId } = await montar();
    await expect(registrarPago(db, asesor, { ...pagoBase(ventaId), claveIdempotencia: uuid() })).rejects.toBeInstanceOf(SinPermiso);
    await expect(registrarAbonoExtra(db, asesor, { ...pagoBase(ventaId), monto: 1_000_000, claveIdempotencia: uuid() })).rejects.toBeInstanceOf(SinPermiso);
    const a = await registrarPago(db, cartera, { ...pagoBase(ventaId), claveIdempotencia: uuid() });
    await expect(reversarPago(db, cartera, { pagoId: a.pagoId, motivo: "x", hoy: "2024-11-11" })).rejects.toBeInstanceOf(SinPermiso);
  });
});

describe("medios de pago", () => {
  it("pago mixto: 500.000 en efectivo + 636.707 por transferencia → dos filas en pago_medio y medio 'mixto'", async () => {
    const { db, ventaId } = await montar();
    const r = await registrarPago(db, cartera, {
      ventaId, monto: CUOTA, fecha: "2024-11-11", hoy: "2024-11-11", claveIdempotencia: uuid(),
      medios: [{ medio: "efectivo", monto: 500_000 }, { medio: "transferencia", monto: 636_707, referencia: "Davivienda 123" }],
    });
    const [p] = await db.select().from(pago).where(eq(pago.id, r.pagoId));
    expect(p.medio).toBe("mixto");
    const filas = await db.select().from(pagoMedio).where(eq(pagoMedio.pagoId, r.pagoId));
    expect(filas.map((f) => [f.medio, f.monto, f.referencia]).sort()).toEqual([["efectivo", 500_000, null], ["transferencia", 636_707, "Davivienda 123"]]);
  });

  it("un mixto cuyas partes no suman el total → error y no escribe nada", async () => {
    const { db, ventaId } = await montar();
    const antes = await db.select().from(pago);
    await expect(registrarPago(db, cartera, {
      ventaId, monto: CUOTA, fecha: "2024-11-11", hoy: "2024-11-11", claveIdempotencia: uuid(),
      medios: [{ medio: "efectivo", monto: 500_000 }, { medio: "transferencia", monto: 600_000 }],
    })).rejects.toThrow(/Las partes del pago deben sumar \$\s1\.136\.707/);
    expect(await db.select().from(pago)).toHaveLength(antes.length);
  });

  it("el mixto es efectivo más transferencia o consignación: dos del mismo medio → error", async () => {
    const { db, ventaId } = await montar();
    await expect(registrarPago(db, cartera, {
      ventaId, monto: CUOTA, fecha: "2024-11-11", hoy: "2024-11-11", claveIdempotencia: uuid(),
      medios: [{ medio: "transferencia", monto: 500_000 }, { medio: "transferencia", monto: 636_707 }],
    })).rejects.toThrow("Un pago mixto es efectivo más transferencia o consignación");
  });

  it("pago de un solo medio, la venta nueva y el reverso también dejan su fila en pago_medio", async () => {
    const { db, ventaId } = await montar();
    const iniciales = await db.select({ id: pago.id, monto: pago.monto, medio: pago.medio }).from(pago).where(eq(pago.ventaId, ventaId));
    for (const p of iniciales) {
      expect(await db.select({ medio: pagoMedio.medio, monto: pagoMedio.monto }).from(pagoMedio).where(eq(pagoMedio.pagoId, p.id))).toEqual([{ medio: p.medio, monto: p.monto }]);
    }
    const a = await registrarPago(db, cartera, { ...pagoBase(ventaId), medio: "consignacion", claveIdempotencia: uuid() });
    expect(await db.select({ medio: pagoMedio.medio }).from(pagoMedio).where(eq(pagoMedio.pagoId, a.pagoId))).toEqual([{ medio: "consignacion" }]);
    const m = await registrarPago(db, cartera, {
      ventaId, monto: 600_000, fecha: "2024-11-11", hoy: "2024-11-11", claveIdempotencia: uuid(),
      medios: [{ medio: "efectivo", monto: 100_000 }, { medio: "consignacion", monto: 500_000 }],
    });
    await reversarPago(db, gerente, { pagoId: m.pagoId, motivo: "x", hoy: "2024-11-11" });
    const [rev] = await db.select().from(pago).where(eq(pago.reversaDe, m.pagoId));
    expect(rev.medio).toBe("mixto");
    const medRev = await db.select({ medio: pagoMedio.medio, monto: pagoMedio.monto }).from(pagoMedio).where(eq(pagoMedio.pagoId, rev.id));
    expect(medRev.sort((x, y) => x.monto - y.monto)).toEqual([{ medio: "efectivo", monto: 100_000 }, { medio: "consignacion", monto: 500_000 }]);
  });
});
