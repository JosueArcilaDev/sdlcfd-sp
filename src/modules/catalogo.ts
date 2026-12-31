import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { cliente, empresa, etapa, lote, proyecto, separacion, ventaLote } from "../db/schema";
import type { Db } from "../db/schema";
import { addDays } from "../lib/finance";
import type { Cliente, Lote } from "../lib/types";
import { conAuditoria, ErrorNegocio, NoEncontrado, SinPermiso, type Actor } from "./comun";
import { exigir } from "./permisos";
import { sanitizarSvg } from "./svg";

/** Valida con Zod y convierte el ZodError en un ErrorNegocio legible. */
export function validar<T>(schema: z.ZodType<T>, input: unknown): T {
  const r = schema.safeParse(input);
  if (!r.success) {
    const detalle = r.error.issues.map((i) => `${i.path.join(".") || "entrada"}: ${i.message}`).join("; ");
    throw new ErrorNegocio(`Datos inválidos (${detalle})`);
  }
  return r.data;
}

const texto = z.string().trim().min(1, "es obligatorio");
const num = z.number().finite();

const EmpresaSchema = z.object({
  razonSocial: texto, nit: texto, representanteLegal: texto, cedulaRepresentante: texto,
  cedulaRepresentanteExpedida: texto, direccion: texto, ciudadFirma: texto, cuentaRecaudo: texto, notaria: texto,
});
export type EmpresaInput = z.infer<typeof EmpresaSchema>;

const CondicionesSchema = z.object({
  tasaMensual: num.min(0), plazoMeses: z.number().int().min(0), gastosAdministrativos: num.min(0),
  arrasPct: num.min(0), clausulaPenalPct: num.min(0), tasaMoraMensual: num.min(0), diasSeparacion: z.number().int().min(0),
});
const ProyectoSchema = z.object({
  nombre: texto, nombreDocs: texto, ubicacion: texto, municipio: texto, licencia: texto,
  // undefined = no tocar; vacío = sin tradición (la promesa muestra el marcador de pendiente)
  tradicion: z.string().trim().nullish().transform((v) => (v === undefined ? undefined : v || null)),
  matriculaGlobal: texto, cedulaCatastralGlobal: texto,
  condiciones: CondicionesSchema,
  urbanismo: z.object({ anden: num, zonaVerde: num, calzada: num }),
});
export type ProyectoInput = z.input<typeof ProyectoSchema>;

const LinderosSchema = z.object({ norte: z.string(), sur: z.string(), oriente: z.string(), occidente: z.string() });
const CambiosLoteSchema = z
  .object({
    precio: z.number().int().min(0), area: num.min(0), frente: num.min(0), fondo: num.min(0), esquinero: z.boolean(),
    linderos: LinderosSchema, matricula: z.string(), nomenclatura: z.string(), bloqueado: z.boolean(),
    etapaId: z.string().nullable(),
  })
  .partial();
export type CambiosLote = Partial<Pick<Lote, "precio" | "area" | "frente" | "fondo" | "esquinero" | "linderos" | "matricula" | "nomenclatura" | "bloqueado">> & { etapaId?: string | null };

const ClienteSchema = z.object({
  nombre: texto, genero: z.enum(["F", "M"]), documento: texto, expedida: texto, estadoCivil: texto,
  direccion: texto, telefono: z.string(), celular: z.string(), email: z.string(), ciudad: texto,
});

/** Extrae (sin DOM) los ids de figuras path/polygon/rect con formato de lote, p. ej. "G-07". */
function lotesDeSvg(svg: string): { codigo: string; manzana: string; numero: number }[] {
  const vistos = new Set<string>();
  const res: { codigo: string; manzana: string; numero: number }[] = [];
  for (const m of svg.matchAll(/<(?:path|polygon|rect)\b[^>]*\bid="([^"]+)"/g)) {
    const codigo = m[1];
    if (!/^[A-Z]+-\d+$/.test(codigo) || vistos.has(codigo)) continue;
    vistos.add(codigo);
    const [manzana, dig] = codigo.split("-");
    res.push({ codigo, manzana, numero: Number(dig) });
  }
  return res;
}

