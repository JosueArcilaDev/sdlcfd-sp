import { randomUUID as uuid } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { cliente, empresa, lote } from "../db/schema";
import { clienteMin, loteMin, montarVentaR16 } from "../db/fixtures";
import { resumen } from "../lib/finance";
import { EMPRESA } from "../config/empresa";
import { crearCliente, separarLote } from "./catalogo";
import { NoEncontrado, type Actor } from "./comun";
import { cargarDatos, cargarVenta } from "./lectura";
import { registrarAbonoExtra, reversarPago } from "./pagos";
import { cuotasVenta } from "./plan";
import { crearVenta } from "./ventas";

const asesorA: Actor = { usuarioId: "asesor-a", rol: "asesor", nombre: "Ana Asesora" };
const asesorB: Actor = { usuarioId: "asesor-b", rol: "asesor" };
const cartera: Actor = { usuarioId: "cartera-c", rol: "cartera" };
const gerente: Actor = { usuarioId: "gerente-g", rol: "gerencia" };
const FIRMA = "2024-10-11";
const HOY = "2024-12-01";
vi.setConfig({ testTimeout: 30_000 });

async function montar() {
  const m = await montarVentaR16();
  await m.db.insert(empresa).values(EMPRESA);
  const [l2] = await m.db
    .insert(lote)
    .values({ ...loteMin, proyectoId: m.proyectoId, codigo: "R-17", manzana: "R", numero: 17, precio: 62_000_000 })
    .returning({ id: lote.id });
  await m.db.insert(lote).values({ ...loteMin, proyectoId: m.proyectoId, codigo: "G-01" });
  await m.db.insert(lote).values({ ...loteMin, proyectoId: m.proyectoId, codigo: "G-02", numero: 2, bloqueado: true });
  const [c2] = await m.db.insert(cliente).values({ ...clienteMin, documento: "2000002", nombre: "Beto" }).returning({ id: cliente.id });
  const { ventaId: ventaA } = await crearVenta(m.db, asesorA, { ...m.ventaR16, hoy: FIRMA, claveIdempotencia: uuid() });
  const { ventaId: ventaB } = await crearVenta(m.db, asesorB, {
    ...m.ventaR16, clienteId: c2.id, loteIds: ["R-17"], hoy: FIRMA, claveIdempotencia: uuid(),
  });
  return { ...m, ventaA, ventaB, loteB: l2.id, clienteB: c2.id };
}

