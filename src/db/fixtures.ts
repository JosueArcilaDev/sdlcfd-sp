import { CONDICIONES, PROYECTO, URBANISMO } from "../config/empresa";
import type { NuevaVentaInput } from "../lib/types";
import { cliente, consecutivo, lote, proyecto } from "./schema";
import type { Db } from "./schema";
import { crearDbPrueba } from "./test";

export const proyectoMin: typeof proyecto.$inferInsert = {
  nombre: PROYECTO.nombre,
  nombreDocs: PROYECTO.nombreDocs,
  ubicacion: PROYECTO.ubicacion,
  municipio: PROYECTO.municipio,
  licencia: PROYECTO.licencia,
  matriculaGlobal: PROYECTO.matriculaGlobal,
  cedulaCatastralGlobal: PROYECTO.cedulaCatastralGlobal,
  condiciones: CONDICIONES,
  urbanismo: URBANISMO,
};

/** Falta `proyectoId` al insertar (y normalmente se cambia `codigo`). */
export const loteMin: Omit<typeof lote.$inferInsert, "proyectoId"> = {
  codigo: "G-01",
  manzana: "G",
  numero: 1,
  area: 120,
  frente: 6,
  fondo: 20,
  esquinero: false,
  precio: 30_000_000,
  linderos: { norte: "Lote G-02", sur: "Vía", oriente: "Lote G-10", occidente: "Lote G-12" },
  matricula: "384-000001",
  nomenclatura: "Mz G Lote 1",
};

export const gerente: { usuarioId: string; rol: "gerencia" } = { usuarioId: "gerente-prueba", rol: "gerencia" };

/** Siembra los consecutivos: recibo RC-2001, promesa PCV-0001, otrosí OT-001. */
export async function sembrarConsecutivos(db: Db): Promise<void> {
  await db.insert(consecutivo).values([
    { tipo: "recibo", prefijo: "RC-", siguiente: 2001, ancho: 0 },
    { tipo: "promesa", prefijo: "PCV-", siguiente: 1, ancho: 4 },
    { tipo: "otrosi", prefijo: "OT-", siguiente: 1, ancho: 3 },
  ]);
}

export const clienteMin: typeof cliente.$inferInsert = {
  nombre: "Ana Pérez", genero: "F", documento: "1000001", expedida: "Tuluá", estadoCivil: "Soltera",
  direccion: "Calle 1 # 2-3", telefono: "", celular: "3000000000", email: "ana@ejemplo.co", ciudad: "Tuluá",
};

/** Venta de referencia R-16 (sin `proyectoId`/`clienteId`, que pone `montarVentaR16`). */
export const ventaR16Base: Omit<NuevaVentaInput, "clienteId"> = {
  loteIds: ["R-16"],
  precio: 62_000_000,
  descuento: 0,
  modelo: "credito",
  iniciales: [{ valor: 15_000_000, fecha: "2024-10-11" }],
  tasaMensual: 0.017,
  plazo: 72,
  fechaDesembolso: "2024-10-11",
  gastosAdmin: 100_000,
  medio: "efectivo",
};

/**
 * BD nueva con consecutivos, proyecto, lote R-16 (62M) y un cliente.
 * Devuelve `ventaR16` listo para `crearVenta` (falta `hoy` y `claveIdempotencia`).
 */
export async function montarVentaR16() {
  const db = await crearDbPrueba();
  await sembrarConsecutivos(db);
  const [p] = await db.insert(proyecto).values(proyectoMin).returning({ id: proyecto.id });
  const [l] = await db
    .insert(lote)
    .values({ ...loteMin, proyectoId: p.id, codigo: "R-16", manzana: "R", numero: 16, precio: 62_000_000, nomenclatura: "Mz R Lote 16" })
    .returning({ id: lote.id });
  const [c] = await db.insert(cliente).values(clienteMin).returning({ id: cliente.id });
  const ventaR16: NuevaVentaInput & { proyectoId: string } = { ...ventaR16Base, clienteId: c.id, proyectoId: p.id };
  return { db, proyectoId: p.id, loteId: l.id, clienteId: c.id, ventaR16 };
}
