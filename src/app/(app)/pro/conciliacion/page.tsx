"use client";

import Link from "next/link";
import { useState } from "react";
import { cop, fecha } from "@/lib/format";
import { useStore } from "@/lib/store";
import { extractoEjemplo, type Coincidencia, type LineaExtracto } from "@/lib/vista-previa";
import { PaginaVistaPrevia } from "@/components/VistaPrevia";
import { Button, Card, Empty, Modal, inputCls } from "@/components/ui";

type Decision = "confirmada" | "descartada" | "corregida";

const NIVEL: Record<Coincidencia, string> = {
  alta: "bg-emerald-100 text-emerald-800",
  media: "bg-amber-100 text-amber-800",
  baja: "bg-orange-100 text-orange-800",
  "sin sugerencia": "bg-gray-100 text-gray-600",
};

export default function ConciliacionPage() {
  const s = useStore();
  const [lineas, setLineas] = useState<LineaExtracto[] | null>(null);
  const [decision, setDecision] = useState<Record<string, Decision>>({});
  const [corrigiendo, setCorrigiendo] = useState<LineaExtracto | null>(null);
  const [ventaElegida, setVentaElegida] = useState("");

  const cargar = () => {
    setLineas(extractoEjemplo(s.ventas, s.cliente, s.hoy));
    setDecision({});
  };
  const marcar = (id: string, d: Decision) => setDecision((x) => ({ ...x, [id]: d }));
  const pendientes = lineas?.filter((l) => !decision[l.id]).length ?? 0;

  return (
    <PaginaVistaPrevia
      titulo="Conciliación del extracto Davivienda"
      entrega={2}
      subtitulo="Cartera sube el extracto; el sistema descarta salidas y líneas repetidas y sugiere la venta y la cuota de cada consignación."
      acciones={<Button onClick={cargar}>Cargar extracto de ejemplo</Button>}
    >
      {!lineas ? (
        <Card>
          <Empty>
            Suba el extracto del banco (formato por definir con Gemma) o use <b>Cargar extracto de ejemplo</b>.
            <div className="mt-3"><input type="file" disabled className="text-xs" aria-label="Extracto del banco" /></div>
          </Empty>
        </Card>
      ) : (
        <Card title={`Extracto_Davivienda_${s.hoy}.xlsx · ${lineas.length} movimientos · ${pendientes} por revisar`}>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-black/55">
                <tr className="border-b border-black/10"><th className="py-2 pr-3">Fecha</th><th className="pr-3">Descripción</th><th className="pr-3 text-right">Valor</th><th className="pr-3">Sugerencia</th><th className="pr-3">Coincidencia</th><th>Acción</th></tr>
              </thead>
              <tbody className="divide-y divide-black/5">
                {lineas.map((l) => {
                  const d = decision[l.id];
                  return (
                    <tr key={l.id} className={d === "descartada" ? "opacity-45" : d ? "bg-emerald-50/50" : ""}>
                      <td className="py-2.5 pr-3 whitespace-nowrap">{fecha(l.fecha)}</td>
                      <td className="pr-3"><div className="font-mono text-xs">{l.descripcion}</div>{l.referencia && <div className="text-xs text-black/45">Ref. {l.referencia}</div>}</td>
                      <td className="num pr-3 text-right font-semibold">{cop(l.valor)}</td>
                      <td className="pr-3">
                        {l.sugerencia ? (
                          <>
                            <Link href={`/ventas/${l.sugerencia.ventaId}`} className="font-medium text-brand-700 hover:underline">{l.sugerencia.codigo}</Link> · {l.sugerencia.cliente}
                            <div className="text-xs text-black/50">{l.sugerencia.cuota} · {cop(l.sugerencia.valorCuota)}</div>
                          </>
                        ) : <span className="text-black/40">—</span>}
                      </td>
                      <td className="pr-3"><span className={`rounded-full px-2 py-0.5 text-xs font-semibold capitalize ${NIVEL[l.coincidencia]}`}>{l.coincidencia}</span><div className="mt-1 max-w-48 text-[11px] text-black/45">{l.motivo}</div></td>
                      <td className="whitespace-nowrap">
                        {d ? (
                          <span className="text-xs font-semibold">
                            {d === "confirmada" ? "✓ Confirmada" : d === "corregida" ? "✓ Corregida" : "Descartada"}{" "}
                            <button className="ml-1 text-black/45 underline" onClick={() => setDecision((x) => { const n = { ...x }; delete n[l.id]; return n; })}>deshacer</button>
                          </span>
                        ) : (
                          <div className="flex gap-1">
                            <Button className="px-2.5 py-1 text-xs" disabled={!l.sugerencia} onClick={() => marcar(l.id, "confirmada")}>Confirmar</Button>
                            <Button className="px-2.5 py-1 text-xs" variant="secondary" onClick={() => { setCorrigiendo(l); setVentaElegida(l.sugerencia?.ventaId ?? s.ventas[0]?.id ?? ""); }}>Corregir</Button>
                            <Button className="px-2.5 py-1 text-xs" variant="ghost" onClick={() => marcar(l.id, "descartada")}>Descartar</Button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="mt-4 text-xs text-black/50">En la vista previa confirmar solo marca la fila. En la Entrega 2, al confirmar se crea el pago (origen conciliación) con la fecha de la consignación y su recibo.</p>
        </Card>
      )}

      <Modal open={!!corrigiendo} onClose={() => setCorrigiendo(null)} title="Corregir la venta sugerida">
        <label className="block text-sm">
          <span className="mb-1 block text-xs font-semibold text-black/60">Venta</span>
          <select className={inputCls} value={ventaElegida} onChange={(e) => setVentaElegida(e.target.value)}>
            {s.ventas.map((v) => <option key={v.id} value={v.id}>{v.codigo} · {s.cliente(v.clienteId)?.nombre}</option>)}
          </select>
        </label>
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setCorrigiendo(null)}>Cancelar</Button>
          <Button onClick={() => { if (corrigiendo) marcar(corrigiendo.id, "corregida"); setCorrigiendo(null); }}>Asignar</Button>
        </div>
      </Modal>
    </PaginaVistaPrevia>
  );
}
