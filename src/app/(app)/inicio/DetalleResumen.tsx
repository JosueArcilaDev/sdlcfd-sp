"use client";

import Link from "next/link";
import { useMemo, useState, type ReactNode } from "react";
import { cop, fecha, num } from "@/lib/format";
import { detalleCartera, detalleLotes, detalleMora, detalleRecaudoMes, detalleVendido, type FiltroLotes, type TipoRecaudo } from "@/lib/resumen-detalle";
import { describeLotes, useStore } from "@/lib/store";
import { BadgeCartera, BadgeLote, Card, Empty } from "@/components/ui";

export type Detalle = "lotes" | "vendido" | "cartera" | "mora" | "recaudo";

export const TITULO_DETALLE: Record<Detalle, string> = {
  lotes: "Lotes",
  vendido: "Total vendido · promesas firmadas",
  cartera: "Cartera por cobrar · saldo de capital pendiente",
  mora: "En mora · cuotas vencidas",
  recaudo: "Recaudo del mes",
};

const TIPO_LABEL: Record<TipoRecaudo, string> = { inicial: "Inicial", cuota: "Cuota", abono_extra: "Abono extra", gastos_admin: "Gastos administrativos" };
const FILTROS: [FiltroLotes, string][] = [["disponible", "Disponibles"], ["separado", "Separados"], ["vendido", "Escriturados"], ["bloqueado", "Bloqueados"], ["todos", "Todos"]];

const th = "py-2 pr-3 text-left text-xs font-semibold text-black/55";
const thR = "py-2 pl-3 text-right text-xs font-semibold text-black/55";
const td = "py-2 pr-3";
const tdR = "num py-2 pl-3 text-right";

function Tabla({ cabeza, children, pie }: { cabeza: ReactNode; children: ReactNode; pie?: ReactNode }) {
  return (
    <div className="max-h-[28rem] overflow-auto">
      <table className="w-full text-sm">
        <thead className="sticky top-0 bg-white">
          <tr className="border-b border-black/10">{cabeza}</tr>
        </thead>
        <tbody className="divide-y divide-black/5">{children}</tbody>
        {pie && <tfoot className="sticky bottom-0 border-t-2 border-black/15 bg-white font-semibold">{pie}</tfoot>}
      </table>
    </div>
  );
}

const enlace = "font-semibold text-brand-700 hover:underline";

