/**
 * Siembra de la BD. Uso: `npm run db:seed -- --modo=demo`.
 *
 * `--modo=demo`: sobre la BD configurada (PGlite ./.pglite por defecto) crea la empresa, el proyecto Alejandría con
 * su plano, consecutivos, lotes, clientes, un usuario por rol y algunas ventas con pagos hechas con los módulos
 * (crearVenta/registrarPago), para que todo quede consistente. Es idempotente: si ya hay empresa, no hace nada.
 * `--modo=produccion` llega en la Task 15.
 */
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { Pool, neonConfig } from "@neondatabase/serverless";
import { drizzle as drizzleNeon } from "drizzle-orm/neon-serverless";
import { drizzle as drizzlePglite } from "drizzle-orm/pglite";
import ws from "ws";
import { CONDICIONES, EMPRESA, PROYECTO, URBANISMO } from "../config/empresa";
import { hoyBogota } from "../lib/fecha";
import * as mocks from "../mocks/data";
import { planoSvg } from "../mocks/plano";
import { crearCliente, separarLote } from "../modules/catalogo";
import type { Actor, Rol } from "../modules/comun";
import { registrarPago } from "../modules/pagos";
import { crearUsuario } from "../modules/usuarios";
import { crearVenta } from "../modules/ventas";
import { configDb } from "./driver";
import * as schema from "./schema";
import { consecutivo, empresa, lote, proyecto, venta } from "./schema";
import type { Db } from "./schema";

export const CLAVE_DEMO = "demo12345";

const USUARIOS: { nombre: string; email: string; rol: Rol }[] = [
  { nombre: "Gerencia Demo", email: "gerencia@demo.local", rol: "gerencia" },
  { nombre: "Asesor Demo", email: "asesor@demo.local", rol: "asesor" },
  { nombre: "Asesora Dos Demo", email: "asesor2@demo.local", rol: "asesor" },
  { nombre: "Cartera Demo", email: "cartera@demo.local", rol: "cartera" },
  { nombre: "Contabilidad Demo", email: "contabilidad@demo.local", rol: "contabilidad" },
];

/** Actor de arranque: solo crea el primer usuario de gerencia (todavía no hay ninguno). */
const ARRANQUE: Actor = { usuarioId: "seed", rol: "gerencia", nombre: "Siembra" };

