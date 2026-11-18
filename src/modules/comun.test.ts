import { describe, expect, it } from "vitest";
import { bitacora } from "../db/schema";
import { crearDbPrueba } from "../db/test";
import { gerente, sembrarConsecutivos } from "../db/fixtures";
import { conAuditoria, ErrorNegocio, NoEncontrado, SinPermiso, siguienteConsecutivo } from "./comun";

describe("errores", () => {
  it("jerarquía y name", () => {
    expect(new SinPermiso("x")).toBeInstanceOf(ErrorNegocio);
    expect(new NoEncontrado("x")).toBeInstanceOf(ErrorNegocio);
    expect(new NoEncontrado("x").name).toBe("NoEncontrado");
  });
});

describe("consecutivos y bitácora", () => {
  it("los consecutivos son seguidos y un rollback no consume número", async () => {
    const db = await crearDbPrueba();
    await sembrarConsecutivos(db);
    const meta = { accion: "x", entidad: "x" };
    await conAuditoria(db, gerente, meta, async (tx) => ({ resultado: await siguienteConsecutivo(tx, "recibo"), entidadId: "x" }));
    await expect(
      conAuditoria(db, gerente, meta, async (tx) => {
        await siguienteConsecutivo(tx, "recibo");
        throw new Error("falla");
      }),
    ).rejects.toThrow();
    const r = await conAuditoria(db, gerente, meta, async (tx) => ({ resultado: await siguienteConsecutivo(tx, "recibo"), entidadId: "x" }));
    expect(r).toBe("RC-2002");
    expect(await db.select().from(bitacora)).toHaveLength(2);
  });

  it("rellena con ancho y falla si no hay fila", async () => {
    const db = await crearDbPrueba();
    await expect(db.transaction((tx) => siguienteConsecutivo(tx as never, "promesa"))).rejects.toThrow(/consecutivo/);
    await sembrarConsecutivos(db);
    expect(await db.transaction((tx) => siguienteConsecutivo(tx as never, "promesa"))).toBe("PCV-0001");
    expect(await db.transaction((tx) => siguienteConsecutivo(tx as never, "otrosi"))).toBe("OT-001");
  });

  it("guarda antes/despues y actor en bitácora", async () => {
    const db = await crearDbPrueba();
    await conAuditoria(db, gerente, { accion: "a", entidad: "lote" }, async () => ({
      resultado: 1, entidadId: "L1", antes: { e: "libre" }, despues: { e: "separado" },
    }));
    const [fila] = await db.select().from(bitacora);
    expect(fila).toMatchObject({ usuarioId: gerente.usuarioId, accion: "a", entidad: "lote", entidadId: "L1", antes: { e: "libre" }, despues: { e: "separado" } });
  });
});
