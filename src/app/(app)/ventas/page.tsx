"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { MODELO_LABEL, cop, fecha, millones } from "@/lib/format";
import { describeLotes, useStore } from "@/lib/store";
import { pagosSinVoucher } from "@/lib/medios-pago";
import { BadgeCartera, Card, PageHeader, Stat, inputCls } from "@/components/ui";

type Filtro = "todas" | "al_dia" | "mora" | "pagadas" | "sin_firmar";

export default function Ventas() {
  const s = useStore();
  const [q, setQ] = useState("");
  const [filtro, setFiltro] = useState<Filtro>("todas");
  const [etapaFiltro, setEtapaFiltro] = useState("");
  const etapasDe = (v: { loteIds: string[] }) => [...new Set(v.loteIds.map((id) => s.lotes.find((l) => l.id === id)?.etapaId ?? null))];
  const nombresEtapa = (v: { loteIds: string[] }) => etapasDe(v).flatMap((id) => s.etapas.filter((e) => e.id === id).map((e) => e.nombre)).join(" / ") || "—";

  const filas = useMemo(
    () => s.ventas.flatMap((v) => { const c = s.cliente(v.clienteId); return c ? [{ v, r: s.resumenVenta(v), c }] : []; }).sort((a, b) => b.v.fecha.localeCompare(a.v.fecha)),
    [s],
  );
  const visibles = filas.filter(({ v, r, c }) => {
    const t = q.toLowerCase();
    if (t && !`${c.nombre} ${c.documento} ${v.loteIds.join(" ")} ${v.codigo}`.toLowerCase().includes(t)) return false;
    if (etapaFiltro && !etapasDe(v).includes(etapaFiltro)) return false;
    if (filtro === "mora") return r.cuotasVencidas > 0;
    if (filtro === "al_dia") return r.cuotasVencidas === 0 && r.saldoCapital > 0;
    if (filtro === "pagadas") return r.saldoCapital === 0;
    if (filtro === "sin_firmar") return !v.promesaFirmadaEl;
    return true;
  });

  const cartera = filas.reduce((a, f) => a + f.r.saldoCapital, 0);
  const mora = filas.filter((f) => f.r.cuotasVencidas > 0);

  return (
    <>
      <PageHeader title="Ventas y cartera" subtitle="Promesas de compraventa con su saldo y estado de pagos." />

      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Promesas" value={filas.length} />
        <Stat label="Cartera (saldo del precio)" value={millones(cartera)} />
        <Stat label="Ventas en mora" value={mora.length} tone="danger" hint={millones(mora.reduce((a, f) => a + f.r.totalParaPonerseAlDia, 0)) + " vencido + mora"} />
        <Stat label="Pagado" value={filas.filter((f) => f.r.saldoCapital === 0).length} tone="good" />
      </div>

      <Card>
        <div className="mb-4 flex flex-wrap gap-3">
          <input className={`${inputCls} max-w-xs`} placeholder="Buscar cliente, cédula, lote o código…" value={q} onChange={(e) => setQ(e.target.value)} />
          <div className="flex rounded-lg bg-black/5 p-1 text-sm">
            {(["todas", "al_dia", "mora", "pagadas", "sin_firmar"] as Filtro[]).map((f) => (
              <button key={f} onClick={() => setFiltro(f)} className={`rounded-md px-3 py-1 ${filtro === f ? "bg-white font-semibold shadow-sm" : "text-black/55"}`}>
                {{ todas: "Todas", al_dia: "Al día", mora: "En mora", pagadas: "Pagado", sin_firmar: "Sin firmar" }[f]}
              </button>
            ))}
          </div>
          {s.etapas.length > 0 && (
            <select aria-label="Filtrar por etapa" className={`${inputCls} max-w-48`} value={etapaFiltro} onChange={(e) => setEtapaFiltro(e.target.value)}>
              <option value="">Todas las etapas</option>
              {s.etapas.map((e) => <option key={e.id} value={e.id}>{e.nombre}</option>)}
            </select>
          )}
        </div>
        <div className="overflow-x-auto">
          <table className="num w-full min-w-[900px] text-sm">
            <thead className="text-left text-xs text-black/50">
              <tr className="border-b border-black/8">
                <th className="py-2 pr-3">Código</th>
                <th className="py-2 pr-3">Cliente</th>
                <th className="py-2 pr-3">Lote</th>
                {s.etapas.length > 0 && <th className="py-2 pr-3">Etapa</th>}
                <th className="py-2 pr-3">Modelo</th>
                <th className="py-2 pr-3">Fecha</th>
                <th className="py-2 pr-3 text-right">Precio</th>
                <th className="py-2 pr-3 text-right">Saldo</th>
                <th className="py-2 pr-3">En proceso de escrituras</th>
                <th className="py-2 pr-3">Promesa</th>
                <th className="py-2">Estado</th>
              </tr>
            </thead>
            <tbody>
              {visibles.map(({ v, r, c }) => (
                <tr key={v.id} className="border-b border-black/5 hover:bg-brand-50/50">
                  <td className="py-2.5 pr-3"><Link href={`/ventas/${v.id}`} className="font-semibold text-brand-700 hover:underline">{v.codigo}</Link></td>
                  <td className="py-2.5 pr-3"><div className="font-medium">{c.nombre}</div><div className="text-xs text-black/45">CC {c.documento}</div></td>
                  <td className="py-2.5 pr-3">{describeLotes(v.loteIds)}</td>
                  {s.etapas.length > 0 && <td className="py-2.5 pr-3 text-black/60">{nombresEtapa(v)}</td>}
                  <td className="py-2.5 pr-3">{MODELO_LABEL[v.modelo]}</td>
                  <td className="py-2.5 pr-3">{fecha(v.fecha)}</td>
                  <td className="py-2.5 pr-3 text-right">{cop(v.precio - v.descuento)}</td>
                  <td className="py-2.5 pr-3 text-right font-semibold">{cop(r.saldoCapital)}</td>
                  <td className="py-2.5 pr-3">{r.saldoCapital === 0 ? <span className="font-semibold text-blue-800">En proceso de escrituras</span> : r.proximaCuota ? <><div>{cop(r.proximaCuota.valor - r.proximaCuota.pagado)}</div><div className="text-xs text-black/45">{fecha(r.proximaCuota.fecha)}</div></> : "—"}</td>
                  <td className="py-2.5 pr-3">
                    {v.promesaFirmadaEl ? <span className="text-emerald-700">Firmada {fecha(v.promesaFirmadaEl)}</span> : <span className="font-semibold text-red-700">Sin firmar</span>}
                    {v.promesaFirmadaId ? (
                      <a href={`/api/documentos/${v.promesaFirmadaId}`} target="_blank" rel="noreferrer" title="Ver la promesa firmada escaneada" aria-label={`Promesa firmada escaneada de ${v.codigo}`} className="ml-1.5">📎</a>
                    ) : (
                      <div className="text-[11px] font-semibold text-red-700">Falta escaneo</div>
                    )}
                  </td>
                  <td className="py-2.5">
                    {r.saldoCapital === 0 ? <span className="rounded-full bg-blue-100 px-2.5 py-0.5 text-xs font-semibold text-blue-800">Pagado</span> : <BadgeCartera diasMora={r.diasMora} />}
                    {pagosSinVoucher(v.pagos).length > 0 && <div className="mt-1"><span className="rounded-full bg-red-100 px-2 py-0.5 text-[11px] font-bold text-red-700">Falta voucher</span></div>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {visibles.length === 0 && <p className="py-6 text-center text-sm text-black/50">Sin resultados.</p>}
        </div>
      </Card>
    </>
  );
}
