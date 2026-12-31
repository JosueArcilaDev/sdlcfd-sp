"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { cop } from "@/lib/format";
import { COLUMNAS_MES, hojasExcel, informeMensual, nombreMes, ultimos12Meses, type Rango } from "@/lib/historial-pagos";
import { COLUMNAS_INTERESES, csvInforme, informeIntereses, type FiltroIntereses, type Montos } from "@/lib/informe-intereses";
import { describeLotes, useStore } from "@/lib/store";
import { SelectorRango } from "@/components/SelectorRango";
import { Button, Card, Empty, Field, PageHeader, inputCls } from "@/components/ui";

type Modo = FiltroIntereses["tipo"];
type Pestana = "venta" | "mensual";

function descargar(blob: Blob, nombre: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = nombre;
  a.click();
  URL.revokeObjectURL(url);
}

export default function InformeInteresesPage() {
  const s = useStore();
  const [modo, setModo] = useState<Modo>("todos");
  const [pestana, setPestana] = useState<Pestana>("venta");
  const manzanas = useMemo(() => [...new Set(s.lotes.map((l) => l.manzana))].sort(), [s.lotes]);
  const lotesVendidos = useMemo(() => [...new Set(s.ventas.flatMap((v) => v.loteIds))].sort(), [s.ventas]);
  const [manzana, setManzana] = useState(manzanas[0] ?? "");
  const [loteId, setLoteId] = useState(lotesVendidos[0] ?? "");
  const [rango, setRango] = useState<Rango>(() => ultimos12Meses(s.hoy));
  const anios = useMemo(() => [...new Set(s.ventas.flatMap((v) => v.pagos.map((p) => Number(p.fecha.slice(0, 4)))))].sort(), [s.ventas]);

  const filtro: FiltroIntereses = modo === "manzana" ? { tipo: "manzana", manzana } : modo === "lote" ? { tipo: "lote", loteId } : { tipo: "todos" };
  const inf = useMemo(() => informeIntereses(s.ventas, s.hoy, s.condiciones.tasaMoraMensual, filtro), [s.ventas, s.hoy, s.condiciones.tasaMoraMensual, modo, manzana, loteId]); // eslint-disable-line react-hooks/exhaustive-deps
  // Las ventas del filtro, en el orden del informe.
  const ventasFiltro = useMemo(() => inf.filas.map((f) => s.ventas.find((v) => v.id === f.ventaId)!), [inf, s.ventas]);
  const mensual = useMemo(() => informeMensual(ventasFiltro, rango), [ventasFiltro, rango]);

  if (!s.puede("ventas.ver_todas")) {
    return (
      <>
        <PageHeader title="Informe de intereses" />
        <Empty>Este informe es para gerencia, cartera y contabilidad.</Empty>
      </>
    );
  }

  const sufijo = `${modo === "manzana" ? `-manzana-${manzana}` : modo === "lote" ? `-lote-${loteId}` : ""}`;
  const exportarCsv = () => {
    // BOM para que Excel reconozca UTF-8 (tildes y ñ).
    descargar(new Blob(["﻿" + csvInforme(inf, (id) => s.cliente(id)?.nombre)], { type: "text/csv;charset=utf-8" }), `informe-intereses-${s.hoy}${sufijo}.csv`);
  };
  const exportarExcel = async () => {
    const XLSX = await import("xlsx");
    const libro = XLSX.utils.book_new();
    for (const [nombre, filas] of Object.entries(hojasExcel(ventasFiltro, rango, (id) => s.cliente(id)?.nombre))) {
      XLSX.utils.book_append_sheet(libro, XLSX.utils.aoa_to_sheet(filas), nombre);
    }
    const bytes = XLSX.write(libro, { type: "array", bookType: "xlsx" }) as ArrayBuffer;
    descargar(new Blob([bytes], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), `intereses-${rango.desde}-a-${rango.hasta}${sufijo}.xlsx`);
  };

  const th = "whitespace-nowrap px-2 py-2 text-right text-xs font-semibold text-black/55";
  const td = "num whitespace-nowrap px-2 py-2 text-right";
  const valor = (k: keyof Montos, x: number) => (k === "refinanciaciones" ? (x ? String(x) : "—") : cop(x));
  const tab = (p: Pestana, t: string) => (
    <button key={p} role="tab" aria-selected={pestana === p} onClick={() => setPestana(p)} className={`-mb-px border-b-2 px-4 py-2 text-sm ${pestana === p ? "border-brand-500 font-semibold text-brand-700" : "border-transparent text-black/50"}`}>
      {t}
    </button>
  );

  return (
    <>
      <PageHeader
        title="Informe de intereses"
        subtitle={`${s.proyecto.nombre} · corte a hoy · mora al ${(s.condiciones.tasaMoraMensual * 100).toFixed(2).replace(".", ",")} % mensual`}
        actions={
          <>
            <Button onClick={exportarExcel} disabled={!inf.filas.length}>Exportar a Excel</Button>
            <Button variant="secondary" onClick={exportarCsv} disabled={!inf.filas.length}>Descargar CSV</Button>
          </>
        }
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
        <div className="mt-4 border-t border-black/8 pt-4">
          <div className="mb-2 text-xs font-semibold text-black/55">Periodo de lo pagado (Excel y reporte mensual)</div>
          <SelectorRango rango={rango} onCambio={setRango} hoy={s.hoy} anios={anios} />
        </div>
      </Card>

      <div role="tablist" className="mb-4 flex gap-1 border-b border-black/10">
        {tab("venta", "Por venta")}
        {tab("mensual", "Mensual")}
      </div>

      {pestana === "venta" && (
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
                    <th className="px-2 py-2 text-xs font-semibold text-black/55">Ver</th>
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
                      {COLUMNAS_INTERESES.map(([k]) => <td key={k} className={`${td} ${k === "moraCausada" && f[k] > 0 ? "text-red-700" : ""}`}>{valor(k, f[k])}</td>)}
                      <td className="px-2 py-2 text-center">
                        <Link href={`/reportes/intereses/${f.ventaId}?desde=${rango.desde}&hasta=${rango.hasta}`} className="font-semibold text-brand-700 hover:underline">Ver</Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="border-t-2 border-black/15 font-semibold">
                  {inf.porManzana.map((m) => (
                    <tr key={m.manzana} className="bg-black/2 text-black/70">
                      <td className="px-2 py-2" colSpan={2}>Manzana {m.manzana} <span className="font-normal text-black/50">({m.ventas} {m.ventas === 1 ? "venta" : "ventas"})</span></td>
                      {COLUMNAS_INTERESES.map(([k]) => <td key={k} className={td}>{valor(k, m.totales[k])}</td>)}
                      <td />
                    </tr>
                  ))}
                  <tr className="bg-brand-50">
                    <td className="px-2 py-2" colSpan={2}>Total</td>
                    {COLUMNAS_INTERESES.map(([k]) => <td key={k} className={td}>{valor(k, inf.totales[k])}</td>)}
                    <td />
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
          <p className="mt-4 text-xs text-black/50">
            Valor del lote: precio de venta menos descuento. Intereses corrientes pactados: suma de los intereses del plan vigente, al día con las refinanciaciones (las cuotas ya pagadas conservan lo pagado). Pendientes = pactados − pagados.
            Intereses de mora causados: los no pagados a la fecha. Capital pagado + saldo de capital = valor del lote. «Ver» abre el desprendible histórico mes a mes.
          </p>
        </Card>
      )}

      {pestana === "mensual" && (
        <Card title="Reporte mensual para el contador">
          <div className="overflow-x-auto">
            <table className="w-full text-sm" aria-label="Reporte mensual">
              <thead>
                <tr className="border-b border-black/10">
                  <th className="px-2 py-2 text-left text-xs font-semibold text-black/55">Mes</th>
                  {COLUMNAS_MES.map(([k, t]) => <th key={k} className={th}>{t}</th>)}
                </tr>
              </thead>
              <tbody className="divide-y divide-black/5">
                {mensual.meses.map((m) => (
                  <tr key={m.mes}>
                    <td className="whitespace-nowrap px-2 py-2 capitalize">{nombreMes(m.mes)}</td>
                    {COLUMNAS_MES.map(([k]) => <td key={k} className={`${td} ${k === "total" ? "font-semibold" : ""}`}>{cop(m[k])}</td>)}
                  </tr>
                ))}
              </tbody>
              <tfoot className="border-t-2 border-black/15 font-semibold">
                <tr className="bg-brand-50">
                  <td className="px-2 py-2">Total</td>
                  {COLUMNAS_MES.map(([k]) => <td key={k} className={td}>{cop(mensual.totales[k])}</td>)}
                </tr>
              </tfoot>
            </table>
          </div>
          <p className="mt-4 text-xs text-black/50">
            Lo pagado en cada mes (caja), según la fecha del recibo, de las ventas del alcance elegido. Un reverso resta en el mes en que se hizo, así un mes ya entregado no cambia.
          </p>
        </Card>
      )}
    </>
  );
}
