import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { bitacora, lote, proyecto, separacion, venta, ventaLote } from "../db/schema";
import { crearDbPrueba } from "../db/test";
import { gerente, proyectoMin } from "../db/fixtures";
import { ErrorNegocio, NoEncontrado, SinPermiso, type Actor } from "./comun";
import { crearCliente, crearProyecto, editarLote, liberarSeparacion, reemplazarPlano, separarLote } from "./catalogo";

const asesor: Actor = { usuarioId: "asesor-a", rol: "asesor" };
const svg = (ids: string[]) => `<svg>${ids.map((i) => `<path id="${i}" d="M0 0"/>`).join("")}</svg>`;
const clienteBase = {
  nombre: "Ana", genero: "F" as const, documento: "123", expedida: "Cali", estadoCivil: "Soltera",
  direccion: "Calle 1", telefono: "", celular: "300", email: "a@b.co", ciudad: "Tuluá",
};

async function conProyecto() {
  const db = await crearDbPrueba();
  const { id } = await crearProyecto(db, gerente, { ...proyectoMin, planoSvg: svg(["G-01", "G-02", "calle"]) } as never);
  return { db, id };
}

describe("catálogo", () => {
  it("crearProyecto crea un lote por figura válida", async () => {
    const { db, id } = await conProyecto();
    const filas = await db.select().from(lote).where(eq(lote.proyectoId, id));
    expect(filas.map((l) => l.codigo).sort()).toEqual(["G-01", "G-02"]);
    expect(filas[0].precio).toBe(0);
  });

  it("reemplazarPlano solo crea los lotes nuevos", async () => {
    const { db, id } = await conProyecto();
    await editarLote(db, gerente, id, "G-01", { precio: 5 });
    await reemplazarPlano(db, gerente, id, svg(["G-01", "G-02", "G-03"]));
    const filas = await db.select().from(lote).where(eq(lote.proyectoId, id));
    expect(filas).toHaveLength(3);
    expect(filas.find((l) => l.codigo === "G-01")!.precio).toBe(5);
    const [p] = await db.select().from(proyecto);
    expect(p.planoSvg).toContain("G-03");
  });

  it("asesor no puede editar lote", async () => {
    const { db, id } = await conProyecto();
    await expect(editarLote(db, asesor, id, "G-01", { precio: 1 })).rejects.toBeInstanceOf(SinPermiso);
  });

  it("editarLote guarda y audita antes/despues", async () => {
    const { db, id } = await conProyecto();
    await editarLote(db, gerente, id, "G-01", { precio: 42_000_000 });
    const [l] = await db.select().from(lote).where(eq(lote.codigo, "G-01"));
    expect(l.precio).toBe(42_000_000);
    const [b] = await db.select().from(bitacora).where(eq(bitacora.accion, "editarLote"));
    expect((b.antes as { precio: number }).precio).toBe(0);
    expect((b.despues as { precio: number }).precio).toBe(42_000_000);
  });

  it("cliente duplicado falla con mensaje exacto", async () => {
    const db = await crearDbPrueba();
    await crearCliente(db, asesor, clienteBase);
    await expect(crearCliente(db, asesor, clienteBase)).rejects.toThrow("Ya existe un cliente con ese documento");
    await expect(crearCliente(db, asesor, clienteBase)).rejects.toBeInstanceOf(ErrorNegocio);
  });
});

describe("separaciones", () => {
  const asesorB: Actor = { usuarioId: "asesor-b", rol: "asesor" };
  async function escenario() {
    const { db, id } = await conProyecto();
    const { id: clienteId } = await crearCliente(db, asesor, clienteBase);
    return { db, proyectoId: id, clienteId };
  }

  it("separa, calcula vence y audita", async () => {
    const { db, proyectoId, clienteId } = await escenario();
    const { id } = await separarLote(db, asesor, { proyectoId, codigo: "G-01", clienteId, valor: 1_000_000, hoy: "2026-11-18" });
    const [s] = await db.select().from(separacion).where(eq(separacion.id, id));
    expect(s.asesorId).toBe("asesor-a");
    expect(s.estado).toBe("activa");
    expect(s.vence).toBe("2026-12-03");
    expect(await db.select().from(bitacora).where(eq(bitacora.accion, "separarLote"))).toHaveLength(1);
  });

  it("la segunda separación del mismo lote falla", async () => {
    const { db, proyectoId, clienteId } = await escenario();
    const args = { proyectoId, codigo: "G-01", clienteId, valor: 1, hoy: "2026-11-18" };
    await separarLote(db, asesor, args);
    await expect(separarLote(db, asesorB, args)).rejects.toThrow("El lote G-01 ya está separado");
  });

  it("dos separaciones concurrentes: una gana", async () => {
    const { db, proyectoId, clienteId } = await escenario();
    const args = { proyectoId, codigo: "G-01", clienteId, valor: 1, hoy: "2026-11-18" };
    const r = await Promise.allSettled([separarLote(db, asesor, args), separarLote(db, asesorB, args)]);
    expect(r.filter((x) => x.status === "fulfilled")).toHaveLength(1);
    const rechazo = r.find((x) => x.status === "rejected") as PromiseRejectedResult;
    expect(rechazo.reason).toBeInstanceOf(ErrorNegocio);
    expect(rechazo.reason.message).toBe("El lote G-01 ya está separado");
  });

  it("lote vendido no se separa", async () => {
    const { db, proyectoId, clienteId } = await escenario();
    const [l] = await db.select().from(lote).where(eq(lote.codigo, "G-02"));
    const [v] = await db
      .insert(venta)
      .values({ proyectoId, codigo: "V-1", clienteId, asesorId: "x", fecha: "2026-11-18", precio: 1, modelo: "contado" })
      .returning({ id: venta.id });
    await db.insert(ventaLote).values({ ventaId: v.id, loteId: l.id });
    await expect(
      separarLote(db, asesor, { proyectoId, codigo: "G-02", clienteId, valor: 1, hoy: "2026-11-18" }),
    ).rejects.toThrow("El lote G-02 ya está vendido");
  });

  it("lote bloqueado no se separa y lote inexistente es NoEncontrado", async () => {
    const { db, proyectoId, clienteId } = await escenario();
    await editarLote(db, gerente, proyectoId, "G-01", { bloqueado: true });
    const a = { proyectoId, clienteId, valor: 1, hoy: "2026-11-18" };
    await expect(separarLote(db, asesor, { ...a, codigo: "G-01" })).rejects.toThrow("El lote G-01 ya está bloqueado");
    await expect(separarLote(db, asesor, { ...a, codigo: "Z-99" })).rejects.toBeInstanceOf(NoEncontrado);
  });

  it("liberar: otro asesor no puede, el dueño y gerencia sí, y el lote queda disponible", async () => {
    const { db, proyectoId, clienteId } = await escenario();
    const args = { proyectoId, codigo: "G-01", clienteId, valor: 1, hoy: "2026-11-18" };
    await separarLote(db, asesor, args);
    await expect(liberarSeparacion(db, asesorB, { proyectoId, codigo: "G-01" })).rejects.toBeInstanceOf(SinPermiso);
    await liberarSeparacion(db, asesor, { proyectoId, codigo: "G-01" });
    const [s] = await db.select().from(separacion);
    expect(s.estado).toBe("liberada");
    await expect(liberarSeparacion(db, asesor, { proyectoId, codigo: "G-01" })).rejects.toThrow(ErrorNegocio);
    await separarLote(db, asesorB, args);
    await liberarSeparacion(db, gerente, { proyectoId, codigo: "G-01" });
  });
});
