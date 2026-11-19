import Link from "next/link";
import { notFound } from "next/navigation";
import { Button, Card, Empty, Field, PageHeader, inputCls } from "@/components/ui";
import { getDb } from "@/db";
import { diferencias } from "@/lib/diff";
import { cargarBitacora, opcionesBitacora } from "@/modules/lectura";
import { puede } from "@/modules/permisos";
import { actorActual } from "@/server/sesion";

export const dynamic = "force-dynamic";

type Params = { desde?: string; hasta?: string; usuario?: string; entidad?: string; pagina?: string };

const momento = new Intl.DateTimeFormat("es-CO", { dateStyle: "short", timeStyle: "medium", timeZone: "America/Bogota" });

export default async function BitacoraPage({ searchParams }: { searchParams: Promise<Params> }) {
  const actor = await actorActual();
  if (!puede(actor.rol, "bitacora.ver")) notFound();
  const q = await searchParams;
  const db = getDb();
  const filtros = { desde: q.desde || undefined, hasta: q.hasta || undefined, usuarioId: q.usuario || undefined, entidad: q.entidad || undefined };
  const [{ filas, total, pagina, totalPaginas }, opciones] = await Promise.all([
    cargarBitacora(db, actor, { ...filtros, pagina: Number(q.pagina) || 1 }),
    opcionesBitacora(db, actor),
  ]);
  const enlace = (p: number) => {
    const u = new URLSearchParams(Object.entries({ ...q, pagina: String(p) }).filter(([, v]) => v) as [string, string][]);
    return `/config/bitacora?${u}`;
  };

  return (
    <>
      <PageHeader title="Bitácora" subtitle="Quién cambió qué y cuándo (hora de Bogotá). Solo lectura." />
      <Card className="mb-6">
        <form method="get" className="grid gap-3 sm:grid-cols-5">
          <Field label="Desde"><input type="date" name="desde" defaultValue={q.desde} className={inputCls} /></Field>
          <Field label="Hasta"><input type="date" name="hasta" defaultValue={q.hasta} className={inputCls} /></Field>
          <Field label="Usuario">
            <select name="usuario" defaultValue={q.usuario ?? ""} className={inputCls}>
              <option value="">Todos</option>
              {opciones.usuarios.map((u) => <option key={u.id} value={u.id}>{u.nombre}</option>)}
            </select>
          </Field>
          <Field label="Entidad">
            <select name="entidad" defaultValue={q.entidad ?? ""} className={inputCls}>
              <option value="">Todas</option>
              {opciones.entidades.map((e) => <option key={e} value={e}>{e}</option>)}
            </select>
          </Field>
          <div className="flex items-end"><Button type="submit" variant="secondary">Filtrar</Button></div>
        </form>
      </Card>
      <Card title={`${total} registros · página ${pagina} de ${totalPaginas}`}>
        {filas.length === 0 ? (
          <Empty>No hay registros con esos filtros.</Empty>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-sm">
              <thead className="text-left text-xs text-black/50">
                <tr><th className="pb-2">Fecha</th><th>Usuario</th><th>Acción</th><th>Entidad</th><th>Cambios</th></tr>
              </thead>
              <tbody>
                {filas.map((f) => {
                  const cambios = diferencias(f.antes, f.despues);
                  return (
                    <tr key={f.id} className="border-t border-black/6 align-top">
                      <td className="whitespace-nowrap py-2 pr-3">{momento.format(f.at)}</td>
                      <td className="pr-3">{f.usuarioNombre ?? f.usuarioId}</td>
                      <td className="pr-3 font-mono text-xs">{f.accion}</td>
                      <td className="pr-3">{f.entidad}<div className="text-[11px] text-black/40">{f.entidadId}</div></td>
                      <td className="py-2">
                        {cambios.length === 0 ? <span className="text-black/40">—</span> : (
                          <ul className="space-y-0.5">
                            {cambios.map((c) => (
                              <li key={c.ruta} className="text-xs">
                                <span className="font-semibold">{c.ruta}</span>{" "}
                                <span className="rounded bg-red-50 px-1 text-red-800 line-through">{c.antes}</span>{" → "}
                                <span className="rounded bg-emerald-50 px-1 text-emerald-800">{c.despues}</span>
                              </li>
                            ))}
                          </ul>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <nav className="mt-4 flex items-center justify-between text-sm" aria-label="Paginación">
          {pagina > 1 ? <Link href={enlace(pagina - 1)} className="font-semibold text-brand-700 hover:underline">← Anterior</Link> : <span />}
          {pagina < totalPaginas ? <Link href={enlace(pagina + 1)} className="font-semibold text-brand-700 hover:underline">Siguiente →</Link> : <span />}
        </nav>
      </Card>
    </>
  );
}
