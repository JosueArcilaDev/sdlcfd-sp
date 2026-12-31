"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { addDays, addMonths, estadoCuota } from "@/lib/finance";
import { cop, fecha, millones } from "@/lib/format";
import { cuotasDe, describeLotes, useStore } from "@/lib/store";
import { esRecaudo, indicadores } from "@/lib/resumen-detalle";
import type { EstadoLote } from "@/lib/types";
import { Plano, Leyenda } from "@/components/Plano";
import { BadgeCartera, Card, PageHeader, Stat } from "@/components/ui";
import { SIN_ETAPA } from "@/lib/etapas";
import { useRouter } from "next/navigation";
import { DetalleResumen, type Detalle } from "./DetalleResumen";

export default function Dashboard() {
  const s = useStore();
  const router = useRouter();
  const [detalle, setDetalle] = useState<Detalle | null>(null);
  const tarjeta = (k: Detalle) => ({ onClick: () => setDetalle((x) => (x === k ? null : k)), activo: detalle === k, controla: "detalle-resumen" });

  // Todo el inicio (indicadores, mapa y cuadros) es de la etapa elegida en el menú; con «Todas», del proyecto.
  const ventas = useMemo(() => s.ventas.filter((v) => v.loteIds.some((id) => { const l = s.lote(id); return !!l && s.enEtapa(l); })), [s]);

  const d = useMemo(() => {
    // Las cifras de las tarjetas salen de las mismas funciones que arman su detalle (resumen-detalle).
    const { conteo, cartera, valorMora, vendido, recaudoMes } = indicadores({
      lotes: s.lotesEtapa.map((l) => ({ ...l, estado: s.estadoLote(l) })),
      ventas,
      hoy: s.hoy,
      tasaMoraMensual: s.condiciones.tasaMoraMensual,
    });
    const filas = ventas.map((v) => ({ v, r: s.resumenVenta(v) }));
    const mora = filas.filter((f) => f.r.cuotasVencidas > 0).sort((a, b) => b.r.diasMora - a.r.diasMora);
    const pagos = ventas.flatMap((v) => v.pagos.filter(esRecaudo).map((p) => ({ ...p, v })));
    const meses = Array.from({ length: 6 }, (_, i) => addMonths(s.hoy, i - 5).slice(0, 7));
    const recaudo = meses.map((m) => ({ m, total: pagos.filter((p) => p.fecha.startsWith(m)).reduce((a, p) => a + p.monto, 0) }));
    const limite = addDays(s.hoy, 30);
    const proximas = filas
      .flatMap(({ v }) => cuotasDe(v).filter((c) => c.fecha >= s.hoy && c.fecha <= limite && estadoCuota(c, s.hoy) !== "pagada").map((c) => ({ v, c })))
      .sort((a, b) => a.c.fecha.localeCompare(b.c.fecha));
    const ultimos = [...pagos].sort((a, b) => b.fecha.localeCompare(a.fecha)).slice(0, 6);
    const firmadas = ventas.filter((v) => v.promesaFirmadaEl).sort((a, b) => b.promesaFirmadaEl!.localeCompare(a.promesaFirmadaEl!) || b.fecha.localeCompare(a.fecha)).slice(0, 6);
    return { conteo, cartera, mora, valorMora, vendido, recaudoMes, recaudo, proximas, ultimos, firmadas };
  }, [s, ventas]);

  const nombreEtapa = s.etapaSeleccionada === SIN_ETAPA ? "Sin etapa" : s.etapas.find((e) => e.id === s.etapaSeleccionada)?.nombre;
  const maxRec = Math.max(...d.recaudo.map((r) => r.total), 1);
  const mesLbl = (m: string) => new Date(m + "-01T00:00:00Z").toLocaleDateString("es-CO", { month: "short", timeZone: "UTC" }).replace(".", "");

  return (
    <>
      <PageHeader title="Resumen general" subtitle={`${s.proyecto.nombre}${nombreEtapa ? ` · ${nombreEtapa}` : ""} · ${s.proyecto.municipio} · ${s.lotesEtapa.length} lotes`} />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        <Stat {...tarjeta("lotes")} label="Lotes disponibles" value={`${d.conteo.disponible} / ${s.lotesEtapa.length}`} hint={`${d.conteo.separado} separados · ${d.conteo.vendido} escriturados`} />
        <Stat {...tarjeta("vendido")} label="Total vendido" value={millones(d.vendido)} hint={`${ventas.filter((v) => v.promesaFirmadaEl).length} de ${ventas.length} promesas firmadas`} />
        <Stat {...tarjeta("cartera")} label="Cartera por cobrar" value={millones(d.cartera)} hint="Capital pendiente" />
        <Stat {...tarjeta("mora")} label="En mora" value={millones(d.valorMora)} hint={`${d.mora.length} promesas con cuotas vencidas (incluye intereses de mora)`} tone="danger" />
        <Stat {...tarjeta("recaudo")} label="Recaudo del mes" value={millones(d.recaudoMes)} tone="good" hint="Iniciales, cuotas, abonos y gastos" />
      </div>
      {detalle && <DetalleResumen id="detalle-resumen" detalle={detalle} onCerrar={() => setDetalle(null)} />}

      <div className="mt-6 grid gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-3" title="Estado del proyecto" actions={<Link href="/mapa" className="text-xs font-semibold text-brand-600 hover:underline">Abrir mapa →</Link>}>
          <Plano svg={s.planoSvg} estadoDe={(id) => { const l = s.lotes.find((x) => x.id === id); return l && s.estadoLote(l); }} enEtapa={(id) => { const l = s.lotes.find((x) => x.id === id); return !!l && s.enEtapa(l); }} onSelect={(id) => router.push(`/mapa?lote=${id}`)} />
          <div className="mt-4">
            <Leyenda conteo={d.conteo} />
          </div>
        </Card>

        <Card className="lg:col-span-2" title="Recaudo últimos 6 meses">
          <div className="flex h-56 items-end gap-3">
            {d.recaudo.map((r) => (
              <div key={r.m} className="flex flex-1 flex-col items-center gap-2">
                <div className="num text-[11px] text-black/55">{(r.total / 1_000_000).toFixed(1)}M</div>
                <div className="w-full rounded-t-md bg-ink" style={{ height: `${Math.max(4, (r.total / maxRec) * 170)}px` }} />
                <div className="text-xs capitalize text-black/55">{mesLbl(r.m)}</div>
              </div>
            ))}
          </div>
        </Card>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2 2xl:grid-cols-4">
        <Card title="Clientes en mora" className="lg:col-span-1">
          {d.mora.length > 0 && (
            <div role="status" aria-label="Promesas de clientes en mora" className="mb-2 flex gap-3 rounded-lg bg-black/3 px-3 py-2 text-xs">
              <span><b className="num text-emerald-700">{d.mora.filter(({ v }) => v.promesaFirmadaEl).length}</b> con promesa firmada</span>
              <span>·</span>
              <span><b className="num text-red-700">{d.mora.filter(({ v }) => !v.promesaFirmadaEl).length}</b> sin firmar</span>
            </div>
          )}
          <ul className="divide-y divide-black/5">
            {d.mora.map(({ v, r }) => (
              <li key={v.id}>
                <Link href={`/ventas/${v.id}`} className="flex items-center justify-between gap-2 py-2.5 hover:opacity-75">
                  <div>
                    <div className="text-sm font-medium">{s.cliente(v.clienteId)?.nombre}</div>
                    <div className="text-xs text-black/50">{describeLotes(v.loteIds)} · {r.cuotasVencidas} {r.cuotasVencidas === 1 ? "cuota" : "cuotas"} · <span className="num">{cop(r.totalParaPonerseAlDia)}</span></div>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <BadgeCartera diasMora={r.diasMora} />
                    {v.promesaFirmadaEl ? <span className="text-[11px] font-semibold text-emerald-700">Firmada</span> : <span className="text-[11px] font-semibold text-red-700">Sin firmar</span>}
                  </div>
                </Link>
              </li>
            ))}
            {d.mora.length === 0 && <li className="py-3 text-sm text-black/50">Nadie en mora 🎉</li>}
          </ul>
        </Card>

        <Card title="Vencen en los próximos 30 días">
          <ul className="divide-y divide-black/5">
            {d.proximas.slice(0, 7).map(({ v, c }) => (
              <li key={v.id + c.etiqueta}>
                <Link href={`/ventas/${v.id}`} className="flex items-center justify-between gap-2 py-2.5 hover:opacity-75">
                  <div>
                    <div className="text-sm font-medium">{s.cliente(v.clienteId)?.nombre}</div>
                    <div className="text-xs text-black/50">{describeLotes(v.loteIds)} · {c.tipo === "inicial" ? c.etiqueta : `cuota ${c.n}`}</div>
                  </div>
                  <div className="text-right">
                    <div className="num text-sm font-semibold">{cop(c.valor - c.pagado)}</div>
                    <div className="text-xs text-black/50">{fecha(c.fecha)}</div>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </Card>

        <Card title="Últimos pagos recibidos">
          <ul className="divide-y divide-black/5">
            {d.ultimos.map((p) => (
              <li key={p.id}>
                <Link href={`/ventas/${p.v.id}`} className="flex items-center justify-between gap-2 py-2.5 hover:opacity-75">
                  <div>
                    <div className="text-sm font-medium">{s.cliente(p.v.clienteId)?.nombre}</div>
                    <div className="text-xs text-black/50">
                      {p.recibo} · {p.aplicadoA}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="num text-sm font-semibold text-brand-600">{cop(p.monto)}</div>
                    <div className="text-xs text-black/50">{fecha(p.fecha)}</div>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </Card>

        <Card title="Últimas promesas firmadas">
          {d.firmadas.length === 0 && <p className="text-sm text-black/50">Aún no hay promesas firmadas.</p>}
          <ul className="divide-y divide-black/5">
            {d.firmadas.map((v) => (
              <li key={v.id}>
                <Link href={`/ventas/${v.id}`} className="flex items-center justify-between gap-2 py-2.5 hover:opacity-75">
                  <div>
                    <div className="text-sm font-medium">{s.cliente(v.clienteId)?.nombre}</div>
                    <div className="text-xs text-black/50">{v.loteIds.map((id) => { const l = s.lote(id); return l ? `Lote ${l.numero} · Manzana ${l.manzana}` : id; }).join(" · ")}</div>
                  </div>
                  <div className="text-right text-xs text-black/50">
                    <div className="font-semibold text-black/70">{v.codigo}</div>
                    {fecha(v.promesaFirmadaEl!)}
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </>
  );
}
