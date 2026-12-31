import { randomUUID as uuid } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { bitacora, cliente, empresa, lote, user } from "../db/schema";
import { crearDbPrueba } from "../db/test";
import { clienteMin, loteMin, montarVentaR16 } from "../db/fixtures";
import { resumen } from "../lib/finance";
import { EMPRESA } from "../config/empresa";
import { crearCliente, separarLote } from "./catalogo";
import { NoEncontrado, SinPermiso, type Actor } from "./comun";
import { cargarBitacora, cargarDatos, cargarVenta, opcionesBitacora } from "./lectura";
import { registrarAbonoExtra, reversarPago } from "./pagos";
import { cuotasVenta } from "./plan";
import { crearVenta, marcarPromesaFirmada } from "./ventas";
import { asignarManzana, crearEtapa, eliminarEtapa, moverEtapa } from "./etapas";
import { crearProyecto } from "./catalogo";
import { proyectoMin } from "../db/fixtures";
import { SIN_ETAPA, TODAS } from "../lib/etapas";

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
    expect(v.eventos).toEqual([{ fecha: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/), tipo: "venta", descripcion: "Promesa de compraventa registrada" }]);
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

describe("cargarBitacora", () => {
  const contador: Actor = { usuarioId: "conta", rol: "contabilidad" };

  async function conBitacora(n: number) {
    const db = await crearDbPrueba();
    await db.insert(user).values({ id: "u-ger", name: "Gina Gerente", email: "g@x.co", role: "gerencia" });
    const base = Date.parse("2026-11-10T15:00:00Z");
    await db.insert(bitacora).values(
      Array.from({ length: n }, (_, i) => ({
        usuarioId: i % 2 === 0 ? "u-ger" : "sistema",
        accion: i % 2 === 0 ? "editarProyecto" : "crearCliente",
        entidad: i % 2 === 0 ? "proyecto" : "cliente",
        entidadId: `e-${i}`,
        antes: { a: i },
        despues: { a: i + 1 },
        at: new Date(base + i * 3_600_000),
      })),
    );
    return db;
  }

  it("solo gerencia y contabilidad pueden verla", async () => {
    const db = await conBitacora(1);
    await expect(cargarBitacora(db, asesorA, { pagina: 1 })).rejects.toBeInstanceOf(SinPermiso);
    await expect(cargarBitacora(db, cartera, { pagina: 1 })).rejects.toBeInstanceOf(SinPermiso);
    await expect(cargarBitacora(db, contador, { pagina: 1 })).resolves.toBeDefined();
    await expect(cargarBitacora(db, gerente, { pagina: 1 })).resolves.toBeDefined();
  });

  it("pagina de a 50, más reciente primero, con el nombre del usuario", async () => {
    const db = await conBitacora(120);
    const p1 = await cargarBitacora(db, gerente, { pagina: 1 });
    expect(p1).toMatchObject({ total: 120, pagina: 1, totalPaginas: 3 });
    expect(p1.filas).toHaveLength(50);
    expect(p1.filas[0].entidadId).toBe("e-119");
    expect(p1.filas[0].usuarioNombre).toBeNull(); // "sistema" no es un usuario
    expect(p1.filas[1].usuarioNombre).toBe("Gina Gerente");
    const p3 = await cargarBitacora(db, gerente, { pagina: 3 });
    expect(p3.filas).toHaveLength(20);
    expect(p3.filas.at(-1)!.entidadId).toBe("e-0");
  });

  it("filtra por usuario, entidad y rango de fechas (día calendario de Bogotá)", async () => {
    const db = await conBitacora(10);
    expect((await cargarBitacora(db, gerente, { pagina: 1, usuarioId: "u-ger" })).total).toBe(5);
    expect((await cargarBitacora(db, gerente, { pagina: 1, entidad: "cliente" })).total).toBe(5);
    // Registros: 10-nov 10:00 a 10-nov 19:00 (Bogotá, UTC-5) => todos el 10 de noviembre.
    expect((await cargarBitacora(db, gerente, { pagina: 1, desde: "2026-11-10", hasta: "2026-11-10" })).total).toBe(10);
    expect((await cargarBitacora(db, gerente, { pagina: 1, desde: "2026-11-11" })).total).toBe(0);
    expect((await cargarBitacora(db, gerente, { pagina: 1, hasta: "2026-11-09" })).total).toBe(0);
  });

  it("opcionesBitacora lista usuarios y entidades presentes", async () => {
    const db = await conBitacora(4);
    const o = await opcionesBitacora(db, contador);
    expect(o.entidades).toEqual(["cliente", "proyecto"]);
    expect(o.usuarios).toEqual(expect.arrayContaining([{ id: "u-ger", nombre: "Gina Gerente" }, { id: "sistema", nombre: "sistema" }]));
    await expect(opcionesBitacora(db, asesorA)).rejects.toBeInstanceOf(SinPermiso);
  });

  it("una página fuera de rango o inválida cae en la primera", async () => {
    const db = await conBitacora(3);
    expect((await cargarBitacora(db, gerente, { pagina: 0 })).pagina).toBe(1);
    expect((await cargarBitacora(db, gerente, { pagina: 99 })).filas).toHaveLength(0);
  });
});

