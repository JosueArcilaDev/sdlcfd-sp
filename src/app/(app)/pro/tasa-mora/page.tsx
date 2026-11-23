"use client";

import { useState } from "react";
import { MESES } from "@/lib/format";
import { textoAPct } from "@/lib/format";
import { useStore } from "@/lib/store";
import { moraMensualDesdeIbc, tasasEjemplo, type TasaMes } from "@/lib/vista-previa";
import { PaginaVistaPrevia } from "@/components/VistaPrevia";
import { Button, Card, Field, inputCls } from "@/components/ui";

const pct = (x: number, dec = 2) => `${(x * 100).toFixed(dec).replace(".", ",")} %`;
const nombreMes = (m: string) => `${MESES[Number(m.slice(5, 7)) - 1]} ${m.slice(0, 4)}`;

export default function TasaMoraPage() {
  const s = useStore();
  const mesActual = s.hoy.slice(0, 7);
  const [tasas, setTasas] = useState<TasaMes[]>(() => tasasEjemplo(s.hoy));
  const [mes, setMes] = useState(mesActual);
  const [ibc, setIbc] = useState("");
  const [error, setError] = useState("");
  const falta = !tasas.some((t) => t.mes === mesActual);
  const ibcNum = textoAPct(ibc);

  const registrar = (e: React.FormEvent) => {
    e.preventDefault();
    if (!Number.isFinite(ibcNum) || ibcNum <= 0 || ibcNum > 1) return setError("Escriba la tasa IBC efectiva anual en porcentaje, por ejemplo 17,6");
    setError("");
    setTasas((t) => [...t.filter((x) => x.mes !== mes), { mes, ibcEA: ibcNum, registradaPor: s.usuario.nombre }].sort((a, b) => a.mes.localeCompare(b.mes)));
    setIbc("");
  };

  const filas = [...tasas].reverse();
  return (
    <PaginaVistaPrevia
      titulo="Tasa de mora mensual"
      entrega={2}
      subtitulo="Cada mes se registra el interés bancario corriente certificado por la Superfinanciera; la mora es 1,5 × IBC, pasada de efectiva anual a mensual."
    >
      {falta && (
        <div role="alert" className="mb-5 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-900">
          Falta la tasa de este mes ({nombreMes(mesActual)}). Mientras no se registre, la mora se sigue calculando con la última tasa vigente.
        </div>
      )}
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2" title="Histórico">
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-black/55">
              <tr className="border-b border-black/10"><th className="py-2">Mes</th><th className="text-right">IBC certificado (E.A.)</th><th className="text-right">Mora E.A. (1,5 × IBC)</th><th className="text-right">Mora mensual</th><th className="pl-4">Registró</th></tr>
            </thead>
            <tbody className="divide-y divide-black/5">
              {filas.map((t, i) => (
                <tr key={t.mes} className={i === 0 ? "font-semibold" : ""}>
                  <td className="py-2">{nombreMes(t.mes)}{i === 0 && <span className="ml-2 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] text-emerald-800">vigente</span>}</td>
                  <td className="num text-right">{pct(t.ibcEA)}</td>
                  <td className="num text-right">{pct(1.5 * t.ibcEA)}</td>
                  <td className="num text-right">{pct(moraMensualDesdeIbc(t.ibcEA), 3)}</td>
                  <td className="pl-4 text-black/60">{t.registradaPor}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-3 text-xs text-black/50">Valores de ejemplo. La tasa que usa hoy esta demostración es {pct(s.condiciones.tasaMoraMensual)} mensual (Proyecto → condiciones).</p>
        </Card>
        <Card title="Registrar tasa">
          <form onSubmit={registrar} className="space-y-4">
            <Field label="Mes">
              <input type="month" className={inputCls} value={mes} onChange={(e) => setMes(e.target.value)} required />
            </Field>
            <Field label="IBC certificado (% efectivo anual)" hint={Number.isFinite(ibcNum) && ibcNum > 0 ? `Mora mensual resultante: ${pct(moraMensualDesdeIbc(ibcNum), 3)}` : "Resolución de la Superfinanciera del mes"}>
              <input className={inputCls} inputMode="decimal" placeholder="17,6" value={ibc} onChange={(e) => setIbc(e.target.value)} />
            </Field>
            {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
            <Button type="submit" className="w-full">Guardar tasa</Button>
          </form>
        </Card>
      </div>
    </PaginaVistaPrevia>
  );
}
