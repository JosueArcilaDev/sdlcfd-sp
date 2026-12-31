import { randomUUID as uuid } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { montarVentaR16 } from "../db/fixtures";
import { bitacora, documento, venta } from "../db/schema";
import type { Almacen } from "../server/almacen";
import { ErrorNegocio, NoEncontrado, SinPermiso, type Actor } from "./comun";
import { registrarPago } from "./pagos";
import { confirmarSubida, guardarSubidaLocal, pedirSubida, TAMANO_MAX_SUBIDA } from "./subidas";
import { cargarVenta } from "./lectura";
import { crearVenta } from "./ventas";

const asesor: Actor = { usuarioId: "asesor-a", rol: "asesor" };
const otroAsesor: Actor = { usuarioId: "asesor-b", rol: "asesor" };
const cartera: Actor = { usuarioId: "cartera-1", rol: "cartera" };
const gerencia: Actor = { usuarioId: "gerencia-1", rol: "gerencia" };

/** Almacén en memoria; `firma` decide si hay URL firmada (R2) o no (disco). */
function memoria(firma = true): Almacen & { m: Map<string, Uint8Array> } {
  const m = new Map<string, Uint8Array>();
  return {
    m,
    put: async (k, d) => void m.set(k, d),
    get: async (k) => m.get(k) ?? null,
    urlSubida: async (k) => (firma ? `https://r2.test/${k}` : null),
    tamano: async (k) => m.get(k)?.length ?? null,
  };
}

const pdf = (n = 1000) => new Uint8Array(n).fill(37);

async function escenario() {
  const { db, ventaR16 } = await montarVentaR16();
  const { ventaId } = await crearVenta(db, asesor, { ...ventaR16, hoy: "2024-10-11", claveIdempotencia: uuid() });
  const [v] = await db.select({ codigo: venta.codigo }).from(venta).where(eq(venta.id, ventaId));
  return { db, ventaId, codigo: v.codigo };
}
const promesa = (ventaId: string, extra: Partial<{ nombre: string; mime: string; tamano: number }> = {}) => ({
  ventaId, tipo: "promesa_firmada" as const, nombre: "firmada.pdf", mime: "application/pdf", tamano: 1000, ...extra,
});

describe("pedirSubida", () => {
  it("crea el documento pendiente con su número, clave y URL firmada", async () => {
    const { db, ventaId, codigo } = await escenario();
    const a = memoria();
    const r = await pedirSubida(db, cartera, a, promesa(ventaId));
    const [d] = await db.select().from(documento).where(eq(documento.id, r.documentoId));
    expect(d).toMatchObject({ tipo: "promesa_firmada", origen: "subido", numero: `${codigo}-FIRMADA-1`, mime: "application/pdf", tamano: 1000, subidoPor: "cartera-1", nombreArchivo: "firmada.pdf" });
    expect(d.r2Key).toBe(`subidos/${ventaId}/promesa_firmada/${d.id}.pdf`);
    expect(d.generadoAt).toBeNull();
    expect(r.url).toBe(`https://r2.test/${d.r2Key}`);
    const r2 = await pedirSubida(db, cartera, a, promesa(ventaId));
    const [d2] = await db.select().from(documento).where(eq(documento.id, r2.documentoId));
    expect(d2.numero).toBe(`${codigo}-FIRMADA-2`);
  });

  it("sin URL firmada (disco) usa la ruta local", async () => {
    const { db, ventaId } = await escenario();
    const r = await pedirSubida(db, cartera, memoria(false), promesa(ventaId));
    expect(r.url).toBe(`/api/subidas/${r.documentoId}`);
  });

  it("el voucher exige un pago de esa venta y se numera con el recibo", async () => {
    const { db, ventaId } = await escenario();
    const otra = await escenario();
    const a = memoria();
    const base = { ventaId, tipo: "soporte_pago" as const, nombre: "voucher.jpg", mime: "image/jpeg", tamano: 500 };
    await expect(pedirSubida(db, cartera, a, base)).rejects.toThrow(ErrorNegocio);
    const pagoOtra = await registrarPago(otra.db, cartera, { ventaId: otra.ventaId, monto: 100_000, fecha: "2024-11-11", medio: "transferencia", hoy: "2024-11-11", claveIdempotencia: uuid() });
    await expect(pedirSubida(db, cartera, a, { ...base, pagoId: pagoOtra.pagoId })).rejects.toThrow(ErrorNegocio);
    const pago = await registrarPago(db, cartera, { ventaId, monto: 100_000, fecha: "2024-11-11", medio: "transferencia", hoy: "2024-11-11", claveIdempotencia: uuid() });
    const r = await pedirSubida(db, cartera, a, { ...base, pagoId: pago.pagoId });
    const [d] = await db.select().from(documento).where(eq(documento.id, r.documentoId));
    expect(d.numero).toBe(`${pago.recibo}-V1`);
    expect(d.pagoId).toBe(pago.pagoId);
    expect(d.r2Key).toMatch(/\.jpg$/);
  });

  it("rechaza tipos de archivo y tamaños no permitidos", async () => {
    const { db, ventaId } = await escenario();
    await expect(pedirSubida(db, cartera, memoria(), promesa(ventaId, { mime: "text/plain" }))).rejects.toThrow(ErrorNegocio);
    await expect(pedirSubida(db, cartera, memoria(), promesa(ventaId, { tamano: TAMANO_MAX_SUBIDA + 1 }))).rejects.toThrow(ErrorNegocio);
    await expect(pedirSubida(db, cartera, memoria(), promesa(ventaId, { tamano: 0 }))).rejects.toThrow(ErrorNegocio);
  });

  it("respeta permisos y acceso a la venta", async () => {
    const { db, ventaId } = await escenario();
    await expect(pedirSubida(db, asesor, memoria(), promesa(ventaId))).rejects.toThrow(SinPermiso);
    await expect(pedirSubida(db, otroAsesor, memoria(), { ...promesa(ventaId), tipo: "soporte_pago" })).rejects.toThrow();
    await expect(pedirSubida(db, gerencia, memoria(), promesa(uuid()))).rejects.toThrow(NoEncontrado);
  });
});

