"use client";

import Link from "next/link";
import { useMemo } from "react";
import { cop, millones, MESES_CORTOS } from "@/lib/format";
import { useStore } from "@/lib/store";
import { MEDIOS, carteraPorEdades, recaudoPorMesYMedio, tendenciaMensual, ventasPorAsesor } from "@/lib/vista-previa";
import { PaginaVistaPrevia } from "@/components/VistaPrevia";
import { Card } from "@/components/ui";

const mesCorto = (m: string) => `${MESES_CORTOS[Number(m.slice(5, 7)) - 1]} ${m.slice(2, 4)}`;
const MEDIO_LABEL = { efectivo: "Efectivo", transferencia: "Transferencia", consignacion: "Consignación" } as const;
const MEDIO_COLOR = { efectivo: "bg-ink", transferencia: "bg-brand-500", consignacion: "bg-[#5a6a82]" } as const;
const EDAD_COLOR = ["bg-emerald-600", "bg-amber-400", "bg-orange-500", "bg-red-500", "bg-red-800"];

export default function ReportesPage() {
  const s = useStore();
  const d = useMemo(() => {
    const tasa = s.condiciones.tasaMoraMensual;
    return {
      edades: carteraPorEdades(s.ventas, s.hoy, tasa),
      recaudo: recaudoPorMesYMedio(s.ventas, s.hoy, 6),
      tendencia: tendenciaMensual(s.ventas, s.hoy, 12),
      asesores: ventasPorAsesor(s.ventas),
    };
  }, [s.ventas, s.hoy, s.condiciones.tasaMoraMensual]);

  const totalSaldo = d.edades.reduce((a, t) => a + t.saldoCapital, 0) || 1;
  const maxRec = Math.max(1, ...d.recaudo.map((r) => r.total));
  const maxTend = Math.max(1, ...d.tendencia.flatMap((t) => [t.ventas, t.recaudo]));
  const maxAsesor = Math.max(1, ...d.asesores.map((a) => a.valor));

  return (
    <PaginaVistaPrevia
      titulo="Reportes"
      entrega={3}
      subtitulo={`${s.proyecto.nombre} · calculados con los datos de la demostración · en la Entrega 3 todos se exportan a Excel`}
      acciones={<Link href="/reportes/intereses" className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700">Informe de intereses →</Link>}
    >
      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Cartera por edades">
          <div className="mb-4 flex h-4 overflow-hidden rounded-full bg-black/5" aria-hidden>
            {d.edades.map((t, i) => <div key={t.edad} className={EDAD_COLOR[i]} style={{ width: `${(t.saldoCapital / totalSaldo) * 100}%` }} />)}
          </div>
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-black/55"><tr className="border-b border-black/10"><th className="py-2">Días de mora</th><th className="text-right">Ventas</th><th className="text-right">Valor vencido</th><th className="text-right">Saldo de capital</th></tr></thead>
            <tbody className="divide-y divide-black/5">
              {d.edades.map((t, i) => (
                <tr key={t.edad}>
                  <td className="py-2"><span className={`mr-2 inline-block size-2.5 rounded-sm ${EDAD_COLOR[i]}`} />{t.edad}</td>
                  <td className="num text-right">{t.ventas}</td>
                  <td className="num text-right">{cop(t.valorVencido)}</td>
                  <td className="num text-right">{cop(t.saldoCapital)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>

        <Card title="Recaudo por mes y medio de pago">
          <div className="flex h-48 items-end gap-3">
            {d.recaudo.map((r) => (
              <div key={r.mes} className="flex flex-1 flex-col items-center gap-1.5" title={`${mesCorto(r.mes)}: ${cop(r.total)}`}>
                <div className="num text-[11px] text-black/55">{(r.total / 1_000_000).toFixed(1)}M</div>
                <div className="flex w-full flex-col-reverse overflow-hidden rounded-t-md" style={{ height: `${Math.max(3, (r.total / maxRec) * 150)}px` }}>
                  {MEDIOS.map((m) => <div key={m} className={MEDIO_COLOR[m]} style={{ height: `${r.total ? (r.porMedio[m] / r.total) * 100 : 0}%` }} />)}
                </div>
                <div className="text-xs text-black/55">{mesCorto(r.mes)}</div>
              </div>
            ))}
          </div>
          <div className="mt-3 flex flex-wrap gap-4 text-xs">
            {MEDIOS.map((m) => (
              <span key={m} className="flex items-center gap-1.5"><span className={`size-3 rounded-sm ${MEDIO_COLOR[m]}`} />{MEDIO_LABEL[m]} <b className="num">{millones(d.recaudo.reduce((a, r) => a + r.porMedio[m], 0))}</b></span>
            ))}
          </div>
        </Card>

        <Card className="lg:col-span-2" title="Tendencia mensual · ventas firmadas y recaudo (12 meses)">
          <div className="flex h-56 items-end gap-2">
            {d.tendencia.map((t) => (
              <div key={t.mes} className="flex flex-1 flex-col items-center gap-1.5">
                <div className="flex h-44 w-full items-end justify-center gap-0.5">
                  <div className="w-1/2 max-w-5 rounded-t bg-brand-500" style={{ height: `${(t.ventas / maxTend) * 100}%` }} title={`Ventas ${mesCorto(t.mes)}: ${cop(t.ventas)} (${t.promesas} promesas)`} />
                  <div className="w-1/2 max-w-5 rounded-t bg-ink" style={{ height: `${(t.recaudo / maxTend) * 100}%` }} title={`Recaudo ${mesCorto(t.mes)}: ${cop(t.recaudo)}`} />
                </div>
                <div className="text-[11px] text-black/55">{mesCorto(t.mes)}</div>
              </div>
            ))}
          </div>
          <div className="mt-3 flex gap-4 text-xs">
            <span className="flex items-center gap-1.5"><span className="size-3 rounded-sm bg-brand-500" />Ventas firmadas (valor)</span>
            <span className="flex items-center gap-1.5"><span className="size-3 rounded-sm bg-ink" />Recaudo</span>
          </div>
        </Card>

        <Card className="lg:col-span-2" title="Ventas por asesor">
          <ul className="space-y-3">
            {d.asesores.map((a) => (
              <li key={a.asesor} className="grid grid-cols-[10rem_1fr_9rem] items-center gap-3 text-sm">
                <span className="font-medium">{a.asesor}</span>
                <div className="h-3 rounded-full bg-black/5"><div className="h-3 rounded-full bg-brand-500" style={{ width: `${(a.valor / maxAsesor) * 100}%` }} /></div>
                <span className="num text-right">{a.ventas} · {millones(a.valor)}</span>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </PaginaVistaPrevia>
  );
}
