/**
 * Siembra de demostración: empresa, proyecto Alejandría con su plano, consecutivos, lotes, clientes, un usuario por
 * rol y ventas con pagos hechas con los módulos (crearVenta/registrarPago), para que todo quede consistente.
 * La usan `npm run db:seed -- --modo=demo` (src/db/seed.ts) y el modo demo en memoria (DEMO=1, src/db/demo.ts).
 */
import { randomUUID } from "node:crypto";
import { and, desc, eq, inArray } from "drizzle-orm";
import { CONDICIONES, EMPRESA, PROYECTO, URBANISMO } from "../config/empresa";
import { addDays } from "../lib/finance";
import * as mocks from "../mocks/data";
import { planoSvg } from "../mocks/plano";
import { crearCliente, separarLote } from "../modules/catalogo";
import type { Actor, Rol } from "../modules/comun";
import { registrarAbonoExtra, registrarPago, reversarPago } from "../modules/pagos";
import { crearUsuario } from "../modules/usuarios";
import { crearVenta, refinanciarVenta } from "../modules/ventas";
import { consecutivo, empresa, lote, pago, proyecto, venta, ventaLote } from "./schema";
import type { Db } from "./schema";

export const CLAVE_DEMO = "demo12345";

export const USUARIOS_DEMO: { nombre: string; email: string; rol: Rol }[] = [
  { nombre: "Gerencia Demo", email: "gerencia@demo.local", rol: "gerencia" },
  { nombre: "Asesor Demo", email: "asesor@demo.local", rol: "asesor" },
  { nombre: "Asesora Dos Demo", email: "asesor2@demo.local", rol: "asesor" },
  { nombre: "Cartera Demo", email: "cartera@demo.local", rol: "cartera" },
  { nombre: "Contabilidad Demo", email: "contabilidad@demo.local", rol: "contabilidad" },
];

/** Datos sensibles de la constructora reemplazados para la demostración pública. */
export const EMPRESA_ENMASCARADA = {
  ...EMPRESA,
  nit: "XXX.XXX.XXX-X",
  cedulaRepresentante: "X.XXX.XXX.XXX",
  cuentaRecaudo: "Cuenta de recaudo de la constructora (dato oculto en la demostración)",
};

export type OpcionesSiembra = {
  hoy: string;
  /** NIT, cédula del representante y cuenta de recaudo ocultos. */
  enmascarar?: boolean;
  /** Agrega un abono extra, una refinanciación y un reverso sobre ventas sembradas. */
  variedad?: boolean;
  log?: (msg: string) => void;
};

/** Actor de arranque: solo crea el primer usuario de gerencia (todavía no hay ninguno). */
const ARRANQUE: Actor = { usuarioId: "seed", rol: "gerencia", nombre: "Siembra" };

/** Los datos de muestra no tienen pagos mixtos. */
const simple = (m: string | undefined) => (m === "transferencia" || m === "consignacion" ? m : "efectivo");

/** Siembra la demo si la BD no tiene empresa; devuelve `false` si ya estaba sembrada. */
export async function sembrarDemo(db: Db, o: OpcionesSiembra): Promise<boolean> {
  const log = o.log ?? (() => {});
  const [existente] = await db.select({ id: empresa.id }).from(empresa).limit(1);
  if (existente) {
    log("La BD ya tiene empresa: no se siembra nada.");
    return false;
  }
  const { hoy } = o;
  const t0 = Date.now();
  const marca = (paso: string) => log(`  ${paso}: ${Date.now() - t0} ms`);

  await db.insert(empresa).values(o.enmascarar ? EMPRESA_ENMASCARADA : EMPRESA);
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
  for (const u of USUARIOS_DEMO) {
    const creador = actores.get("gerencia@demo.local") ?? ARRANQUE;
    const { usuarioId } = await crearUsuario(db, creador, { ...u, clave: CLAVE_DEMO });
    actores.set(u.email, { usuarioId, rol: u.rol, nombre: u.nombre });
  }
  const gerencia = actores.get("gerencia@demo.local")!;
  const asesor = actores.get("asesor@demo.local")!;
  const asesor2 = actores.get("asesor2@demo.local")!;
  const cartera = actores.get("cartera@demo.local")!;

  marca("usuarios");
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

  marca("ventas y pagos");
  for (const s of mocks.separaciones) {
    await separarLote(db, asesorDe.get(s.clienteId)!, {
      proyectoId: p.id, codigo: s.loteId, clienteId: idCliente.get(s.clienteId)!, valor: s.valor, hoy,
    });
  }

  if (o.variedad) await agregarVariedad(db, p.id, hoy, { gerencia, cartera });
  marca("separaciones y variedad");

  log(`Demo sembrada: ${mocks.lotes.length} lotes, ${mocks.clientes.length} clientes, ${ventas} ventas, ${pagos} pagos, ${mocks.separaciones.length} separaciones.`);
  return true;
}

/** Venta activa que contiene el lote `codigo`. */
async function ventaDeLote(db: Db, proyectoId: string, codigo: string): Promise<string | undefined> {
  const [l] = await db.select({ id: lote.id }).from(lote).where(and(eq(lote.proyectoId, proyectoId), eq(lote.codigo, codigo)));
  if (!l) return undefined;
  const [vl] = await db.select({ ventaId: ventaLote.ventaId }).from(ventaLote).where(and(eq(ventaLote.loteId, l.id), eq(ventaLote.activa, true)));
  return vl?.ventaId;
}

/**
 * Casos que la semilla base no trae: abono extra a capital (O-07), refinanciación por otrosí (G-22)
 * y reverso de un pago de cuota (el último de R-01, que queda con la cuota otra vez por pagar).
 */
async function agregarVariedad(db: Db, proyectoId: string, hoy: string, a: { gerencia: Actor; cartera: Actor }) {
  const conAbono = await ventaDeLote(db, proyectoId, "O-07");
  if (conAbono) {
    await registrarAbonoExtra(db, a.cartera, { ventaId: conAbono, monto: 5_000_000, fecha: addDays(hoy, -12), medio: "transferencia", hoy, claveIdempotencia: randomUUID() });
  }
  const refinanciada = await ventaDeLote(db, proyectoId, "G-22");
  if (refinanciada) {
    await refinanciarVenta(db, a.gerencia, {
      ventaId: refinanciada,
      input: { tasaMensual: 0.015, plazo: 48, fechaDesembolso: addDays(hoy, -20), capitalizarIntereses: false, hoy },
    });
  }
  const conReverso = await ventaDeLote(db, proyectoId, "R-01");
  if (conReverso) {
    const [ultimo] = await db
      .select({ id: pago.id })
      .from(pago)
      .where(and(eq(pago.ventaId, conReverso), eq(pago.estado, "vigente"), inArray(pago.tipo, ["cuota"])))
      .orderBy(desc(pago.fecha))
      .limit(1);
    if (ultimo) await reversarPago(db, a.gerencia, { pagoId: ultimo.id, motivo: "Consignación devuelta por el banco (demostración)", hoy });
  }
}