const nuevoLote = (proyectoId: string, l: { codigo: string; manzana: string; numero: number }) => ({
  proyectoId, ...l, area: 0, frente: 0, fondo: 0, esquinero: false, precio: 0,
  linderos: { norte: "", sur: "", oriente: "", occidente: "" }, matricula: "", nomenclatura: "",
});

export async function editarEmpresa(db: Db, actor: Actor, input: EmpresaInput): Promise<void> {
  exigir(actor, "config.editar");
  const datos = validar(EmpresaSchema, input);
  await conAuditoria(db, actor, { accion: "editarEmpresa", entidad: "empresa" }, async (tx) => {
    const [actual] = await tx.select().from(empresa).limit(1);
    if (actual) {
      await tx.update(empresa).set(datos).where(eq(empresa.id, actual.id));
      return { resultado: undefined, entidadId: actual.id, antes: actual, despues: datos };
    }
    const [nueva] = await tx.insert(empresa).values(datos).returning({ id: empresa.id });
    return { resultado: undefined, entidadId: nueva.id, antes: null, despues: datos };
  });
}

export async function editarProyecto(
  db: Db,
  actor: Actor,
  proyectoId: string,
  input: ProyectoInput & { planoSvg?: string },
): Promise<void> {
  exigir(actor, "config.editar");
  const { planoSvg, ...resto } = input;
  const datos = validar(ProyectoSchema, resto);
  const plano = planoSvg === undefined ? undefined : sanitizarSvg(validar(z.string().min(1, "es obligatorio"), planoSvg));
  await conAuditoria(db, actor, { accion: "editarProyecto", entidad: "proyecto" }, async (tx) => {
    const [actual] = await tx.select().from(proyecto).where(eq(proyecto.id, proyectoId));
    if (!actual) throw new NoEncontrado("Proyecto no encontrado");
    const planoCambiado = plano !== undefined && plano !== actual.planoSvg;
    await tx.update(proyecto).set(planoCambiado ? { ...datos, planoSvg: plano } : datos).where(eq(proyecto.id, proyectoId));
    // La bitácora no guarda el SVG (pesa mucho): solo los campos editables y, si cambió el plano, una marca.
    const antes = Object.fromEntries(Object.keys(datos).map((k) => [k, actual[k as keyof typeof actual]]));
    return { resultado: undefined, entidadId: proyectoId, antes, despues: planoCambiado ? { ...datos, planoSvgCambiado: true } : datos };
  });
}

export async function crearProyecto(
  db: Db,
  actor: Actor,
  input: ProyectoInput & { planoSvg: string },
): Promise<{ id: string; lotesCreados: number }> {
  exigir(actor, "proyecto.crear");
  const { planoSvg, ...resto } = input;
  const datos = validar(ProyectoSchema, resto);
  const svg = sanitizarSvg(validar(z.string().min(1, "es obligatorio"), planoSvg));
  return conAuditoria(db, actor, { accion: "crearProyecto", entidad: "proyecto" }, async (tx) => {
    const [p] = await tx.insert(proyecto).values({ ...datos, planoSvg: svg }).returning({ id: proyecto.id });
    const lotes = lotesDeSvg(svg);
    if (lotes.length) await tx.insert(lote).values(lotes.map((l) => nuevoLote(p.id, l)));
    return { resultado: { id: p.id, lotesCreados: lotes.length }, entidadId: p.id, despues: { ...datos, lotesCreados: lotes.length } };
  });
}

