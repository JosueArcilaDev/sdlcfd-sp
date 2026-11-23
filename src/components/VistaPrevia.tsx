"use client";

import { useState, type ReactNode } from "react";
import { Button, Modal } from "./ui";

/** Etiqueta visible de las pantallas del Pro que todavía no tienen backend. */
export function EtiquetaVistaPrevia({ entrega }: { entrega: 2 | 3 }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-violet-300 bg-violet-50 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-violet-800">
      Vista previa · Entrega {entrega}
    </span>
  );
}

export function PaginaVistaPrevia({ titulo, entrega, subtitulo, acciones, children }: { titulo: string; entrega: 2 | 3; subtitulo?: ReactNode; acciones?: ReactNode; children: ReactNode }) {
  return (
    <>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <EtiquetaVistaPrevia entrega={entrega} />
          <h1 className="mt-2 text-2xl font-bold tracking-tight">{titulo}</h1>
          {subtitulo && <p className="mt-1 text-sm text-black/55">{subtitulo}</p>}
        </div>
        {acciones && <div className="flex flex-wrap gap-2">{acciones}</div>}
      </div>
      <p className="mb-5 rounded-lg border border-violet-200 bg-violet-50/60 px-4 py-2.5 text-xs text-violet-900">
        Pantalla de muestra de la Entrega {entrega}: funciona con los datos de esta demostración, pero no guarda ni envía nada.
      </p>
      {children}
    </>
  );
}

export function Interruptor({ activo, onChange, etiqueta }: { activo: boolean; onChange: (v: boolean) => void; etiqueta: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={activo}
      aria-label={etiqueta}
      onClick={() => onChange(!activo)}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition ${activo ? "bg-emerald-600" : "bg-black/20"}`}
    >
      <span className={`inline-block size-5 rounded-full bg-white shadow transition ${activo ? "translate-x-5" : "translate-x-0.5"}`} />
    </button>
  );
}

/** Botón "Enviar al cliente" (Entrega 2) con confirmación simulada, para el recibo y la promesa. */
export function EnviarAlCliente({ documento, correo, celular }: { documento: string; correo?: string; celular?: string }) {
  const [abierto, setAbierto] = useState(false);
  const [canales, setCanales] = useState({ correo: !!correo, whatsapp: !!celular });
  const [enviado, setEnviado] = useState(false);
  const cerrar = () => {
    setAbierto(false);
    setEnviado(false);
  };
  return (
    <>
      <Button variant="secondary" onClick={() => setAbierto(true)}>Enviar al cliente (correo / WhatsApp)</Button>
      <Modal open={abierto} onClose={cerrar} title={`Enviar ${documento}`}>
        <div className="mb-3"><EtiquetaVistaPrevia entrega={2} /></div>
        {enviado ? (
          <div role="status" className="space-y-3 text-sm">
            <p className="rounded-lg bg-emerald-50 px-3 py-2 font-medium text-emerald-800">Envío simulado: {documento} quedó en la cola de envío.</p>
            <ul className="list-disc pl-5 text-black/70">
              {canales.correo && <li>Correo a {correo}: PDF adjunto con su consecutivo.</li>}
              {canales.whatsapp && <li>WhatsApp a {celular}: plantilla aprobada con el documento.</li>}
            </ul>
            <p className="text-xs text-black/50">En la Entrega 2 el PDF se guarda con su hash y el mismo archivo se reenvía si se pide de nuevo.</p>
            <div className="flex justify-end"><Button onClick={cerrar}>Listo</Button></div>
          </div>
        ) : (
          <div className="space-y-3 text-sm">
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={canales.correo} disabled={!correo} onChange={(e) => setCanales((c) => ({ ...c, correo: e.target.checked }))} />
              Correo {correo ? <span className="text-black/50">({correo})</span> : <span className="text-black/40">(sin correo)</span>}
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={canales.whatsapp} disabled={!celular} onChange={(e) => setCanales((c) => ({ ...c, whatsapp: e.target.checked }))} />
              WhatsApp {celular ? <span className="text-black/50">({celular})</span> : <span className="text-black/40">(sin celular)</span>}
            </label>
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={cerrar}>Cancelar</Button>
              <Button disabled={!canales.correo && !canales.whatsapp} onClick={() => setEnviado(true)}>Enviar</Button>
            </div>
          </div>
        )}
      </Modal>
    </>
  );
}
