"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { cop } from "@/lib/format";
import { COLUMNAS_INTERESES, csvInforme, informeIntereses, type FiltroIntereses } from "@/lib/informe-intereses";
import { describeLotes, useStore } from "@/lib/store";
import { Button, Card, Empty, Field, PageHeader, inputCls } from "@/components/ui";

type Modo = FiltroIntereses["tipo"];

export default function InformeInteresesPage() {
  const s = useStore();
  const [modo, setModo] = useState<Modo>("todos");
  const manzanas = useMemo(() => [...new Set(s.lotes.map((l) => l.manzana))].sort(), [s.lotes]);
  const lotesVendidos = useMemo(() => [...new Set(s.ventas.flatMap((v) => v.loteIds))].sort(), [s.ventas]);
  const [manzana, setManzana] = useState(manzanas[0] ?? "");
  const [loteId, setLoteId] = useState(lotesVendidos[0] ?? "");

  const filtro: FiltroIntereses = modo === "manzana" ? { tipo: "manzana", manzana } : modo === "lote" ? { tipo: "lote", loteId } : { tipo: "todos" };
  const inf = useMemo(() => informeIntereses(s.ventas, s.hoy, s.condiciones.tasaMoraMensual, filtro), [s.ventas, s.hoy, s.condiciones.tasaMoraMensual, modo, manzana, loteId]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!s.puede("ventas.ver_todas")) {
    return (
      <>
        <PageHeader title="Informe de intereses" />
        <Empty>Este informe es para gerencia, cartera y contabilidad.</Empty>
      </>
    );
  }

  const exportar = () => {
    const csv = csvInforme(inf, (id) => s.cliente(id)?.nombre);
    // BOM para que Excel reconozca UTF-8 (tildes y ñ).
    const url = URL.createObjectURL(new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `informe-intereses-${s.hoy}${modo === "manzana" ? `-manzana-${manzana}` : modo === "lote" ? `-lote-${loteId}` : ""}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const th = "whitespace-nowrap px-2 py-2 text-right text-xs font-semibold text-black/55";
  const td = "num whitespace-nowrap px-2 py-2 text-right";

  return (
    <>
      <PageHeader
        title="Informe de intereses"
        subtitle={`${s.proyecto.nombre} · corte a hoy · mora al ${(s.condiciones.tasaMoraMensual * 100).toFixed(2).replace(".", ",")} % mensual`}
        actions={<Button variant="secondary" onClick={exportar} disabled={!inf.filas.length}>Exportar a Excel (CSV)</Button>}
      />

      <Card className="mb-6">
        <div className="flex flex-wrap items-end gap-4">
          <div role="radiogroup" aria-label="Alcance del informe" className="flex flex-wrap gap-2">
            {([["todos", "Todos los lotes"], ["manzana", "Por manzana"], ["lote", "Por lote"]] as [Modo, string][]).map(([k, t]) => (
              <button key={k} type="button" role="radio" aria-checked={modo === k} onClick={() => setModo(k)} className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${modo === k ? "bg-ink text-white" : "bg-black/5 text-black/70 hover:bg-black/10"}`}>
                {t}
              </button>
            ))}
          </div>
          {modo === "manzana" && (
            <div className="w-40">
              <Field label="Manzana">
                <select className={inputCls} value={manzana} onChange={(e) => setManzana(e.target.value)}>
                  {manzanas.map((m) => <option key={m} value={m}>Manzana {m}</option>)}
                </select>
              </Field>
            </div>
          )}
          {modo === "lote" && (
            <div className="w-40">
              <Field label="Lote">
                <select className={inputCls} value={loteId} onChange={(e) => setLoteId(e.target.value)}>
                  {lotesVendidos.map((l) => <option key={l} value={l}>{l}</option>)}
                </select>
              </Field>
            </div>
          )}
        </div>
      </Card>

      <Card title={`${inf.filas.length} ${inf.filas.length === 1 ? "venta" : "ventas"}`}>
        {inf.filas.length === 0 ? (
          <Empty>No hay ventas para este filtro.</Empty>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-black/10">
                  <th className="px-2 py-2 text-left text-xs font-semibold text-black/55">Promesa</th>
                  <th className="px-2 py-2 text-left text-xs font-semibold text-black/55">Cliente · lote(s)</th>
                  {COLUMNAS_INTERESES.map(([k, t]) => <th key={k} className={th}>{t}</th>)}
                </tr>
              </thead>
              <tbody className="divide-y divide-black/5">
                {inf.filas.map((f) => (
                  <tr key={f.ventaId}>
                    <td className="whitespace-nowrap px-2 py-2"><Link href={`/ventas/${f.ventaId}`} className="font-semibold text-brand-700 hover:underline">{f.codigo}</Link></td>
                    <td className="min-w-56 px-2 py-2">
                      <div className="font-medium">{s.cliente(f.clienteId)?.nombre ?? "—"}</div>
                      <div className="text-xs text-black/50">{describeLotes(f.loteIds)}</div>
                    </td>
                    {COLUMNAS_INTERESES.map(([k]) => <td key={k} className={`${td} ${k === "moraCausada" && f[k] > 0 ? "text-red-700" : ""}`}>{cop(f[k])}</td>)}
                  </tr>
                ))}
              </tbody>
              <tfoot className="border-t-2 border-black/15 font-semibold">
                {inf.porManzana.map((m) => (
                  <tr key={m.manzana} className="bg-black/2 text-black/70">
                    <td className="px-2 py-2" colSpan={2}>Manzana {m.manzana} <span className="font-normal text-black/50">({m.ventas} {m.ventas === 1 ? "venta" : "ventas"})</span></td>
                    {COLUMNAS_INTERESES.map(([k]) => <td key={k} className={td}>{cop(m.totales[k])}</td>)}
                  </tr>
                ))}
                <tr className="bg-brand-50">
                  <td className="px-2 py-2" colSpan={2}>Total</td>
                  {COLUMNAS_INTERESES.map(([k]) => <td key={k} className={td}>{cop(inf.totales[k])}</td>)}
                </tr>
              </tfoot>
            </table>
          </div>
        )}
        <p className="mt-4 text-xs text-black/50">
          Intereses corrientes pactados: suma de los intereses del plan vigente (incluye las cuotas ya pagadas). Pendientes = pactados − pagados.
          Intereses de mora causados: los no pagados a la fecha. Capital pagado + saldo de capital = valor de la venta.
        </p>
      </Card>
    </>
  );
}
