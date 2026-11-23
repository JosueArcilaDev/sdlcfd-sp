"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { cop, fecha } from "@/lib/format";
import { describeLotes, useStore } from "@/lib/store";
import { PLANTILLA_WHATSAPP, REGLAS, VARIABLES_PLANTILLA, aplicarPlantilla, bandejaRecordatorios, type Canal, type Mensaje } from "@/lib/vista-previa";
import { Interruptor, PaginaVistaPrevia } from "@/components/VistaPrevia";
import { Button, Card, Empty, inputCls } from "@/components/ui";

const CANAL_LABEL: Record<Canal, string> = { whatsapp: "WhatsApp", sms: "SMS", correo: "Correo" };

export default function RecordatoriosPage() {
  const s = useStore();
  const [canales, setCanales] = useState<Record<Canal, boolean>>({ whatsapp: true, sms: false, correo: true });
  const [reglas, setReglas] = useState<Record<string, boolean>>(Object.fromEntries(REGLAS.map((r) => [r.id, true])));
  const [plantilla, setPlantilla] = useState(PLANTILLA_WHATSAPP);
  const [vista, setVista] = useState<"enviado" | "fallido">("enviado");
  const [extra, setExtra] = useState<Mensaje[]>([]);
  const [aviso, setAviso] = useState("");

  const base = useMemo(() => bandejaRecordatorios(s.ventas, s.cliente, s.hoy), [s.ventas, s.cliente, s.hoy]);
  const bandeja = [...extra, ...base].filter((m) => canales[m.canal] && reglas[m.regla.id]);
  const visibles = bandeja.filter((m) => m.estado === vista);

  const ejemplo = base[0];
  const vistaPrevia = aplicarPlantilla(plantilla, {
    nombre: ejemplo?.cliente.split(" ")[0] ?? "María",
    cuota: ejemplo?.cuota.toLowerCase() ?? "cuota 5",
    lote: ejemplo ? describeLotes(s.ventas.find((v) => v.id === ejemplo.ventaId)?.loteIds ?? []).toLowerCase() : "lote 7 manzana G",
    proyecto: s.proyecto.nombre,
    valor: cop(ejemplo?.valor ?? 1_136_707),
    fecha: fecha(ejemplo?.vence ?? s.hoy),
  });

  const enviarAhora = () => {
    const hoyMsgs = base
      .filter((m) => m.enviado === s.hoy && canales[m.canal])
      .map((m) => ({ ...m, id: `${m.id}-ahora-${Date.now()}`, estado: "enviado" as const, error: undefined }));
    setExtra((x) => [...hoyMsgs, ...x]);
    setVista("enviado");
    setAviso(hoyMsgs.length ? `Envío simulado: ${hoyMsgs.length} mensajes de hoy salieron a la cola.` : "No hay recordatorios pendientes para hoy con los canales activos.");
  };

  return (
    <PaginaVistaPrevia
      titulo="Recordatorios de cobro"
      entrega={2}
      subtitulo="Una tarea diaria (08:00) escribe a los clientes con cuotas próximas o vencidas, una sola vez por cuota, regla y canal."
      acciones={<Button onClick={enviarAhora}>Enviar ahora</Button>}
    >
      {aviso && <p role="status" className="mb-4 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{aviso}</p>}
      <div className="grid gap-6 lg:grid-cols-3">
        <Card title="Reglas">
          <ul className="space-y-3">
            {REGLAS.map((r) => (
              <li key={r.id} className="flex items-center justify-between gap-3 text-sm">
                <span>{r.nombre}</span>
                <Interruptor etiqueta={`Regla ${r.nombre}`} activo={reglas[r.id]} onChange={(v) => setReglas((x) => ({ ...x, [r.id]: v }))} />
              </li>
            ))}
          </ul>
        </Card>
        <Card title="Canales">
          <ul className="space-y-3">
            {(Object.keys(CANAL_LABEL) as Canal[]).map((c) => (
              <li key={c} className="flex items-center justify-between gap-3 text-sm">
                <span>{CANAL_LABEL[c]}{c === "sms" && <span className="ml-1 text-xs text-black/45">(texto propio)</span>}</span>
                <Interruptor etiqueta={`Canal ${CANAL_LABEL[c]}`} activo={canales[c]} onChange={(v) => setCanales((x) => ({ ...x, [c]: v }))} />
              </li>
            ))}
          </ul>
          <p className="mt-4 text-xs text-black/50">Solo se escribe a clientes que autorizaron el canal y tienen saldo en esa cuota.</p>
        </Card>
        <Card title="Plantilla de WhatsApp">
          <textarea aria-label="Plantilla de WhatsApp" className={`${inputCls} h-28`} value={plantilla} onChange={(e) => setPlantilla(e.target.value)} />
          <div className="mt-2 flex flex-wrap gap-1">
            {VARIABLES_PLANTILLA.map((v) => (
              <button key={v} type="button" onClick={() => setPlantilla((p) => `${p} ${v}`)} className="rounded bg-black/5 px-1.5 py-0.5 font-mono text-[11px] hover:bg-black/10">{v}</button>
            ))}
          </div>
          <div className="mt-3 rounded-lg bg-[#e7f8dc] px-3 py-2 text-xs text-black/80 shadow-inner">{vistaPrevia}</div>
        </Card>
      </div>

      <Card className="mt-6" title="Bandeja" actions={
        <div role="tablist" className="flex gap-1">
          {(["enviado", "fallido"] as const).map((k) => (
            <button key={k} role="tab" aria-selected={vista === k} onClick={() => setVista(k)} className={`rounded-full px-3 py-1 text-xs font-semibold ${vista === k ? "bg-ink text-white" : "bg-black/5 text-black/60"}`}>
              {k === "enviado" ? "Enviados" : "Fallidos"} ({bandeja.filter((m) => m.estado === k).length})
            </button>
          ))}
        </div>
      }>
        {visibles.length === 0 ? (
          <Empty>Sin mensajes con los filtros actuales.</Empty>
        ) : (
          <div className="max-h-[32rem] overflow-auto">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-white text-left text-xs text-black/55">
                <tr className="border-b border-black/10"><th className="py-2 pr-3">Fecha</th><th className="pr-3">Cliente</th><th className="pr-3">Canal</th><th className="pr-3">Regla</th><th className="pr-3">Cuota</th><th className="pr-3 text-right">Saldo</th><th>{vista === "fallido" ? "Error" : "Estado"}</th></tr>
              </thead>
              <tbody className="divide-y divide-black/5">
                {visibles.slice(0, 80).map((m) => (
                  <tr key={m.id}>
                    <td className="py-2 pr-3 whitespace-nowrap">{fecha(m.enviado)}</td>
                    <td className="pr-3"><Link href={`/ventas/${m.ventaId}`} className="font-medium hover:underline">{m.cliente}</Link><div className="text-xs text-black/45">{m.destino}</div></td>
                    <td className="pr-3">{CANAL_LABEL[m.canal]}</td>
                    <td className="pr-3">{m.regla.nombre}</td>
                    <td className="pr-3 whitespace-nowrap">{m.cuota} · vence {fecha(m.vence)}</td>
                    <td className="num pr-3 text-right">{cop(m.valor)}</td>
                    <td>{m.estado === "fallido" ? <span className="text-xs font-semibold text-red-700">{m.error}</span> : <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-800">Entregado</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </PaginaVistaPrevia>
  );
}