export async function reemplazarPlano(db: Db, actor: Actor, proyectoId: string, svg: string): Promise<{ lotesCreados: number }> {
  exigir(actor, "proyecto.crear");
  const plano = sanitizarSvg(validar(z.string().min(1, "es obligatorio"), svg));
  return conAuditoria(db, actor, { accion: "reemplazarPlano", entidad: "proyecto" }, async (tx) => {
    const [p] = await tx.select({ id: proyecto.id }).from(proyecto).where(eq(proyecto.id, proyectoId));
    if (!p) throw new NoEncontrado("Proyecto no encontrado");
    const existentes = new Set((await tx.select({ codigo: lote.codigo }).from(lote).where(eq(lote.proyectoId, proyectoId))).map((l) => l.codigo));
    const nuevos = lotesDeSvg(plano).filter((l) => !existentes.has(l.codigo));
    await tx.update(proyecto).set({ planoSvg: plano }).where(eq(proyecto.id, proyectoId));
    if (nuevos.length) await tx.insert(lote).values(nuevos.map((l) => nuevoLote(proyectoId, l)));
    return { resultado: { lotesCreados: nuevos.length }, entidadId: proyectoId, despues: { lotesCreados: nuevos.length } };
  });
}

export async function editarLote(db: Db, actor: Actor, proyectoId: string, codigo: string, cambios: CambiosLote): Promise<void> {
  exigir(actor, "lote.editar");
  const datos = validar(CambiosLoteSchema, cambios);
  await conAuditoria(db, actor, { accion: "editarLote", entidad: "lote" }, async (tx) => {
    const [antes] = await tx.select().from(lote).where(and(eq(lote.proyectoId, proyectoId), eq(lote.codigo, codigo)));
    if (!antes) throw new NoEncontrado(`Lote ${codigo} no encontrado`);
    if (typeof datos.etapaId === "string") {
      const ok = /^[0-9a-f-]{36}$/i.test(datos.etapaId);
      const [e] = ok ? await tx.select({ id: etapa.id }).from(etapa).where(and(eq(etapa.id, datos.etapaId), eq(etapa.proyectoId, proyectoId))) : [];
      if (!e) throw new NoEncontrado("Etapa no encontrada");
    }
    if (Object.keys(datos).length) await tx.update(lote).set(datos).where(eq(lote.id, antes.id));
    const claves = Object.keys(datos) as (keyof typeof datos)[];
    const previo = Object.fromEntries(claves.map((k) => [k, antes[k]]));
    return { resultado: undefined, entidadId: antes.id, antes: previo, despues: datos };
  });
}

export function esViolacionUnica(e: unknown): boolean {
  const err = e as { code?: string; cause?: unknown } | null;
  return !!err && (err.code === "23505" || (!!err.cause && esViolacionUnica(err.cause)));
}

/** Nombre de la restricción violada (23505), buscando también en `cause`; undefined si no aplica. */
export function restriccionViolada(e: unknown): string | undefined {
  const err = e as { code?: string; constraint?: string; cause?: unknown } | null;
  if (!err) return undefined;
  if (err.code === "23505") return err.constraint;
  return err.cause ? restriccionViolada(err.cause) : undefined;
}

export async function crearCliente(db: Db, actor: Actor, input: Omit<Cliente, "id">): Promise<{ id: string }> {
  exigir(actor, "cliente.crear");
  const datos = validar(ClienteSchema, input);
  try {
    return await conAuditoria(db, actor, { accion: "crearCliente", entidad: "cliente" }, async (tx) => {
      const [dup] = await tx.select({ id: cliente.id }).from(cliente).where(eq(cliente.documento, datos.documento));
      if (dup) throw new ErrorNegocio("Ya existe un cliente con ese documento");
      const [c] = await tx.insert(cliente).values({ ...datos, creadoPor: actor.usuarioId }).returning({ id: cliente.id });
      return { resultado: { id: c.id }, entidadId: c.id, despues: datos };
    });
  } catch (e) {
    if (esViolacionUnica(e)) throw new ErrorNegocio("Ya existe un cliente con ese documento");
    throw e;
  }
}