describe("cargarDatos", () => {
  it("el asesor solo recibe sus ventas; gerencia recibe todas", async () => {
    const m = await montar();
    const a = await cargarDatos(m.db, asesorA, m.proyectoId, HOY);
    expect(a.ventas.map((v) => v.id)).toEqual([m.ventaA]);
    expect(a.clientes.map((c) => c.id)).toEqual([m.clienteId]);
    const g = await cargarDatos(m.db, gerente, m.proyectoId, HOY);
    expect(g.ventas).toHaveLength(2);
    expect(g.clientes).toHaveLength(2);
    expect(a.usuario).toEqual({ id: "asesor-a", nombre: "Ana Asesora", rol: "asesor" });
    expect(g.usuario.nombre).toBe("");
    expect(a.hoy).toBe(HOY);
    expect(a.proyectos).toEqual([{ id: m.proyectoId, nombre: a.proyecto.nombre }]);
    expect(a.proyecto.id).toBe(m.proyectoId);
  });

  it("los lotes usan el código como id y traen el estado calculado para todos", async () => {
    const m = await montar();
    const a = await cargarDatos(m.db, asesorA, m.proyectoId, HOY);
    const estado = Object.fromEntries(a.lotes.map((l) => [l.id, l.estado]));
    expect(estado).toEqual({ "R-16": "vendido", "R-17": "vendido", "G-01": "disponible", "G-02": "bloqueado" });
    expect(a.ventas[0].loteIds).toEqual(["R-16"]);
  });

  it("el asesor ve los clientes que creó y los de sus separaciones", async () => {
    const m = await montar();
    const { id } = await crearCliente(m.db, asesorA, {
      nombre: "Nuevo", genero: "M", documento: "9999", expedida: "Cali", estadoCivil: "Soltero",
      direccion: "x", telefono: "", celular: "", email: "", ciudad: "Tuluá",
    });
    const a = await cargarDatos(m.db, asesorA, m.proyectoId, HOY);
    expect(a.clientes.map((c) => c.id).sort()).toEqual([m.clienteId, id].sort());
    const b = await cargarDatos(m.db, asesorB, m.proyectoId, HOY);
    expect(b.clientes.map((c) => c.id)).not.toContain(id);
  });

  it("las separaciones activas llegan a todos; las ajenas sin clienteId para el asesor", async () => {
    const m = await montar();
    await separarLote(m.db, asesorB, { proyectoId: m.proyectoId, codigo: "G-01", clienteId: m.clienteB, valor: 1_000_000, hoy: HOY });
    const a = await cargarDatos(m.db, asesorA, m.proyectoId, HOY);
    expect(a.separaciones).toEqual([expect.objectContaining({ loteId: "G-01", clienteId: "", valor: 1_000_000 })]);
    expect(a.lotes.find((l) => l.id === "G-01")!.estado).toBe("separado");
    const b = await cargarDatos(m.db, asesorB, m.proyectoId, HOY);
    expect(b.separaciones[0].clienteId).toBe(m.clienteB);
    expect(b.clientes.map((c) => c.id)).toContain(m.clienteB);
  });

  it("proyecto inexistente → NoEncontrado", async () => {
    const m = await montar();
    await expect(cargarDatos(m.db, gerente, uuid(), HOY)).rejects.toBeInstanceOf(NoEncontrado);
  });

  it("sin fila de empresa → ErrorNegocio 'Empresa no configurada'", async () => {
    const m = await montarVentaR16();
    await expect(cargarDatos(m.db, gerente, m.proyectoId, HOY)).rejects.toThrow("Empresa no configurada");
  });

  it("el resumen del snapshot coincide con el de cuotasVenta", async () => {
    const m = await montar();
    const g = await cargarDatos(m.db, gerente, m.proyectoId, HOY);
    const v = g.ventas.find((x) => x.id === m.ventaA)!;
    expect(resumen([...v.iniciales, ...v.plan], HOY, 0.02)).toEqual(resumen(await cuotasVenta(m.db, m.ventaA), HOY, 0.02));
    expect(v).toMatchObject({ codigo: "PCV-0001", precio: 62_000_000, modelo: "credito", plazo: 72, gastosAdmin: 100_000 });
    expect(v.plan).toHaveLength(72);
    expect(v.pagos.map((p) => p.tipo)).toEqual(["gastos_admin", "inicial"]);
    expect(v.pagos.every((p) => p.documentoId && p.estado === "vigente")).toBe(true);
    expect(v.eventos).toEqual([{ fecha: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/), tipo: "venta", descripcion: "Promesa de compraventa firmada" }]);
  });

  it("abono extra y reverso generan eventos y pagos con su estado", async () => {
    const m = await montar();
    const r = await registrarAbonoExtra(m.db, cartera, { ventaId: m.ventaA, monto: 5_000_000, fecha: "2024-10-20", medio: "efectivo", hoy: "2024-10-20", claveIdempotencia: uuid() });
    let v = (await cargarDatos(m.db, gerente, m.proyectoId, HOY)).ventas.find((x) => x.id === m.ventaA)!;
    expect(v.eventos.map((e) => e.tipo)).toEqual(["venta", "abono_extra"]);
    expect(v.eventos[0].planAnterior).toBeUndefined();
    expect(v.eventos[1].planAnterior).toHaveLength(72);
    expect(v.plan.length).toBeLessThan(72);
    const abono = v.pagos.find((p) => p.id === r.pagoId)!;
    expect(abono).toMatchObject({ tipo: "abono_extra", capital: 5_000_000, estado: "vigente" });

    await reversarPago(m.db, gerente, { pagoId: r.pagoId, motivo: "error", hoy: "2024-10-21" });
    v = (await cargarDatos(m.db, gerente, m.proyectoId, HOY)).ventas.find((x) => x.id === m.ventaA)!;
    expect(v.eventos.map((e) => e.tipo)).toEqual(["venta", "abono_extra", "reverso"]);
    expect(v.eventos[2].planAnterior).toBeDefined();
    const rev = v.pagos.find((p) => p.tipo === "reverso")!;
    expect(rev.reversaDe).toBe(r.pagoId);
    expect(v.pagos.find((p) => p.id === r.pagoId)!.estado).toBe("reversado");
    expect(v.pagos.at(-1)!.tipo).toBe("reverso");
  });
});

describe("cargarVenta", () => {
  it("lanza NoEncontrado si la venta no existe o es de otro asesor", async () => {
    const m = await montar();
    await expect(cargarVenta(m.db, asesorA, m.ventaB)).rejects.toBeInstanceOf(NoEncontrado);
    await expect(cargarVenta(m.db, asesorA, uuid())).rejects.toBeInstanceOf(NoEncontrado);
    await expect(cargarVenta(m.db, asesorA, "no-es-uuid")).rejects.toBeInstanceOf(NoEncontrado);
    expect((await cargarVenta(m.db, asesorA, m.ventaA)).id).toBe(m.ventaA);
    expect((await cargarVenta(m.db, gerente, m.ventaB)).id).toBe(m.ventaB);
  });
});
