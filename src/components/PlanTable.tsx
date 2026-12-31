"use client";

import { useEffect, useRef } from "react";
import { estadoCuota, total, type Cuota } from "@/lib/finance";
import { cop, num, parseMonto, partesFecha } from "@/lib/format";
import { useStore } from "@/lib/store";
import { faltaVoucher, textoMedios } from "@/lib/medios-pago";
import type { Pago } from "@/lib/types";
import { BadgeCuota } from "./ui";

/**
 * Tabla de amortización con las columnas de la plantilla de Gemma:
 * Cuota | Vencimiento (día · mes · año) | Saldo capital | Abono extra | Abono capital | Intereses | Total cuota
 */
export function PlanTable({
  plan,
  iniciales = [],
  montoInicial,
  fechaDesembolso,
  conEstado = true,
  maxHeight = "30rem",
  onExtra,
  pagos,
  ventaId,
}: {
  plan: Cuota[];
  iniciales?: Cuota[];
  montoInicial?: number; // fila 0: saldo capital al desembolso
  fechaDesembolso?: string;
  conEstado?: boolean;
  maxHeight?: string;
  onExtra?: (n: number, valor: number) => void; // columna "Abono extra" editable (simulador)
  /** Pagos de la venta: agrega la columna "Medio de pago" con los pagos que tocaron cada cuota. */
  pagos?: Pago[];
  ventaId?: string;
}) {
  const conMedio = conEstado && !!pagos;
  const pagosDe = (etiqueta: string) => (pagos ?? []).filter((p) => p.estado === "vigente" && p.tipo !== "reverso" && p.cuotas?.includes(etiqueta));
  const { hoy } = useStore();
  const ref = useRef<HTMLDivElement>(null);
  const filas = [...iniciales, ...plan];

  // Desplaza la tabla a la primera cuota sin pagar
  useEffect(() => {
    if (!conEstado || !ref.current) return;
    const i = filas.findIndex((c) => c.pagado < c.valor);
    const row = ref.current.querySelectorAll("tbody tr")[Math.max(0, i - 1 + (montoInicial !== undefined ? 1 : 0))] as HTMLElement | undefined;
    if (i > 3 && row) ref.current.scrollTop = row.offsetTop - 40;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plan, iniciales, conEstado]);

  const Fecha = ({ iso }: { iso: string }) => {
    const p = partesFecha(iso);
    return (
      <>
        <td className="px-1.5 py-1.5 text-right text-black/55">{p.dia}</td>
        <td className="px-1.5 py-1.5">{p.mesCorto}</td>
        <td className="px-1.5 py-1.5 pr-3">{p.anio}</td>
      </>
    );
  };

  return (
    <div ref={ref} className="overflow-auto rounded-lg border border-black/10 bg-white" style={{ maxHeight }}>
      <table className="num w-full min-w-[760px] text-[13px]">
        <thead className="sticky top-0 z-10 bg-ink text-[11px] uppercase tracking-wide text-white">
          <tr>
            <th className="px-3 py-2 text-left">Cuota</th>
            <th className="px-3 py-2 text-left" colSpan={3}>Vencimiento</th>
            <th className="px-3 py-2 text-right">Saldo capital</th>
            <th className="px-3 py-2 text-right">Abono extra</th>
            <th className="px-3 py-2 text-right">Abono capital</th>
            <th className="px-3 py-2 text-right">Intereses</th>
            <th className="px-3 py-2 text-right">Total cuota</th>
            {conEstado && <th className="px-3 py-2 text-right">Pagado</th>}
            {conEstado && <th className="px-3 py-2 text-left">Estado</th>}
            {conMedio && <th className="px-3 py-2 text-left">Medio de pago</th>}
          </tr>
        </thead>
        <tbody>
          {montoInicial !== undefined && fechaDesembolso && (
            <tr className="border-t border-black/6 bg-brand-50/60 font-semibold">
              <td className="px-3 py-1.5">0</td>
              <Fecha iso={fechaDesembolso} />
              <td className="px-3 py-1.5 text-right">{cop(montoInicial)}</td>
              <td colSpan={conEstado ? (conMedio ? 7 : 6) : 4} className="px-3 py-1.5 text-xs font-normal text-black/50">Desembolso del crédito</td>
            </tr>
          )}
          {filas.map((c) => {
            const e = estadoCuota(c, hoy);
            const ini = c.tipo === "inicial";
            return (
              <tr key={c.etiqueta} className={`border-t border-black/6 ${conEstado && e === "vencida" ? "bg-red-50" : ini ? "bg-amber-50/50" : ""}`}>
                <td className={`px-3 py-1.5 ${ini ? "font-semibold" : "text-black/60"}`}>{c.etiqueta}</td>
                <Fecha iso={c.fecha} />
                <td className="px-3 py-1.5 text-right">{ini ? "—" : c.saldo === 0 ? <span className="font-semibold text-emerald-700">Cancelado</span> : cop(c.saldo)}</td>
                <td className="px-3 py-1.5 text-right">
                  {onExtra && !ini ? (
                    <input
                      className="w-28 rounded border border-black/10 px-1.5 py-0.5 text-right focus:border-brand-500 focus:outline-none"
                      defaultValue={c.abonoExtra ? num(c.abonoExtra) : ""}
                      placeholder="—"
                      onBlur={(ev) => onExtra(c.n, parseMonto(ev.target.value))}
                      onKeyDown={(ev) => ev.key === "Enter" && (ev.target as HTMLInputElement).blur()}
                    />
                  ) : c.abonoExtra ? (
                    <span className="font-semibold text-brand-700">{cop(c.abonoExtra)}</span>
                  ) : (
                    <span className="text-black/25">—</span>
                  )}
                </td>
                <td className="px-3 py-1.5 text-right text-black/70">{cop(c.capital)}</td>
                <td className="px-3 py-1.5 text-right text-black/70">{cop(c.interes)}</td>
                <td className="px-3 py-1.5 text-right font-semibold">{cop(c.valor)}</td>
                {conEstado && <td className="px-3 py-1.5 text-right text-black/60">{c.pagado ? cop(c.pagado) : "—"}</td>}
                {conEstado && (
                  <td className="px-3 py-1.5">
                    <BadgeCuota estado={e} />
                  </td>
                )}
                {conMedio && (
                  <td className="px-3 py-1.5 text-xs">
                    {pagosDe(c.etiqueta).map((p) => (
                      <div key={p.id} className="whitespace-nowrap">
                        {textoMedios(p)}{" "}
                        <a className="font-semibold text-brand-700 hover:underline" href={`/ventas/${ventaId}/recibo/${p.id}`}>{p.recibo}</a>
                        {p.voucherId && <> · <a className="font-semibold text-brand-700 hover:underline" href={`/api/documentos/${p.voucherId}`} target="_blank" rel="noreferrer">Voucher</a></>}
                        {faltaVoucher(p) && <span className="ml-1 font-bold text-red-700">· Falta voucher</span>}
                      </div>
                    ))}
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
        <tfoot className="sticky bottom-0 bg-gray-100 text-xs font-bold">
          <tr>
            <td className="px-3 py-2" colSpan={5}>
              {plan.length} cuotas{iniciales.length ? ` + ${iniciales.length} inicial${iniciales.length > 1 ? "es" : ""}` : ""}
            </td>
            <td className="px-3 py-2 text-right">{cop(total(filas, "abonoExtra"))}</td>
            <td className="px-3 py-2 text-right">{cop(total(filas, "capital"))}</td>
            <td className="px-3 py-2 text-right">{cop(total(filas, "interes"))}</td>
            <td className="px-3 py-2 text-right">{cop(total(filas, "valor"))}</td>
            {conEstado && <td className="px-3 py-2 text-right">{cop(total(filas, "pagado"))}</td>}
            {conEstado && <td />}
            {conMedio && <td />}
          </tr>
        </tfoot>
      </table>
    </div>
  );
}