export function DetalleResumen({ detalle, onCerrar, id }: { detalle: Detalle; onCerrar: () => void; id: string }) {
  const s = useStore();
  // Igual que las tarjetas de inicio: solo los lotes y ventas de la etapa elegida.
  const ventas = s.ventas.filter((v) => v.loteIds.some((id) => { const l = s.lote(id); return !!l && s.enEtapa(l); }));
  const [filtro, setFiltro] = useState<FiltroLotes>("disponible");
  const nombre = (clienteId: string) => s.cliente(clienteId)?.nombre;
  const tasa = s.condiciones.tasaMoraMensual;

  const cuerpo = useMemo(() => {
    switch (detalle) {
      case "lotes": {
        const filas = detalleLotes(s.lotesEtapa, filtro);
        return (
          <>
            <div role="group" aria-label="Filtrar por estado" className="mb-3 flex flex-wrap gap-2">
              {FILTROS.map(([k, label]) => (
                <button key={k} type="button" aria-pressed={filtro === k} onClick={() => setFiltro(k)} className={`rounded-full px-3 py-1 text-xs font-semibold transition ${filtro === k ? "bg-ink text-white" : "bg-black/5 text-black/70 hover:bg-black/10"}`}>
                  {label}
                </button>
              ))}
            </div>
            {filas.length === 0 ? (
              <Empty>No hay lotes en este estado.</Empty>
            ) : (
              <Tabla
                cabeza={<><th className={th}>Lote</th><th className={th}>Manzana</th><th className={th}>Número</th><th className={thR}>Área</th><th className={thR}>Precio</th><th className={th}>Estado</th></>}
                pie={<tr><td className={td} colSpan={4}>{filas.length} lotes</td><td className={tdR}>{cop(filas.reduce((a, l) => a + l.precio, 0))}</td><td /></tr>}
              >
                {filas.map((l) => (
                  <tr key={l.id}>
                    <td className={td}><Link href={`/lotes/${l.id}/ficha`} className={enlace}>{l.id}</Link></td>
                    <td className={td}>{l.manzana}</td>
                    <td className={td}>{l.numero}</td>
                    <td className={tdR}>{num(l.area)} m²</td>
                    <td className={tdR}>{cop(l.precio)}</td>
                    <td className={td}><BadgeLote estado={l.estado} /></td>
                  </tr>
                ))}
              </Tabla>
            )}
          </>
        );
      }
      case "vendido": {
        const d = detalleVendido(ventas, nombre);
        if (!d.filas.length) return <Empty>Todavía no hay promesas firmadas.</Empty>;
        const conAsesor = d.filas.some((f) => f.asesor);
        return (
          <Tabla
            cabeza={<><th className={th}>Promesa</th><th className={th}>Cliente</th><th className={th}>Lote(s)</th><th className={th}>Fecha</th>{conAsesor && <th className={th}>Asesor</th>}<th className={thR}>Valor</th></>}
            pie={<tr><td className={td} colSpan={conAsesor ? 5 : 4}>{d.filas.length} promesas</td><td className={tdR}>{cop(d.total)}</td></tr>}
          >
            {d.filas.map((f) => (
              <tr key={f.ventaId}>
                <td className={td}><Link href={`/ventas/${f.ventaId}`} className={enlace}>{f.codigo}</Link></td>
                <td className={td}>{f.cliente}</td>
                <td className={td}>{describeLotes(f.lotes)}</td>
                <td className={td}>{fecha(f.fecha)}</td>
                {conAsesor && <td className={td}>{f.asesor ?? "—"}</td>}
                <td className={tdR}>{cop(f.valor)}</td>
              </tr>
            ))}
          </Tabla>
        );
      }
      case "cartera": {
        const d = detalleCartera(ventas, s.hoy, tasa, nombre);
        if (!d.filas.length) return <Empty>No hay saldos pendientes.</Empty>;
        return (
          <Tabla
            cabeza={<><th className={th}>Promesa</th><th className={th}>Cliente</th><th className={th}>Lote(s)</th><th className={thR}>Cuotas restantes</th><th className={thR}>Saldo de capital</th></>}
            pie={<tr><td className={td} colSpan={4}>Total cartera ({d.filas.length} ventas)</td><td className={tdR}>{cop(d.total)}</td></tr>}
          >
            {d.filas.map((f) => (
              <tr key={f.ventaId}>
                <td className={td}><Link href={`/ventas/${f.ventaId}`} className={enlace}>{f.codigo}</Link></td>
                <td className={td}>{f.cliente}</td>
                <td className={td}>{describeLotes(f.lotes)}</td>
                <td className={tdR}>{f.cuotasRestantes}</td>
                <td className={tdR}>{cop(f.saldoCapital)}</td>
              </tr>
            ))}
          </Tabla>
        );
      }
      case "mora": {
        const d = detalleMora(ventas, s.hoy, tasa, nombre);
        if (!d.filas.length) return <Empty>Nadie en mora.</Empty>;
        return (
          <>
            <p className="mb-3 text-xs text-black/55">Intereses de mora a la tasa de {(tasa * 100).toFixed(2).replace(".", ",")} % mensual, causados hasta hoy sobre el capital e intereses vencidos.</p>
            <Tabla
              cabeza={<><th className={th}>Promesa</th><th className={th}>Cliente</th><th className={th}>Lote(s)</th><th className={thR}>Cuotas</th><th className={thR}>Valor vencido</th><th className={thR}>Días</th><th className={thR}>Intereses de mora</th><th className={thR}>Total para ponerse al día</th></>}
              pie={<tr><td className={td} colSpan={4}>Total ({d.filas.length} ventas)</td><td className={tdR}>{cop(d.totales.valorVencido)}</td><td /><td className={tdR}>{cop(d.totales.moraCausada)}</td><td className={tdR}>{cop(d.totales.total)}</td></tr>}
            >
              {d.filas.map((f) => (
                <tr key={f.ventaId}>
                  <td className={td}><Link href={`/ventas/${f.ventaId}`} className={enlace}>{f.codigo}</Link></td>
                  <td className={td}>{f.cliente}</td>
                  <td className={td}>{describeLotes(f.lotes)}</td>
                  <td className={tdR}>{f.cuotasVencidas}</td>
                  <td className={tdR}>{cop(f.valorVencido)}</td>
                  <td className={tdR}><BadgeCartera diasMora={f.diasMora} /></td>
                  <td className={tdR}>{cop(f.moraCausada)}</td>
                  <td className={`${tdR} font-semibold`}>{cop(f.total)}</td>
                </tr>
              ))}
            </Tabla>
          </>
        );
      }
      case "recaudo": {
        const d = detalleRecaudoMes(ventas, s.hoy, nombre);
        return (
          <>
            <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {(Object.keys(TIPO_LABEL) as TipoRecaudo[]).map((k) => (
                <div key={k} className="rounded-lg bg-black/3 px-3 py-2">
                  <div className="text-xs text-black/55">{k === "inicial" ? "Iniciales" : k === "cuota" ? "Cuotas" : k === "abono_extra" ? "Abonos extra" : "Gastos administrativos"}</div>
                  <div className="num text-sm font-bold">{cop(d.subtotales[k])}</div>
                </div>
              ))}
            </div>
            {d.filas.length === 0 ? (
              <Empty>No hay pagos registrados este mes.</Empty>
            ) : (
              <Tabla
                cabeza={<><th className={th}>Fecha</th><th className={th}>Recibo</th><th className={th}>Cliente</th><th className={th}>Tipo</th><th className={thR}>Valor</th></>}
                pie={<tr><td className={td} colSpan={4}>Total del mes ({d.filas.length} pagos)</td><td className={tdR}>{cop(d.total)}</td></tr>}
              >
                {d.filas.map((f) => (
                  <tr key={f.pagoId}>
                    <td className={td}>{fecha(f.fecha)}</td>
                    <td className={td}><Link href={`/ventas/${f.ventaId}/recibo/${f.pagoId}`} className={enlace}>{f.recibo}</Link></td>
                    <td className={td}><Link href={`/ventas/${f.ventaId}`} className="hover:underline">{f.cliente}</Link></td>
                    <td className={td}>{TIPO_LABEL[f.tipo]}</td>
                    <td className={tdR}>{cop(f.monto)}</td>
                  </tr>
                ))}
              </Tabla>
            )}
          </>
        );
      }
    }
  }, [detalle, filtro, s, tasa]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div id={id} role="region" aria-label={TITULO_DETALLE[detalle]} className="mt-4">
      <Card
        title={TITULO_DETALLE[detalle]}
        actions={<button type="button" onClick={onCerrar} className="rounded-lg px-2 py-1 text-xs font-semibold text-black/60 hover:bg-black/5" aria-label="Cerrar detalle">Cerrar ✕</button>}
      >
        {cuerpo}
      </Card>
    </div>
  );
}
