import { APIError } from "better-auth/api";
import { eq } from "drizzle-orm";
import { describe, expect, it, vi } from "vitest";
import { crearAuth } from "../server/auth";
import { account, bitacora, user } from "../db/schema";
import { crearDbPrueba } from "../db/test";
import { ErrorNegocio, SinPermiso, type Actor } from "./comun";
import { cambiarRol, crearUsuario, desactivarUsuario, listarUsuarios } from "./usuarios";

vi.setConfig({ testTimeout: 30_000 });

const asesor: Actor = { usuarioId: "asesor-a", rol: "asesor" };
const gerente: Actor = { usuarioId: "gerente-g", rol: "gerencia" };
const SECRETO = "secreto-de-prueba-con-longitud-suficiente-123";
const OPC = { secret: SECRETO, baseURL: "http://localhost:3000" };
const nuevo = { nombre: "Ana Pérez", email: "ana@gemma.co", rol: "asesor" as const, clave: "clave-segura-1" };

describe("usuarios", () => {
  it("un asesor no puede crear usuarios", async () => {
    const db = await crearDbPrueba();
    await expect(crearUsuario(db, asesor, nuevo, OPC)).rejects.toBeInstanceOf(SinPermiso);
    expect(await db.select().from(user)).toHaveLength(0);
  });

  it("crearUsuario deja bitácora sin la clave y el usuario puede ingresar", async () => {
    const db = await crearDbPrueba();
    const { usuarioId } = await crearUsuario(db, gerente, nuevo, OPC);
    const filas = await db.select().from(bitacora).where(eq(bitacora.entidadId, usuarioId));
    expect(filas).toHaveLength(1);
    expect(filas[0]).toMatchObject({ usuarioId: "gerente-g", accion: "usuario.crear", entidad: "user" });
    const texto = JSON.stringify(filas[0].despues);
    expect(texto).not.toContain(nuevo.clave);
    expect(texto).not.toContain("password");
    expect(filas[0].despues).toMatchObject({ email: "ana@gemma.co", rol: "asesor" });
    const [cuenta] = await db.select().from(account).where(eq(account.userId, usuarioId));
    expect(cuenta.password).toBeTruthy();

    const auth = crearAuth(db, OPC);
    const r = await auth.api.signInEmail({ body: { email: nuevo.email, password: nuevo.clave } });
    expect(r.user.id).toBe(usuarioId);
    await expect(auth.api.signInEmail({ body: { email: nuevo.email, password: "otra-clave-xx" } })).rejects.toThrow();
  });

  it("valida correo, rol y clave", async () => {
    const db = await crearDbPrueba();
    await expect(crearUsuario(db, gerente, { ...nuevo, email: "no-es-correo" }, OPC)).rejects.toBeInstanceOf(ErrorNegocio);
    await expect(crearUsuario(db, gerente, { ...nuevo, clave: "corta" }, OPC)).rejects.toBeInstanceOf(ErrorNegocio);
    await expect(crearUsuario(db, gerente, { ...nuevo, rol: "root" as never }, OPC)).rejects.toBeInstanceOf(ErrorNegocio);
    expect(await db.select().from(bitacora)).toHaveLength(0);
  });

  it("correo duplicado: ErrorNegocio y sin bitácora extra", async () => {
    const db = await crearDbPrueba();
    await crearUsuario(db, gerente, nuevo, OPC);
    await expect(crearUsuario(db, gerente, nuevo, OPC)).rejects.toBeInstanceOf(ErrorNegocio);
    expect(await db.select().from(bitacora)).toHaveLength(1);
  });

  it("la gerencia no puede desactivarse a sí misma", async () => {
    const db = await crearDbPrueba();
    await expect(desactivarUsuario(db, gerente, { usuarioId: gerente.usuarioId })).rejects.toThrow("No puede desactivar su propio usuario");
    await expect(desactivarUsuario(db, gerente, { usuarioId: gerente.usuarioId })).rejects.toBeInstanceOf(ErrorNegocio);
  });

  it("cambiarRol y desactivarUsuario auditan y se reflejan en el listado", async () => {
    const db = await crearDbPrueba();
    const { usuarioId } = await crearUsuario(db, gerente, nuevo, OPC);
    await cambiarRol(db, gerente, { usuarioId, rol: "cartera" });
    await desactivarUsuario(db, gerente, { usuarioId });
    const [u] = await listarUsuarios(db, gerente);
    expect(u).toMatchObject({ id: usuarioId, rol: "cartera", activo: false });
    const acciones = (await db.select().from(bitacora)).map((b) => b.accion).sort();
    expect(acciones).toEqual(["usuario.cambiar_rol", "usuario.crear", "usuario.desactivar"]);
    const auth = crearAuth(db, OPC);
    await expect(auth.api.signInEmail({ body: { email: nuevo.email, password: nuevo.clave } })).rejects.toThrow();
    await expect(listarUsuarios(db, asesor)).rejects.toBeInstanceOf(SinPermiso);
  });
});

describe("conAuth", () => {
  const falso = (error: unknown) => ({ crear: () => ({ api: { createUser: async () => { throw error; } } }) as never });

  it("traduce los APIError de Better Auth a ErrorNegocio", async () => {
    const db = await crearDbPrueba();
    const e = new APIError("BAD_REQUEST", { message: "User already exists" });
    await expect(crearUsuario(db, gerente, nuevo, falso(e))).rejects.toThrow("Ya existe un usuario con ese correo");
    await expect(crearUsuario(db, gerente, nuevo, falso(e))).rejects.toBeInstanceOf(ErrorNegocio);
  });

  it("relanza tal cual cualquier otro error (no lo disfraza de ErrorNegocio)", async () => {
    const db = await crearDbPrueba();
    const boom = new TypeError("fallo inesperado");
    await expect(crearUsuario(db, gerente, nuevo, falso(boom))).rejects.toBe(boom);
  });
});