describe("cargarDatos: etapas", () => {
  async function conEtapas() {
    const m = await montar();
    const { id: e1 } = await crearEtapa(m.db, gerente, m.proyectoId, "Etapa 1");
    const { id: e2 } = await crearEtapa(m.db, gerente, m.proyectoId, "Etapa 2");
    await asignarManzana(m.db, gerente, m.proyectoId, "G", e1);
    return { ...m, e1, e2 };
  }

  it("trae las etapas ordenadas con su número de lotes y la etapa de cada lote", async () => {
    const m = await conEtapas();
    await moverEtapa(m.db, gerente, m.proyectoId, m.e2, "subir");
    const d = await cargarDatos(m.db, gerente, m.proyectoId, HOY);
    expect(d.etapas).toEqual([
      { id: m.e2, nombre: "Etapa 2", orden: 1, lotes: 0 },
      { id: m.e1, nombre: "Etapa 1", orden: 2, lotes: 2 },
    ]);
    const etapaDe = Object.fromEntries(d.lotes.map((l) => [l.id, l.etapaId]));
    expect(etapaDe).toEqual({ "R-16": null, "R-17": null, "G-01": m.e1, "G-02": m.e1 });
    expect(d.etapaSeleccionada).toBe(TODAS);
  });

  it("una etapa pedida del proyecto queda seleccionada", async () => {
    const m = await conEtapas();
    expect((await cargarDatos(m.db, asesorA, m.proyectoId, HOY, m.e1)).etapaSeleccionada).toBe(m.e1);
  });

  it("una etapa eliminada, de otro proyecto o inválida vale TODAS", async () => {
    const m = await conEtapas();
    await eliminarEtapa(m.db, gerente, m.proyectoId, m.e2);
    expect((await cargarDatos(m.db, gerente, m.proyectoId, HOY, m.e2)).etapaSeleccionada).toBe(TODAS);
    const { id: otro } = await crearProyecto(m.db, gerente, { ...proyectoMin, nombre: "Otro", planoSvg: "<svg><path id=\"A-01\" d=\"M0 0\"/></svg>" } as never);
    const { id: ajena } = await crearEtapa(m.db, gerente, otro, "Etapa X");
    expect((await cargarDatos(m.db, gerente, m.proyectoId, HOY, ajena)).etapaSeleccionada).toBe(TODAS);
    expect((await cargarDatos(m.db, gerente, m.proyectoId, HOY, "basura")).etapaSeleccionada).toBe(TODAS);
  });

  it("SIN_ETAPA solo vale si hay lotes sin etapa", async () => {
    const m = await conEtapas();
    expect((await cargarDatos(m.db, gerente, m.proyectoId, HOY, SIN_ETAPA)).etapaSeleccionada).toBe(SIN_ETAPA);
    await asignarManzana(m.db, gerente, m.proyectoId, "R", m.e1);
    expect((await cargarDatos(m.db, gerente, m.proyectoId, HOY, SIN_ETAPA)).etapaSeleccionada).toBe(TODAS);
  });
});

describe("cargarDatos: promesa firmada", () => {
  it("la fecha de firma llega a la UI y agrega el evento 'Promesa firmada'", async () => {
    const m = await montar();
    await marcarPromesaFirmada(m.db, gerente, { ventaId: m.ventaA, firmada: true, fecha: "2024-10-20", hoy: HOY });
    const d = await cargarDatos(m.db, gerente, m.proyectoId, HOY);
    const a = d.ventas.find((v) => v.id === m.ventaA)!;
    const b = d.ventas.find((v) => v.id === m.ventaB)!;
    expect(a.promesaFirmadaEl).toBe("2024-10-20");
    expect(b.promesaFirmadaEl).toBeNull();
    expect(a.eventos).toContainEqual({ fecha: "2024-10-20", tipo: "promesa_firmada", descripcion: "Promesa firmada" });
    expect(a.eventos).toHaveLength(2);
    expect(b.eventos.map((e) => e.tipo)).toEqual(["venta"]);
  });
});

describe("cargarDatos: planes de la venta", () => {
  it("cada versión del plan con su motivo, condiciones e interés pactado", async () => {
    const m = await montar();
    await registrarAbonoExtra(m.db, cartera, { ventaId: m.ventaA, monto: 5_000_000, fecha: "2024-10-20", medio: "efectivo", hoy: "2024-10-20", claveIdempotencia: uuid() });
    const v = (await cargarDatos(m.db, gerente, m.proyectoId, HOY)).ventas.find((x) => x.id === m.ventaA)!;
    expect(v.planes.map((p) => [p.version, p.motivo, p.vigente])).toEqual([[1, "venta", false], [2, "abono_extra", true]]);
    expect(v.planes[0]).toMatchObject({ tasaMensual: 0.017, plazo: 72, montoBase: 47_000_000, fechaDesembolso: FIRMA });
    expect(v.planes[0].interesPactado).toBe(v.eventos[1].planAnterior!.reduce((s, c) => s + c.interes, 0));
    expect(v.planes[1].interesPactado).toBe(v.plan.reduce((s, c) => s + c.interes, 0));
  });
});
