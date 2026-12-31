"use client";

import Link from "next/link";
import { useState } from "react";
import { cop, num } from "@/lib/format";
import { useStore } from "@/lib/store";
import type { EstadoLote } from "@/lib/types";
import { BadgeLote, Card, LOTE_LABEL, PageHeader, inputCls } from "@/components/ui";
import { SIN_ETAPA } from "@/lib/etapas";

export default function Lotes() {
  const s = useStore();
  const [estado, setEstado] = useState<EstadoLote | "">("");
  const [mz, setMz] = useState("");
  const manzanas = [...new Set(s.lotesEtapa.map((l) => l.manzana))];
  const nombreEtapa = s.etapaSeleccionada === SIN_ETAPA ? "Sin etapa" : s.etapas.find((e) => e.id === s.etapaSeleccionada)?.nombre;
  const filas = s.lotesEtapa.filter((l) => (!estado || s.estadoLote(l) === estado) && (!mz || l.manzana === mz));

  return (
    <>
      <PageHeader title="Lotes" subtitle={`${s.proyecto.nombre}${nombreEtapa ? ` · ${nombreEtapa}` : ""} · ${s.lotesEtapa.length} lotes · matrícula global ${s.proyecto.matriculaGlobal}`} actions={<><Link href="/simulador" className="rounded-lg border border-black/15 bg-white px-4 py-2 text-sm font-semibold hover:bg-black/5">Tabla de amortización</Link><Link href="/lotes/informe" className="rounded-lg border border-black/15 bg-white px-4 py-2 text-sm font-semibold hover:bg-black/5">Informe por etapa</Link></>} />
      <Card>
        <div className="mb-4 flex flex-wrap gap-3">
          <select className={`${inputCls} max-w-48`} value={mz} onChange={(e) => setMz(e.target.value)}>
            <option value="">Todas las manzanas</option>
            {manzanas.map((m) => <option key={m} value={m}>Manzana {m}</option>)}
          </select>
          <select className={`${inputCls} max-w-48`} value={estado} onChange={(e) => setEstado(e.target.value as EstadoLote | "")}>
            <option value="">Todos los estados</option>
            {["disponible", "separado", "vendido", "bloqueado"].map((e) => <option key={e} value={e}>{LOTE_LABEL[e as EstadoLote]}</option>)}
          </select>
          <span className="self-center text-sm text-black/50">{filas.length} lotes</span>
        </div>
        <div className="overflow-x-auto">
          <table className="num w-full min-w-[760px] text-sm">
            <thead className="text-left text-xs text-black/50">
              <tr className="border-b border-black/8">
                <th className="py-2">Lote</th><th>Manzana</th><th>Etapa</th><th className="text-right">Área</th><th className="text-right">Medidas</th><th>Tipo</th><th className="pl-4">Matrícula</th><th className="text-right">Valor</th><th className="pl-4">Estado</th><th>Comprador</th><th />
              </tr>
            </thead>
            <tbody>
              {filas.map((l) => {
                const v = s.ventaPorLote.get(l.id);
                const sep = s.sepPorLote.get(l.id);
                const cli = v ? s.cliente(v.clienteId) : sep ? s.cliente(sep.clienteId) : null;
                return (
                  <tr key={l.id} className="border-b border-black/5 hover:bg-brand-50/50">
                    <td className="py-2.5"><Link href={`/mapa?lote=${l.id}`} className="font-semibold text-brand-700 hover:underline">{l.id}</Link></td>
                    <td>{l.manzana}</td>
                    <td className="text-black/60">{s.etapas.find((e) => e.id === l.etapaId)?.nombre ?? "—"}</td>
                    <td className="text-right">{num(l.area)} m²</td>
                    <td className="text-right">{l.frente} × {l.fondo} m</td>
                    <td>{l.esquinero ? "Esquinero" : "Medianero"}</td>
                    <td className="pl-4 text-black/55">{l.matricula}</td>
                    <td className="text-right font-semibold">{cop(l.precio)}</td>
                    <td className="pl-4"><BadgeLote estado={s.estadoLote(l)} /></td>
                    <td>{cli ? (v ? <Link href={`/ventas/${v.id}`} className="hover:underline">{cli.nombre}</Link> : cli.nombre) : sep ? <span className="text-black/50">Separado (otro asesor)</span> : <span className="text-black/30">—</span>}</td>
                    <td className="whitespace-nowrap text-right text-xs font-semibold text-brand-700 [&>a]:ml-3 [&>a]:hover:underline">
                      <Link href={`/lotes/${l.id}/ficha`}>Ficha</Link>
                      <Link href={`/lotes/${l.id}/ficha#tabla`}>Tabla</Link>
                      {v && <Link href={`/ventas/${v.id}/promesa`}>Promesa</Link>}
                      {s.estadoLote(l) === "disponible" && s.puede("vender") && <Link href={`/ventas/nueva?lote=${l.id}`} className="rounded-md bg-brand-500 px-2 py-1 text-white hover:bg-brand-600">Nueva promesa</Link>}
                      {s.puede("lote.editar") && <Link href={`/lotes/${l.id}/editar`}>Editar</Link>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  );
}
