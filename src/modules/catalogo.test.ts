import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { bitacora, lote, proyecto } from "../db/schema";
import { crearDbPrueba } from "../db/test";
import { gerente, proyectoMin } from "../db/fixtures";
import { ErrorNegocio, SinPermiso, type Actor } from "./comun";
import { crearCliente, crearProyecto, editarLote, reemplazarPlano } from "./catalogo";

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
