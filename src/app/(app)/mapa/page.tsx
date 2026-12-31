"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useCallback, useMemo, useState } from "react";
import { addDays } from "@/lib/finance";
import { cop, fecha, num, parseMonto } from "@/lib/format";
import { ErrorForm, useEnvio, useStore } from "@/lib/store";
import type { EstadoLote } from "@/lib/types";
import { Leyenda, Plano } from "@/components/Plano";
import { BadgeCartera, BadgeLote, Button, Card, Field, LOTE_LABEL, Modal, PageHeader, inputCls } from "@/components/ui";

const ESTADOS: EstadoLote[] = ["disponible", "separado", "vendido", "bloqueado"];

export default function MapaPage() {
  return (
    <Suspense>
      <Mapa />
    </Suspense>
  );
}

function Mapa() {
  const s = useStore();
  const params = useSearchParams();
  const [sel, setSel] = useState<string | null>(params.get("lote"));
  const [hover, setHover] = useState<string | null>(null);
  const [filtro, setFiltro] = useState<Set<EstadoLote>>(new Set(ESTADOS));
  const [archivo, setArchivo] = useState<string | null>(null);
  const [separar, setSeparar] = useState(false);
  const plano = useEnvio();

  const lotesPorId = useMemo(() => new Map(s.lotes.map((l) => [l.id, l])), [s.lotes]);
  const estadoDe = useCallback((id: string) => { const l = lotesPorId.get(id); return l && s.estadoLote(l); }, [lotesPorId, s]);
  const enEtapa = useCallback((id: string) => { const l = lotesPorId.get(id); return !!l && s.enEtapa(l); }, [lotesPorId, s]);
  const visible = useCallback((id: string) => { const e = estadoDe(id); return !!e && filtro.has(e); }, [estadoDe, filtro]);

  const conteo = useMemo(() => {
    const c: Record<EstadoLote, number> = { disponible: 0, separado: 0, vendido: 0, bloqueado: 0 };
    s.lotesEtapa.forEach((l) => c[s.estadoLote(l)]++);
    return c;
  }, [s]);

  const mostrar = hover ?? sel;
  const lote = mostrar ? lotesPorId.get(mostrar) : undefined;

  const descargarPlano = () => {
    const url = URL.createObjectURL(new Blob([s.planoSvg], { type: "image/svg+xml" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "plano.svg";
    a.click();
    URL.revokeObjectURL(url);
  };

  const cargarPlano = async (f: File) => {
    const r = await plano.enviar(async () => s.dispatch({ type: "reemplazarPlano", svg: await f.text() }));
    if (r.ok) setArchivo(f.name);
  };

  return (
    <>
      <PageHeader
        title={`Mapa de lotes · ${s.proyecto.nombre}`}
        subtitle="Pasa el mouse o haz clic en un lote para ver su ficha, venderlo o separarlo."
        actions={
          <>
            {s.puede("proyecto.crear") && (
              <label className={`inline-flex items-center gap-2 rounded-lg border border-black/12 bg-white px-4 py-2 text-sm font-semibold hover:bg-black/3 ${plano.pendiente ? "cursor-wait opacity-50" : "cursor-pointer"}`}>
                {plano.pendiente ? "Cargando plano…" : "Cargar plano SVG (CAD)"}
                <input type="file" accept=".svg,image/svg+xml" className="hidden" disabled={plano.pendiente} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void cargarPlano(f); }} />
              </label>
            )}
            {s.planoSvg && <Button variant="ghost" onClick={descargarPlano}>Descargar SVG del plano</Button>}
          </>
        }
      />

      {plano.error && <div className="mb-4"><ErrorForm error={plano.error} /></div>}
      {archivo && (
        <div className="mb-4 flex items-center justify-between rounded-lg bg-blue-50 px-4 py-2 text-sm text-blue-900">
          <span>Plano reemplazado con <b>{archivo}</b>. Se colorean las figuras cuyo id es un código de lote (ej. <code>G-07</code>); los códigos nuevos se crearon como lotes.</span>
          <button className="font-semibold underline" onClick={() => setArchivo(null)}>Cerrar</button>
        </div>
      )}

      <div className="grid gap-6 xl:grid-cols-[1fr_360px]">
        <Card>
          <div className="mb-4 flex flex-wrap items-center gap-2">
            {ESTADOS.map((e) => {
              const on = filtro.has(e);
              return (
                <button key={e} onClick={() => setFiltro((f) => { const n = new Set(f); if (on) n.delete(e); else n.add(e); return n; })} className={`rounded-full border px-3 py-1 text-xs font-semibold transition ${on ? "border-black/15 bg-white" : "border-transparent bg-black/5 text-black/35 line-through"}`}>
                  {LOTE_LABEL[e]}
                </button>
              );
            })}
            <div className="ml-auto"><Leyenda conteo={conteo} /></div>
          </div>
          {s.lotesEtapa.length === 0 ? (
            <div className="rounded-xl border border-dashed border-black/15 px-6 py-16 text-center text-sm text-black/55">
              <p className="font-semibold text-black/70">Esta etapa todavía no tiene lotes</p>
              <p className="mt-1">
                {s.puede("config.editar")
                  ? <>Asígnale manzanas en <Link href="/config/proyecto" className="underline">Configuración del proyecto</Link>, o elige otra etapa en el menú.</>
                  : "Elige otra etapa en el menú."}
              </p>
            </div>
          ) : (
            <Plano svg={s.planoSvg} estadoDe={estadoDe} seleccionado={sel} visible={visible} enEtapa={enEtapa} onSelect={(id) => setSel((x) => (x === id ? null : id))} onHover={setHover} />
          )}
        </Card>

        <Card
          title={lote ? `Lote ${lote.numero} · Manzana ${lote.manzana}` : "Detalle del lote"}
          actions={sel && <button type="button" onClick={() => setSel(null)} className="rounded-lg px-2 py-1 text-xs font-semibold text-black/60 hover:bg-black/5">Quitar selección</button>}
        >
          {!lote ? <p className="text-sm text-black/50">Selecciona un lote en el plano.</p> : <DetalleLote id={lote.id} onSeparar={() => setSeparar(true)} />}
        </Card>
      </div>

      {sel && <SepararModal open={separar} loteId={sel} onClose={() => setSeparar(false)} />}
    </>
  );
}

function DetalleLote({ id, onSeparar }: { id: string; onSeparar: () => void }) {
  const s = useStore();
  const lote = s.lote(id);
  const estado = s.estadoLote(lote);
  const venta = s.ventaPorLote.get(id);
  const sep = s.sepPorLote.get(id);
  const r = venta && s.resumenVenta(venta);
  const sepCliente = sep && s.cliente(sep.clienteId);
  const liberar = useEnvio();

  return (
    <div className="space-y-4 text-sm">
      <div className="flex items-center justify-between">
        <span className="text-black/55">{lote.esquinero ? "Esquinero" : "Medianero"} · {lote.matricula}</span>
        <BadgeLote estado={estado} />
      </div>
      <dl className="grid grid-cols-3 gap-2">
        <div className="rounded-lg bg-black/4 p-2.5"><dt className="text-xs text-black/50">Área</dt><dd className="num font-bold">{num(lote.area)} m²</dd></div>
        <div className="rounded-lg bg-black/4 p-2.5"><dt className="text-xs text-black/50">Norte / Sur</dt><dd className="num font-bold">{lote.frente} m</dd></div>
        <div className="rounded-lg bg-black/4 p-2.5"><dt className="text-xs text-black/50">Or. / Occ.</dt><dd className="num font-bold">{lote.fondo} m</dd></div>
        <div className="col-span-3 rounded-lg bg-brand-50 p-3"><dt className="text-xs text-brand-700">Valor del lote</dt><dd className="num text-xl font-extrabold text-brand-700">{cop(lote.precio)}</dd></div>
      </dl>
      <div className="rounded-lg border border-black/8 p-3 text-xs leading-5">
        <div className="mb-1 font-semibold text-black/60">Linderos</div>
        <div><b>Norte:</b> {lote.linderos.norte}</div>
        <div><b>Sur:</b> {lote.linderos.sur}</div>
        <div><b>Oriente:</b> {lote.linderos.oriente}</div>
        <div><b>Occidente:</b> {lote.linderos.occidente}</div>
      </div>
      <Link href={`/lotes/${id}/ficha`} className="block rounded-lg border border-black/12 py-2 text-center font-semibold hover:bg-black/3">Ver ficha técnica del lote</Link>
      {s.puede("lote.editar") && <Link href={`/lotes/${id}/editar`} className="block rounded-lg border border-black/12 py-2 text-center font-semibold hover:bg-black/3">Editar lote</Link>}

      {venta && r && (
        <div className="space-y-2 rounded-lg border border-black/8 p-3">
          <div className="flex items-center justify-between"><span className="text-black/55">Comprador</span><b className="text-right">{s.cliente(venta.clienteId)?.nombre}</b></div>
          <div className="flex items-center justify-between"><span className="text-black/55">Saldo del precio</span><b className="num">{cop(r.saldoCapital)}</b></div>
          <div className="flex items-center justify-between"><span className="text-black/55">Cartera</span>{r.saldoCapital === 0 ? <b className="text-emerald-700">Pagado</b> : <BadgeCartera diasMora={r.diasMora} />}</div>
          <Link href={`/ventas/${venta.id}`} className="mt-2 block rounded-lg bg-ink py-2 text-center font-semibold text-white hover:bg-black">Ver promesa {venta.codigo}</Link>
        </div>
      )}

      {sep && (sepCliente ? (
        <div className="space-y-2 rounded-lg border border-amber-200 bg-amber-50 p-3">
          <div className="flex justify-between"><span className="text-black/55">Separado por</span><b>{sepCliente.nombre}</b></div>
          <div className="flex justify-between"><span className="text-black/55">Valor separación</span><b className="num">{cop(sep.valor)}</b></div>
          <div className="flex justify-between"><span className="text-black/55">Vence</span><b className={sep.vence < addDays(s.hoy, 5) ? "text-red-700" : ""}>{fecha(sep.vence)}</b></div>
          {s.puede("separar") && (
            <div className="flex gap-2 pt-1">
              {s.puede("vender") && <Link href={`/ventas/nueva?lote=${id}&cliente=${sep.clienteId}`} className="flex-1 rounded-lg bg-brand-500 py-2 text-center font-semibold text-white hover:bg-brand-600">Firmar promesa</Link>}
              <Button variant="secondary" disabled={liberar.pendiente} onClick={() => liberar.enviar(() => s.dispatch({ type: "liberar", loteId: id }))}>Liberar</Button>
            </div>
          )}
          <ErrorForm error={liberar.error} />
        </div>
      ) : (
        <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-black/60">Separado (otro asesor) · vence {fecha(sep.vence)}</p>
      ))}

      {estado === "disponible" && (s.puede("vender") || s.puede("separar")) && (
        <div className="flex gap-2">
          {s.puede("vender") && <Link href={`/ventas/nueva?lote=${id}`} className="flex-1 rounded-lg bg-brand-500 py-2 text-center font-semibold text-white hover:bg-brand-600">Vender</Link>}
          {s.puede("separar") && <Button variant="secondary" className="flex-1" onClick={onSeparar}>Separar</Button>}
        </div>
      )}
      {estado === "bloqueado" && <p className="rounded-lg bg-black/4 p-3 text-black/60">Lote bloqueado por gerencia (no disponible para la venta).</p>}
    </div>
  );
}

function SepararModal({ open, loteId, onClose }: { open: boolean; loteId: string; onClose: () => void }) {
  const s = useStore();
  const [cliente, setCliente] = useState(s.clientes[0]?.id ?? "");
  const [valor, setValor] = useState("2.000.000");
  const { pendiente, error, enviar } = useEnvio();
  const separar = async () => {
    const r = await enviar(() => s.dispatch({ type: "separar", loteId, clienteId: cliente, valor: parseMonto(valor) }));
    if (r.ok) onClose();
  };
  return (
    <Modal open={open} onClose={onClose} title={`Separar lote ${loteId}`}>
      <div className="space-y-4">
        <Field label="Cliente">
          <select className={inputCls} value={cliente} onChange={(e) => setCliente(e.target.value)}>
            {s.clientes.map((c) => <option key={c.id} value={c.id}>{c.nombre} · CC {c.documento}</option>)}
          </select>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Valor de separación"><input className={inputCls} value={valor} onChange={(e) => setValor(e.target.value)} /></Field>
          <Field label="Vigencia"><div className="py-2 text-sm">{s.condiciones.diasSeparacion} días · vence {fecha(addDays(s.hoy, s.condiciones.diasSeparacion))}</div></Field>
        </div>
        <ErrorForm error={error} />
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>Cancelar</Button>
          <Button disabled={pendiente || !cliente} onClick={separar}>Separar lote</Button>
        </div>
      </div>
    </Modal>
  );
}