async function sembrarDemo(db: Db): Promise<void> {
  const [existente] = await db.select({ id: empresa.id }).from(empresa).limit(1);
  if (existente) {
    console.log("La BD ya tiene empresa: no se siembra nada.");
    return;
  }
  const hoy = hoyBogota();

  await db.insert(empresa).values(EMPRESA);
  const [p] = await db
    .insert(proyecto)
    .values({ ...PROYECTO, condiciones: CONDICIONES, urbanismo: URBANISMO, planoSvg: planoSvg() })
    .returning({ id: proyecto.id });
  await db.insert(consecutivo).values([
    { tipo: "recibo", prefijo: "RC-", siguiente: 2001, ancho: 0 },
    { tipo: "promesa", prefijo: "PCV-", siguiente: 1, ancho: 4 },
    { tipo: "otrosi", prefijo: "OT-", siguiente: 1, ancho: 3 },
  ]);
  await db.insert(lote).values(
    mocks.lotes.map((l) => ({
      proyectoId: p.id, codigo: l.id, manzana: l.manzana, numero: l.numero, area: l.area, frente: l.frente, fondo: l.fondo,
      esquinero: l.esquinero, precio: l.precio, linderos: l.linderos, matricula: l.matricula, nomenclatura: l.nomenclatura,
      bloqueado: l.bloqueado ?? false,
    })),
  );

  // Usuarios: el primero con el actor de arranque; el resto los crea esa gerencia.
  const actores = new Map<string, Actor>();
  for (const u of USUARIOS) {
    const creador = actores.get("gerencia@demo.local") ?? ARRANQUE;
    const { usuarioId } = await crearUsuario(db, creador, { ...u, clave: CLAVE_DEMO });
    actores.set(u.email, { usuarioId, rol: u.rol, nombre: u.nombre });
  }
  const asesor = actores.get("asesor@demo.local")!;
  const asesor2 = actores.get("asesor2@demo.local")!;
  const cartera = actores.get("cartera@demo.local")!;

  // Clientes: la primera mitad la registra el asesor 1 y la segunda el asesor 2.
  const idCliente = new Map<string, string>();
  const asesorDe = new Map<string, Actor>();
  for (const [k, c] of mocks.clientes.entries()) {
    const quien = k < mocks.clientes.length / 2 ? asesor : asesor2;
    const { id, ...datos } = c;
    const { id: nuevo } = await crearCliente(db, quien, datos);
    idCliente.set(id, nuevo);
    asesorDe.set(id, quien);
  }

  // Los datos de muestra no tienen pagos mixtos.
  const simple = (m: string | undefined) => (m === "transferencia" || m === "consignacion" ? m : "efectivo");
  // Ventas (sin las que tienen abono extra histórico) y sus pagos posteriores a la firma, en orden.
  let ventas = 0;
  let pagos = 0;
  for (const v of mocks.ventas) {
    if (v.pagos.some((x) => x.tipo === "abono_extra")) continue;
    const { ventaId } = await crearVenta(db, asesorDe.get(v.clienteId)!, {
      proyectoId: p.id, clienteId: idCliente.get(v.clienteId)!, loteIds: v.loteIds, precio: v.precio, descuento: v.descuento,
      modelo: v.modelo, iniciales: v.iniciales.map((c) => ({ valor: c.valor, fecha: c.fecha })), tasaMensual: v.tasaMensual,
      plazo: v.plazo, cuotaFija: v.modelo === "credito" ? v.cuotaFija : undefined, fechaDesembolso: v.fechaDesembolso,
      gastosAdmin: v.gastosAdmin, medio: simple(v.pagos[0]?.medio), hoy: v.fecha, claveIdempotencia: randomUUID(),
    });
    // Como la migración: las promesas sembradas quedan firmadas en la fecha de la venta.
    await db.update(venta).set({ promesaFirmadaEl: v.fecha }).where(eq(venta.id, ventaId));
    ventas++;
    // Gastos administrativos e Inicial 1 ya los registró crearVenta al firmar.
    const posteriores = v.pagos.filter((x) => x.tipo !== "gastos_admin").slice(1);
    for (const x of posteriores) {
      await registrarPago(db, cartera, { ventaId, monto: x.monto, fecha: x.fecha, medio: simple(x.medio), hoy, claveIdempotencia: randomUUID() });
      pagos++;
    }
  }

  for (const s of mocks.separaciones) {
    await separarLote(db, asesorDe.get(s.clienteId)!, {
      proyectoId: p.id, codigo: s.loteId, clienteId: idCliente.get(s.clienteId)!, valor: s.valor, hoy,
    });
  }

  console.log(`Demo sembrada: ${mocks.lotes.length} lotes, ${mocks.clientes.length} clientes, ${ventas} ventas, ${pagos} pagos, ${mocks.separaciones.length} separaciones.`);
  console.log(`Usuarios (clave "${CLAVE_DEMO}"):`);
  for (const u of USUARIOS) console.log(`  ${u.rol.padEnd(13)} ${u.email}`);
}

function conectar(): { db: Db; cerrar: () => Promise<void> } {
  const cfg = configDb(process.env.DATABASE_URL);
  if (cfg.modo === "pglite") {
    const db = drizzlePglite(cfg.directorio, { schema, casing: "snake_case" });
    return { db: db as unknown as Db, cerrar: () => db.$client.close() };
  }
  neonConfig.webSocketConstructor = ws;
  const pool = new Pool({ connectionString: cfg.url });
  return { db: drizzleNeon(pool, { schema, casing: "snake_case" }) as unknown as Db, cerrar: () => pool.end() };
}

async function main() {
  const modo = process.argv.find((a) => a.startsWith("--modo="))?.slice("--modo=".length);
  if (modo === "produccion") throw new Error("--modo=produccion todavía no está implementado (Task 15).");
  if (modo !== "demo") throw new Error('Uso: npm run db:seed -- --modo=demo');
  const { db, cerrar } = conectar();
  try {
    await sembrarDemo(db);
  } finally {
    await cerrar();
  }
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