describe("confirmarSubida", () => {
  it("falla si el archivo no llegó o llegó con otro tamaño", async () => {
    const { db, ventaId } = await escenario();
    const a = memoria();
    const r = await pedirSubida(db, cartera, a, promesa(ventaId));
    await expect(confirmarSubida(db, cartera, a, r.documentoId)).rejects.toThrow("El archivo no llegó");
    const [d] = await db.select().from(documento).where(eq(documento.id, r.documentoId));
    a.m.set(d.r2Key!, pdf(999));
    await expect(confirmarSubida(db, cartera, a, r.documentoId)).rejects.toThrow(ErrorNegocio);
    const [sigue] = await db.select().from(documento).where(eq(documento.id, r.documentoId));
    expect(sigue.generadoAt).toBeNull();
  });

  it("guarda sha256 y fecha, deja bitácora y anula la promesa firmada anterior", async () => {
    const { db, ventaId } = await escenario();
    const a = memoria();
    const subir = async () => {
      const r = await pedirSubida(db, cartera, a, promesa(ventaId));
      const [d] = await db.select().from(documento).where(eq(documento.id, r.documentoId));
      a.m.set(d.r2Key!, pdf());
      await confirmarSubida(db, cartera, a, r.documentoId);
      return r.documentoId;
    };
    const primero = await subir();
    const [d1] = await db.select().from(documento).where(eq(documento.id, primero));
    expect(d1.sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(d1.generadoAt).not.toBeNull();
    expect(d1.anulado).toBe(false);
    const log = await db.select().from(bitacora).where(and(eq(bitacora.accion, "subirDocumento"), eq(bitacora.entidadId, primero)));
    expect(log).toHaveLength(1);
    const segundo = await subir();
    const [antes] = await db.select().from(documento).where(eq(documento.id, primero));
    const [nuevo] = await db.select().from(documento).where(eq(documento.id, segundo));
    expect(antes.anulado).toBe(true);
    expect(nuevo.anulado).toBe(false);
  });

  it("solo quien pidió la subida la puede confirmar", async () => {
    const { db, ventaId } = await escenario();
    const a = memoria();
    const r = await pedirSubida(db, cartera, a, promesa(ventaId));
    await expect(confirmarSubida(db, gerencia, a, r.documentoId)).rejects.toThrow(NoEncontrado);
    await expect(confirmarSubida(db, cartera, a, "no-es-uuid")).rejects.toThrow(NoEncontrado);
  });
});

describe("guardarSubidaLocal", () => {
  it("guarda los bytes en la clave del documento y deja confirmar", async () => {
    const { db, ventaId } = await escenario();
    const a = memoria(false);
    const r = await pedirSubida(db, cartera, a, promesa(ventaId));
    await expect(guardarSubidaLocal(db, gerencia, a, r.documentoId, pdf())).rejects.toThrow(NoEncontrado);
    await guardarSubidaLocal(db, cartera, a, r.documentoId, pdf());
    await confirmarSubida(db, cartera, a, r.documentoId);
    const [d] = await db.select().from(documento).where(eq(documento.id, r.documentoId));
    expect(d.generadoAt).not.toBeNull();
  });

  it("no acepta más de lo declarado ni una subida ya confirmada", async () => {
    const { db, ventaId } = await escenario();
    const a = memoria(false);
    const r = await pedirSubida(db, cartera, a, promesa(ventaId));
    await expect(guardarSubidaLocal(db, cartera, a, r.documentoId, pdf(1001))).rejects.toThrow(ErrorNegocio);
    await guardarSubidaLocal(db, cartera, a, r.documentoId, pdf());
    await confirmarSubida(db, cartera, a, r.documentoId);
    await expect(guardarSubidaLocal(db, cartera, a, r.documentoId, pdf())).rejects.toThrow(NoEncontrado);
  });
});

describe("vouchers y promesa firmada en la lectura", () => {
  const subirA = async (db: Awaited<ReturnType<typeof escenario>>["db"], a: ReturnType<typeof memoria>, input: Parameters<typeof pedirSubida>[3]) => {
    const r = await pedirSubida(db, cartera, a, input);
    await a.put(`subidos/${input.ventaId}/${input.tipo}/${r.documentoId}.pdf`, pdf(), "application/pdf");
    await confirmarSubida(db, cartera, a, r.documentoId);
    return r.documentoId;
  };

  it("el pago trae su desglose, sus cuotas y el voucher vigente; uno nuevo anula el anterior", async () => {
    const { db, ventaId } = await escenario();
    const a = memoria();
    const { pagoId } = await registrarPago(db, cartera, {
      ventaId, monto: 1_136_707, fecha: "2024-11-11", hoy: "2024-11-11", claveIdempotencia: uuid(),
      medios: [{ medio: "efectivo", monto: 500_000 }, { medio: "transferencia", monto: 636_707 }],
    });
    const voucher = { ventaId, tipo: "soporte_pago" as const, pagoId, nombre: "v.pdf", mime: "application/pdf", tamano: 1000 };

    // Pendiente (sin confirmar): todavía no cuenta.
    await pedirSubida(db, cartera, a, voucher);
    let p = (await cargarVenta(db, cartera, ventaId)).pagos.find((x) => x.id === pagoId)!;
    expect(p).toMatchObject({ medio: "mixto", medios: [{ medio: "efectivo", monto: 500_000 }, { medio: "transferencia", monto: 636_707 }], cuotas: ["1"] });
    expect(p.voucherId).toBeUndefined();
    // El documentoId del pago sigue siendo el recibo, no el voucher.
    const [recibo] = await db.select({ id: documento.id }).from(documento).where(and(eq(documento.pagoId, pagoId), eq(documento.tipo, "recibo")));
    expect(p.documentoId).toBe(recibo.id);

    const v1 = await subirA(db, a, voucher);
    expect((await cargarVenta(db, cartera, ventaId)).pagos.find((x) => x.id === pagoId)!.voucherId).toBe(v1);
    const v2 = await subirA(db, a, voucher);
    p = (await cargarVenta(db, cartera, ventaId)).pagos.find((x) => x.id === pagoId)!;
    expect(p.voucherId).toBe(v2);
    expect((await db.select().from(documento).where(eq(documento.id, v1)))[0].anulado).toBe(true);
  });

  it("la venta trae la promesa firmada escaneada vigente", async () => {
    const { db, ventaId } = await escenario();
    const a = memoria();
    expect((await cargarVenta(db, cartera, ventaId)).promesaFirmadaId).toBeUndefined();
    await subirA(db, a, promesa(ventaId));
    const d2 = await subirA(db, a, promesa(ventaId));
    const v = await cargarVenta(db, cartera, ventaId);
    expect(v.promesaFirmadaId).toBe(d2);
    // La promesa generada sigue siendo documentoId.
    const [gen] = await db.select({ id: documento.id }).from(documento).where(and(eq(documento.ventaId, ventaId), eq(documento.tipo, "promesa")));
    expect(v.documentoId).toBe(gen.id);
  });
});
