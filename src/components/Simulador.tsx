"use client";

import { useMemo, useState } from "react";
import { MiniUbicacion } from "@/components/docs";
import { pmt, tablaAmortizacion, tasaEA, total } from "@/lib/finance";
import { cop, num, parseMonto, pct } from "@/lib/format";
import type { Lote } from "@/lib/types";
import { useStore } from "@/lib/store";
import { PlanTable } from "@/components/PlanTable";
import { Button, Card, Field, PageHeader, inputCls } from "@/components/ui";

const obligacionDe = (l: Lote) => `MANZANA ${l.manzana} LOTE ${l.numero}`;

/**
 * Réplica en pantalla de "PLANTILLA TABLA AMORTIZACION.xls" (hojas financiamiento + Hoja1).
 * Mismas entradas, mismas fórmulas y la columna "Abono extra" editable fila por fila.
 * La obligación se escoge de la lista de lotes de la etapa y trae su valor; `enFicha` la muestra bajo la ficha del lote.
 */

export function Simulador({ loteInicial, enFicha = false }: { loteInicial?: string; enFicha?: boolean }) {
  const s = useStore();
  const inicial = loteInicial ? s.lote(loteInicial) : undefined;
  const [loteId, setLoteId] = useState(inicial?.id ?? "");
  const [valorLote, setValorLote] = useState(inicial ? num(inicial.precio) : "62.000.000");
  const elegido = loteId ? s.lote(loteId) : undefined;
  const obligacion = elegido ? obligacionDe(elegido) : "";
  const opciones = [...s.lotesEtapa, ...(inicial && !s.lotesEtapa.some((l) => l.id === inicial.id) ? [inicial] : [])].sort((a, b) => a.manzana.localeCompare(b.manzana, "es") || a.numero - b.numero);
  const elegir = (id: string) => {
    setLoteId(id);
    const l = id ? s.lote(id) : undefined;
    if (l) setValorLote(num(l.precio));
  };
  const [abonos, setAbonos] = useState(["15.000.000", "", "", ""]);
  const [tasa, setTasa] = useState(String(+(s.condiciones.tasaMensual * 100).toFixed(4)).replace(".", ","));
  const [plazo, setPlazo] = useState(String(s.condiciones.plazoMeses));
  const [cuotaFija, setCuotaFija] = useState("");
  const [desembolso, setDesembolso] = useState(inicial ? s.hoy : "2024-10-11");
  const [extras, setExtras] = useState<Record<number, number>>({});

  const valor = parseMonto(valorLote);
  const totalAbonado = abonos.reduce((a, x) => a + parseMonto(x), 0);
  const monto = Math.max(0, valor - totalAbonado);
  const t = (Number(tasa.replace(",", ".")) || 0) / 100;
  const n = Number(plazo) || 0;
  const cf = parseMonto(cuotaFija) || undefined;

  const res = useMemo(() => {
    try {
      return { plan: tablaAmortizacion({ monto, tasaMensual: t, plazo: n, cuotaFija: cf, fechaDesembolso: desembolso, abonosExtra: extras }).map((c) => ({ ...c, pagado: 0 })), error: null };
    } catch (e) {
      return { plan: [], error: (e as Error).message };
    }
  }, [monto, t, n, cf, desembolso, extras]);
  const cuota = cf ?? pmt(t, n, monto);
  const sinExtras = useMemo(() => {
    try { return tablaAmortizacion({ monto, tasaMensual: t, plazo: n, cuotaFija: cf, fechaDesembolso: desembolso }); } catch { return []; }
  }, [monto, t, n, cf, desembolso]);
  const hayExtras = Object.values(extras).some(Boolean);

  return (
    <section aria-label={enFicha ? "Tabla de amortización del lote" : undefined}>
      {enFicha ? (
        <div className="mb-4 mt-8 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl font-bold">Tabla de amortización</h2>
          <Button variant="secondary" onClick={() => setExtras({})} disabled={!hayExtras}>Limpiar abonos extra</Button>
        </div>
      ) : (
        <PageHeader
          title="Tabla de amortización"
          subtitle="Las mismas entradas y fórmulas de la plantilla de Excel de Gemma. Escribe en la columna “Abono extra” para ver cómo se acorta el plazo."
          actions={<><Button variant="secondary" onClick={() => setExtras({})} disabled={!hayExtras}>Limpiar abonos extra</Button><Button onClick={() => window.print()}>Imprimir</Button></>}
        />
      )}

      <div className="grid gap-6 xl:grid-cols-3">
        <Card title="Ingrese los datos">
          <div className="space-y-3">
            <Field label="Obligación">
              <select className={inputCls} value={loteId} onChange={(e) => elegir(e.target.value)}>
                <option value="">— Escoge un lote —</option>
                {opciones.map((l) => <option key={l.id} value={l.id}>Manzana {l.manzana} · Lote {l.numero} · {cop(l.precio)} · {s.estadoLote(l)}</option>)}
              </select>
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Tasa (mensual) %" hint={`Efectiva anual ${pct(tasaEA(t))}`}><input className={inputCls} value={tasa} onChange={(e) => setTasa(e.target.value)} /></Field>
              <Field label="Tiempo (meses)" hint={n % 12 === 0 && n ? `${n / 12} años` : undefined}><input className={inputCls} value={plazo} onChange={(e) => setPlazo(e.target.value)} /></Field>
              <Field label="Fecha desembolso"><input type="date" className={inputCls} value={desembolso} onChange={(e) => setDesembolso(e.target.value)} /></Field>
              <Field label="Cuota fija pactada" hint="Opcional (ej. 2.000.000)"><input className={inputCls} placeholder="calcular" value={cuotaFija} onChange={(e) => setCuotaFija(e.target.value)} /></Field>
            </div>
          </div>
        </Card>

        <Card title="Lotes Gemma">
          <div className="space-y-2">
            <Field label="Valor lote"><input className={inputCls} value={valorLote} onChange={(e) => setValorLote(e.target.value)} /></Field>
            <div className="grid grid-cols-2 gap-2">
              {abonos.map((a, i) => (
                <Field key={i} label={i === 0 ? "Abono 1 (cuota inicial)" : `Abono 1,${i}`}>
                  <input className={inputCls} value={a} placeholder="0" onChange={(e) => setAbonos((xs) => xs.map((x, j) => (j === i ? e.target.value : x)))} />
                </Field>
              ))}
            </div>
            {elegido && !enFicha && <div className="mt-3 rounded-lg border border-black/10 p-1"><MiniUbicacion lote={elegido} /></div>}
          </div>
        </Card>

        <Card title="Resultado">
          <dl className="num space-y-2 text-sm">
            <div className="flex justify-between"><dt className="text-black/55">Total abonado</dt><dd className="font-semibold">{cop(totalAbonado)}</dd></div>
            <div className="flex justify-between"><dt className="text-black/55">Monto crédito</dt><dd className="font-semibold">{cop(monto)}</dd></div>
            <div className="flex justify-between"><dt className="text-black/55">Tasa (mensual)</dt><dd>{pct(t)}</dd></div>
            <div className="flex justify-between border-y border-black/8 py-2 text-base"><dt className="font-bold">CUOTA MENSUAL</dt><dd className="font-extrabold text-brand-700">{cop(cuota)}</dd></div>
            <div className="flex justify-between"><dt className="text-black/55">Cuotas</dt><dd>{res.plan.length}{hayExtras && <span className="ml-1 text-emerald-700">(antes {sinExtras.length})</span>}</dd></div>
            <div className="flex justify-between"><dt className="text-black/55">Total intereses</dt><dd>{cop(total(res.plan, "interes"))}</dd></div>
            {hayExtras && <div className="flex justify-between text-emerald-700"><dt>Ahorro por abonos extra</dt><dd className="font-bold">{cop(total(sinExtras, "interes") - total(res.plan, "interes"))}</dd></div>}
            <div className="flex justify-between"><dt className="text-black/55">Total a pagar (crédito)</dt><dd>{cop(total(res.plan, "valor"))}</dd></div>
          </dl>
        </Card>
      </div>

      <div className="mt-6">
        <h2 className="mb-2 text-center text-sm font-bold">TABLA DE AMORTIZACIÓN CUOTA FIJA CRÉDITO POR: {cop(monto)}{obligacion && ` · ${obligacion}`}</h2>
        {res.error ? <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{res.error}</p> : <PlanTable key={`${monto}-${t}-${n}-${cf}-${desembolso}`} plan={res.plan} montoInicial={monto} fechaDesembolso={desembolso} conEstado={false} maxHeight="none" onExtra={(k, v) => setExtras((x) => ({ ...x, [k]: v }))} />}
        <p className="mt-2 text-xs text-black/45">Fórmulas: cuota = REDONDEAR(−PAGO(tasa; meses; monto)); intereses = REDONDEAR.MENOS(saldo × tasa); abono capital = cuota − intereses; saldo = saldo − abono capital − abono extra. Hoy: {s.hoy}. {num(res.plan.length)} filas.</p>
      </div>
    </section>
  );
}
