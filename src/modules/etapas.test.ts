import { asc, eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { bitacora, etapa, lote } from "../db/schema";
import { crearDbPrueba } from "../db/test";
import { gerente, proyectoMin } from "../db/fixtures";
import { crearProyecto } from "./catalogo";
import { ErrorNegocio, NoEncontrado, SinPermiso, type Actor } from "./comun";
import { asignarManzana, crearEtapa, eliminarEtapa, moverEtapa, renombrarEtapa } from "./etapas";

const asesor: Actor = { usuarioId: "asesor-a", rol: "asesor" };
const cartera: Actor = { usuarioId: "cartera-a", rol: "cartera" };
const svg = (ids: string[]) => `<svg>${ids.map((i) => `<path id="${i}" d="M0 0"/>`).join("")}</svg>`;

async function conProyecto() {
  const db = await crearDbPrueba();
  const { id } = await crearProyecto(db, gerente, { ...proyectoMin, planoSvg: svg(["G-01", "G-02", "H-01"]) } as never);
  return { db, id };
}

async function otroProyecto(db: Awaited<ReturnType<typeof crearDbPrueba>>) {
  return (await crearProyecto(db, gerente, { ...proyectoMin, nombre: "Otro", planoSvg: svg(["A-01"]) } as never)).id;
}

const ordenes = async (db: Awaited<ReturnType<typeof crearDbPrueba>>, proyectoId: string) =>
  (await db.select().from(etapa).where(eq(etapa.proyectoId, proyectoId)).orderBy(asc(etapa.nombre))).map((e) => [e.nombre, e.orden]);

const etapaDe = async (db: Awaited<ReturnType<typeof crearDbPrueba>>, codigo: string) =>
  (await db.select({ etapaId: lote.etapaId }).from(lote).where(eq(lote.codigo, codigo)))[0].etapaId;

describe("etapas", () => {
  it("crearEtapa asigna orden consecutivo", async () => {
    const { db, id } = await conProyecto();
    await crearEtapa(db, gerente, id, "Etapa 1");
    await crearEtapa(db, gerente, id, "  Etapa 2 ");
    expect(await ordenes(db, id)).toEqual([["Etapa 1", 1], ["Etapa 2", 2]]);
  });

  it("nombre vacío → 'El nombre es obligatorio'", async () => {
    const { db, id } = await conProyecto();
    await expect(crearEtapa(db, gerente, id, "   ")).rejects.toThrow("El nombre es obligatorio");
  });

  it("nombre repetido en el mismo proyecto falla; en otro proyecto se permite", async () => {
    const { db, id } = await conProyecto();
    await crearEtapa(db, gerente, id, "Etapa 1");
    const err = await crearEtapa(db, gerente, id, "Etapa 1").catch((e) => e);
    expect(err).toBeInstanceOf(ErrorNegocio);
    expect(err.message).toBe("Ya existe una etapa con ese nombre");
    const otro = await otroProyecto(db);
    await expect(crearEtapa(db, gerente, otro, "Etapa 1")).resolves.toHaveProperty("id");
  });

  it("asesor y cartera no pueden crear etapas", async () => {
    const { db, id } = await conProyecto();
    await expect(crearEtapa(db, asesor, id, "E")).rejects.toBeInstanceOf(SinPermiso);
    await expect(crearEtapa(db, cartera, id, "E")).rejects.toBeInstanceOf(SinPermiso);
  });

  it("renombrarEtapa cambia el nombre", async () => {
    const { db, id } = await conProyecto();
    const { id: e1 } = await crearEtapa(db, gerente, id, "Etapa 1");
    await renombrarEtapa(db, gerente, id, e1, "Primera");
    expect(await ordenes(db, id)).toEqual([["Primera", 1]]);
  });

  it("moverEtapa intercambia el orden con la vecina y en el borde no hace nada", async () => {
    const { db, id } = await conProyecto();
    const { id: e1 } = await crearEtapa(db, gerente, id, "Etapa 1");
    const { id: e2 } = await crearEtapa(db, gerente, id, "Etapa 2");
    await moverEtapa(db, gerente, id, e2, "subir");
    expect(await ordenes(db, id)).toEqual([["Etapa 1", 2], ["Etapa 2", 1]]);
    await moverEtapa(db, gerente, id, e2, "subir");
    expect(await ordenes(db, id)).toEqual([["Etapa 1", 2], ["Etapa 2", 1]]);
    await moverEtapa(db, gerente, id, e1, "bajar");
    expect(await ordenes(db, id)).toEqual([["Etapa 1", 2], ["Etapa 2", 1]]);
  });

  it("asignarManzana pone la etapa a todos los lotes de la manzana y null los devuelve a sin etapa", async () => {
    const { db, id } = await conProyecto();
    const { id: e1 } = await crearEtapa(db, gerente, id, "Etapa 1");
    expect(await asignarManzana(db, gerente, id, "G", e1)).toEqual({ lotes: 2 });
    expect(await etapaDe(db, "G-01")).toBe(e1);
    expect(await etapaDe(db, "G-02")).toBe(e1);
    expect(await etapaDe(db, "H-01")).toBeNull();
    await asignarManzana(db, gerente, id, "G", null);
    expect(await etapaDe(db, "G-01")).toBeNull();
  });

  it("asignarManzana de una manzana sin lotes falla", async () => {
    const { db, id } = await conProyecto();
    const { id: e1 } = await crearEtapa(db, gerente, id, "Etapa 1");
    await expect(asignarManzana(db, gerente, id, "Z", e1)).rejects.toThrow("La manzana Z no tiene lotes");
  });

  it("eliminarEtapa con lotes falla con el número de lotes; sin lotes la borra", async () => {
    const { db, id } = await conProyecto();
    const { id: e1 } = await crearEtapa(db, gerente, id, "Etapa 1");
    await asignarManzana(db, gerente, id, "G", e1);
    await expect(eliminarEtapa(db, gerente, id, e1)).rejects.toThrow("La etapa tiene 2 lotes; reasígnalos antes de eliminarla");
    await asignarManzana(db, gerente, id, "G", null);
    await eliminarEtapa(db, gerente, id, e1);
    expect(await ordenes(db, id)).toEqual([]);
  });

  it("una etapa de otro proyecto no se encuentra", async () => {
    const { db, id } = await conProyecto();
    const otro = await otroProyecto(db);
    const { id: ajena } = await crearEtapa(db, gerente, otro, "Etapa 1");
    for (const p of [
      renombrarEtapa(db, gerente, id, ajena, "X"),
      moverEtapa(db, gerente, id, ajena, "subir"),
      eliminarEtapa(db, gerente, id, ajena),
      asignarManzana(db, gerente, id, "G", ajena),
    ]) {
      const err = await p.catch((e) => e);
      expect(err).toBeInstanceOf(NoEncontrado);
      expect(err.message).toBe("Etapa no encontrada");
    }
  });

  it("cada mutación deja fila en la bitácora", async () => {
    const { db, id } = await conProyecto();
    const { id: e1 } = await crearEtapa(db, gerente, id, "Etapa 1");
    await asignarManzana(db, gerente, id, "G", e1);
    const filas = await db.select().from(bitacora);
    expect(filas.find((b) => b.accion === "crearEtapa")).toMatchObject({ entidad: "etapa", entidadId: e1 });
    expect(filas.find((b) => b.accion === "asignarManzana")).toMatchObject({ entidad: "lote" });
  });
});
