import { describe, expect, it } from "vitest";
import { crearDbPrueba } from "./test";
import { proyectoMin, loteMin } from "./fixtures";
import { cliente, documento, lote, proyecto, separacion, venta, ventaLote } from "./schema";

async function base() {
  const db = await crearDbPrueba();
  const [p] = await db.insert(proyecto).values(proyectoMin).returning();
  const [l] = await db.insert(lote).values({ ...loteMin, proyectoId: p.id, codigo: "G-07" }).returning();
  const [c] = await db
    .insert(cliente)
    .values({ nombre: "Ana", genero: "F", documento: "1", expedida: "Cali", estadoCivil: "Soltera", direccion: "x", ciudad: "Tuluá" })
    .returning();
  return { db, p, l, c };
}

describe("esquema", () => {
  it("no permite dos lotes con el mismo código en un proyecto", async () => {
    const { db, p } = await base();
    await expect(db.insert(lote).values({ ...loteMin, proyectoId: p.id, codigo: "G-07" })).rejects.toThrow();
  });

  it("no permite dos separaciones activas del mismo lote", async () => {
    const { db, l, c } = await base();
    const s = { loteId: l.id, clienteId: c.id, asesorId: "u1", fecha: "2026-01-01", valor: 1000, vence: "2026-01-16" };
    await db.insert(separacion).values(s);
    await expect(db.insert(separacion).values(s)).rejects.toThrow();
    await db.insert(separacion).values({ ...s, estado: "liberada" }); // las no activas sí se repiten
  });

  it("no permite el mismo lote en dos ventas activas", async () => {
    const { db, p, l, c } = await base();
    const v = { proyectoId: p.id, clienteId: c.id, asesorId: "u1", fecha: "2026-01-01", precio: 1, modelo: "contado" as const };
    const [v1] = await db.insert(venta).values({ ...v, codigo: "V-1" }).returning();
    const [v2] = await db.insert(venta).values({ ...v, codigo: "V-2" }).returning();
    await db.insert(ventaLote).values({ ventaId: v1.id, loteId: l.id });
    await expect(db.insert(ventaLote).values({ ventaId: v2.id, loteId: l.id })).rejects.toThrow();
    await db.insert(ventaLote).values({ ventaId: v2.id, loteId: l.id, activa: false });
  });

  it("soporta transacciones interactivas y devuelve numéricos como number", async () => {
    const { db, p } = await base();
    const [l2] = await db.transaction(async (tx) =>
      tx.insert(lote).values({ ...loteMin, proyectoId: p.id, codigo: "G-08", area: 123.5 }).returning(),
    );
    expect(l2.area).toBe(123.5);
    expect(l2.precio).toBe(30_000_000);
  });
  it("documentos subidos: tipos nuevos, origen por defecto «generado» y datos del archivo", async () => {
    const { db, p, c } = await base();
    const [v] = await db.insert(venta).values({ proyectoId: p.id, clienteId: c.id, asesorId: "u1", fecha: "2026-01-01", precio: 1, modelo: "contado", codigo: "V-9" }).returning();
    const [subido] = await db
      .insert(documento)
      .values({ tipo: "promesa_firmada", numero: "V-9-FIRMADA-1", ventaId: v.id, origen: "subido", nombreArchivo: "firmada.pdf", mime: "application/pdf", tamano: 1000, subidoPor: "u1" })
      .returning();
    expect(subido.origen).toBe("subido");
    expect(subido.tamano).toBe(1000);
    const [generado] = await db.insert(documento).values({ tipo: "recibo", numero: "R-1", ventaId: v.id }).returning();
    expect(generado.origen).toBe("generado");
    await expect(db.insert(documento).values({ tipo: "otro" as "recibo", numero: "X", ventaId: v.id })).rejects.toThrow();
    await expect(db.insert(documento).values({ tipo: "recibo", numero: "Y", ventaId: v.id, origen: "raro" as "subido" })).rejects.toThrow();
  });
});