const SeparacionSchema = z.object({
  proyectoId: z.string().min(1),
  codigo: texto,
  clienteId: z.string().min(1),
  valor: z.number().int().min(0),
  hoy: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "debe ser AAAA-MM-DD"),
});
export type SeparacionInput = z.infer<typeof SeparacionSchema>;

/** Busca el lote y lo bloquea (`FOR UPDATE`) hasta el fin de la transacción: serializa separar/vender. */
export async function buscarLote(tx: Db, proyectoId: string, codigo: string) {
  const [l] = await tx.select().from(lote).where(and(eq(lote.proyectoId, proyectoId), eq(lote.codigo, codigo))).for("update");
  if (!l) throw new NoEncontrado(`Lote ${codigo} no encontrado`);
  return l;
}

export async function separarLote(db: Db, actor: Actor, input: SeparacionInput): Promise<{ id: string }> {
  exigir(actor, "separar");
  const d = validar(SeparacionSchema, input);
  try {
    return await conAuditoria(db, actor, { accion: "separarLote", entidad: "separacion" }, async (tx) => {
      const l = await buscarLote(tx, d.proyectoId, d.codigo);
      if (l.bloqueado) throw new ErrorNegocio(`El lote ${d.codigo} ya está bloqueado`);
      const [vendido] = await tx.select({ id: ventaLote.id }).from(ventaLote).where(and(eq(ventaLote.loteId, l.id), eq(ventaLote.activa, true)));
      if (vendido) throw new ErrorNegocio(`El lote ${d.codigo} ya está escriturado`);
      const [separado] = await tx.select({ id: separacion.id }).from(separacion).where(and(eq(separacion.loteId, l.id), eq(separacion.estado, "activa")));
      if (separado) throw new ErrorNegocio(`El lote ${d.codigo} ya está separado`);
      const [p] = await tx.select({ condiciones: proyecto.condiciones }).from(proyecto).where(eq(proyecto.id, d.proyectoId));
      const fila = {
        loteId: l.id, clienteId: d.clienteId, asesorId: actor.usuarioId, fecha: d.hoy, valor: d.valor,
        vence: addDays(d.hoy, p.condiciones.diasSeparacion), estado: "activa" as const,
      };
      const [s] = await tx.insert(separacion).values(fila).returning({ id: separacion.id });
      return { resultado: { id: s.id }, entidadId: s.id, despues: { ...fila, codigo: d.codigo } };
    });
  } catch (e) {
    // Carrera: el índice parcial único (separacion_lote_activa_uq) rechazó la segunda separación.
    if (esViolacionUnica(e)) throw new ErrorNegocio(`El lote ${d.codigo} ya está separado`);
    throw e;
  }
}

export async function liberarSeparacion(db: Db, actor: Actor, input: { proyectoId: string; codigo: string }): Promise<void> {
  exigir(actor, "separar");
  const d = validar(z.object({ proyectoId: z.string().min(1), codigo: texto }), input);
  await conAuditoria(db, actor, { accion: "liberarSeparacion", entidad: "separacion" }, async (tx) => {
    const l = await buscarLote(tx, d.proyectoId, d.codigo);
    const [s] = await tx.select().from(separacion).where(and(eq(separacion.loteId, l.id), eq(separacion.estado, "activa")));
    if (!s) throw new ErrorNegocio(`El lote ${d.codigo} no tiene una separación activa`);
    if (actor.rol !== "gerencia" && s.asesorId !== actor.usuarioId) {
      throw new SinPermiso("Solo el asesor que separó el lote o gerencia puede liberarlo");
    }
    await tx.update(separacion).set({ estado: "liberada" }).where(eq(separacion.id, s.id));
    return { resultado: undefined, entidadId: s.id, antes: { estado: "activa" }, despues: { estado: "liberada" } };
  });
}
