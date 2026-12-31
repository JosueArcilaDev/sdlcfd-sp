import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { bitacora, lote, proyecto, separacion, venta, ventaLote } from "../db/schema";
import { crearDbPrueba } from "../db/test";
import { gerente, proyectoMin } from "../db/fixtures";
import { ErrorNegocio, NoEncontrado, SinPermiso, type Actor } from "./comun";
import { crearCliente, crearProyecto, editarEmpresa, editarLote, editarProyecto, liberarSeparacion, reemplazarPlano, separarLote } from "./catalogo";
import { crearEtapa } from "./etapas";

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

  it("editarLote cambia la etapa y la audita", async () => {
    const { db, id } = await conProyecto();
    const { id: e1 } = await crearEtapa(db, gerente, id, "Etapa 1");
    await editarLote(db, gerente, id, "G-01", { etapaId: e1 });
    const [l] = await db.select().from(lote).where(eq(lote.codigo, "G-01"));
    expect(l.etapaId).toBe(e1);
    const [b] = await db.select().from(bitacora).where(eq(bitacora.accion, "editarLote"));
    expect(b.antes).toEqual({ etapaId: null });
    expect(b.despues).toEqual({ etapaId: e1 });
  });

  it("editarLote con una etapa de otro proyecto → 'Etapa no encontrada'", async () => {
    const { db, id } = await conProyecto();
    const { id: otro } = await crearProyecto(db, gerente, { ...proyectoMin, nombre: "Otro", planoSvg: svg(["A-01"]) } as never);
    const { id: ajena } = await crearEtapa(db, gerente, otro, "Etapa 1");
    const err = await editarLote(db, gerente, id, "G-01", { etapaId: ajena }).catch((e) => e);
    expect(err).toBeInstanceOf(NoEncontrado);
    expect(err.message).toBe("Etapa no encontrada");
  });

  it("cliente duplicado falla con mensaje exacto", async () => {
    const db = await crearDbPrueba();
    await crearCliente(db, asesor, clienteBase);
    await expect(crearCliente(db, asesor, clienteBase)).rejects.toThrow("Ya existe un cliente con ese documento");
    await expect(crearCliente(db, asesor, clienteBase)).rejects.toBeInstanceOf(ErrorNegocio);
  });
});

const SUCIO = (extra: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"><script>alert(1)</script><foreignObject><div/></foreignObject><a href="javascript:alert(2)"><path id="${extra}" d="M0 0" onclick="x()"/></a></svg>`;

describe("saneamiento del plano", () => {
  it("crearProyecto guarda el SVG saneado y detecta los lotes", async () => {
    const db = await crearDbPrueba();
    const { id, lotesCreados } = await crearProyecto(db, gerente, { ...proyectoMin, planoSvg: SUCIO("G-01") } as never);
    expect(lotesCreados).toBe(1);
    const [p] = await db.select().from(proyecto).where(eq(proyecto.id, id));
    expect(p.planoSvg).toContain(`id="G-01"`);
    expect(p.planoSvg).not.toMatch(/script|foreignObject|onload|onclick|javascript:/i);
  });

  it("reemplazarPlano guarda el SVG saneado y crea los lotes nuevos", async () => {
    const { db, id } = await conProyecto();
    const r = await reemplazarPlano(db, gerente, id, SUCIO("G-09"));
    expect(r.lotesCreados).toBe(1);
    const [p] = await db.select().from(proyecto).where(eq(proyecto.id, id));
    expect(p.planoSvg).toContain(`id="G-09"`);
    expect(p.planoSvg).not.toMatch(/script|foreignObject|onload|onclick|javascript:/i);
  });

  it("un archivo que no es SVG se rechaza", async () => {
    const { db, id } = await conProyecto();
    await expect(reemplazarPlano(db, gerente, id, "<html>hola</html>")).rejects.toBeInstanceOf(ErrorNegocio);
  });
});

describe("editarProyecto / editarEmpresa", () => {
  const cambios = (p: typeof proyectoMin) => ({
    nombre: p.nombre, nombreDocs: p.nombreDocs, ubicacion: p.ubicacion, municipio: p.municipio, licencia: p.licencia,
    matriculaGlobal: p.matriculaGlobal, cedulaCatastralGlobal: p.cedulaCatastralGlobal, urbanismo: p.urbanismo,
    condiciones: { ...p.condiciones, tasaMoraMensual: 0.021 },
  });

  it("audita solo los campos del proyecto, sin el plano (que no infla la bitácora)", async () => {
    const { db, id } = await conProyecto();
    await editarProyecto(db, gerente, id, cambios(proyectoMin) as never);
    const [b] = await db.select().from(bitacora).where(eq(bitacora.accion, "editarProyecto"));
    expect(JSON.stringify(b.antes)).not.toContain("planoSvg");
    expect(JSON.stringify(b.antes)).not.toContain("<path");
    expect(JSON.stringify(b.despues)).not.toContain("<path");
    expect((b.antes as { condiciones: { tasaMoraMensual: number } }).condiciones.tasaMoraMensual).toBe(proyectoMin.condiciones!.tasaMoraMensual);
    expect((b.despues as { condiciones: { tasaMoraMensual: number } }).condiciones.tasaMoraMensual).toBe(0.021);
  });

  it("la tradición se guarda y queda en la bitácora; vacía se guarda como null", async () => {
    const { db, id } = await conProyecto();
    await editarProyecto(db, gerente, id, { ...cambios(proyectoMin), tradicion: "  Escritura 1  " } as never);
    expect((await db.select().from(proyecto).where(eq(proyecto.id, id)))[0].tradicion).toBe("Escritura 1");
    await editarProyecto(db, gerente, id, { ...cambios(proyectoMin), tradicion: "" } as never);
    expect((await db.select().from(proyecto).where(eq(proyecto.id, id)))[0].tradicion).toBeNull();
    const bs = await db.select().from(bitacora).where(eq(bitacora.accion, "editarProyecto"));
    expect(bs.map((b) => (b.despues as { tradicion: string | null }).tradicion)).toEqual(["Escritura 1", null]);
    expect((bs[1].antes as { tradicion: string }).tradicion).toBe("Escritura 1");
  });

  it("si cambia el plano al editar se anota planoSvgCambiado en vez del SVG", async () => {
    const { db, id } = await conProyecto();
    await editarProyecto(db, gerente, id, { ...cambios(proyectoMin), planoSvg: svg(["G-01", "G-02"]) } as never);
    const [b] = await db.select().from(bitacora).where(eq(bitacora.accion, "editarProyecto"));
    expect(b.despues).toMatchObject({ planoSvgCambiado: true });
    expect(JSON.stringify(b)).not.toContain("<path");
  });

  it("exige config.editar", async () => {
    const { db, id } = await conProyecto();
    await expect(editarProyecto(db, asesor, id, cambios(proyectoMin) as never)).rejects.toBeInstanceOf(SinPermiso);
    await expect(editarEmpresa(db, asesor, {} as never)).rejects.toBeInstanceOf(SinPermiso);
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
    ).rejects.toThrow("El lote G-02 ya está escriturado");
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
