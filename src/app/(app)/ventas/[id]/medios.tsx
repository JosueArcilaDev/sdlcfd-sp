"use client";

import { useState } from "react";
import { num, parseMonto } from "@/lib/format";
import { MEDIO_LABEL, armarPartes, pagosSinVoucher, type MedioFormulario } from "@/lib/medios-pago";
import { useStore } from "@/lib/store";
import type { MedioPago, Venta } from "@/lib/types";
import { Field, inputCls } from "@/components/ui";

export const ACEPTA = "application/pdf,image/jpeg,image/png";
/** En la demo no hay almacenamiento de archivos: los vouchers y escaneos no se suben. */
export const AVISO_DEMO = "Subir archivos no está disponible en la demo";

export type DestinoSubida = { ventaId: string; tipo: "soporte_pago" | "promesa_firmada"; pagoId?: string };

export const urlDocumento = (id: string) => `/api/documentos/${id}`;

/**
 * Campos del medio de pago: efectivo, transferencia, consignación o mixto (efectivo + uno de los otros dos).
 * En el sistema real el voucher es obligatorio fuera de efectivo; en la demo no se suben archivos. `listo` dice si el formulario se puede enviar.
 */
export function useMedioPago(total: number) {
  const [medio, setMedio] = useState<MedioFormulario>("efectivo");
  const [efectivo, setEfectivo] = useState("");
  const [otro, setOtro] = useState("");
  const [otroMedio, setOtroMedio] = useState<Exclude<MedioPago, "efectivo">>("transferencia");
  const voucher: File | null = null;
  const { partes, error } = armarPartes({ medio, total, efectivo: parseMonto(efectivo), otro: parseMonto(otro), otroMedio });
  const pideVoucher = medio !== "efectivo";
  const listo = !error && partes.length > 0;
  const reiniciar = () => { setMedio("efectivo"); setEfectivo(""); setOtro(""); };

  const campos = (
    <div className="space-y-3">
      <Field label="Medio de pago">
        <select className={inputCls} value={medio} onChange={(e) => setMedio(e.target.value as MedioFormulario)}>
          <option value="efectivo">Efectivo</option>
          <option value="transferencia">Transferencia</option>
          <option value="consignacion">Consignación</option>
          <option value="mixto">Mixto (efectivo + transferencia o consignación)</option>
        </select>
      </Field>
      {medio === "mixto" && (
        <div className="grid grid-cols-3 gap-3">
          <Field label="Efectivo"><input className={inputCls} inputMode="numeric" placeholder="0" value={efectivo} onChange={(e) => setEfectivo(e.target.value)} /></Field>
          <Field label="Otro medio">
            <select className={inputCls} value={otroMedio} onChange={(e) => setOtroMedio(e.target.value as Exclude<MedioPago, "efectivo">)}>
              <option value="transferencia">Transferencia</option>
              <option value="consignacion">Consignación</option>
            </select>
          </Field>
          <Field label={otroMedio === "transferencia" ? "Por transferencia" : "Por consignación"}>
            <input className={inputCls} inputMode="numeric" placeholder={num(Math.max(0, total - parseMonto(efectivo)))} value={otro} onChange={(e) => setOtro(e.target.value)} />
          </Field>
        </div>
      )}
      {medio === "mixto" && error && <p className="text-xs font-semibold text-amber-700">{error}</p>}
      {pideVoucher && (
        <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">Voucher: en el sistema real es obligatorio en transferencia y consignación (PDF, JPG o PNG). {AVISO_DEMO}.</p>
      )}
    </div>
  );
  return { campos, partes, voucher, listo, reiniciar };
}

/** En la demo no se sube nada: el pago queda registrado sin voucher. */
export async function subirVoucherDe(_voucher: File | null, _ventaId: string, _pagoId: string | undefined) {}

/** Botón de subida: en la demo está deshabilitado y lo explica. */
export function BotonSubir({ texto, etiqueta }: { destino: DestinoSubida; texto: string; etiqueta: string; onSubido?: () => Promise<void> | void }) {
  return (
    <button type="button" disabled aria-label={etiqueta} title={AVISO_DEMO} className="cursor-not-allowed text-xs font-semibold text-slate-400">
      {texto} <span className="font-normal">(no disponible en la demo)</span>
    </button>
  );
}

/** Señal de lo que le falta a la venta: vouchers de pagos y la promesa firmada escaneada. */
export function Pendientes({ venta, onVerRecibos }: { venta: Venta; onVerRecibos: () => void }) {
  const s = useStore();
  const sinVoucher = pagosSinVoucher(venta.pagos);
  const sinEscaneo = !venta.promesaFirmadaId;
  if (!sinVoucher.length && !sinEscaneo) return null;
  return (
    <div role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900">
      <div className="font-semibold">⚠ Pendientes de esta venta</div>
      <ul className="mt-1 list-disc space-y-0.5 pl-5">
        {sinVoucher.length > 0 && (
          <li>
            {sinVoucher.length === 1 ? `El recibo ${sinVoucher[0].recibo} está sin voucher` : `${sinVoucher.length} pagos por transferencia o consignación están sin voucher`}
            {" "}({sinVoucher.map((p) => p.recibo).slice(0, 5).join(", ")}{sinVoucher.length > 5 ? "…" : ""}).{" "}
            {s.puede("pago.registrar") && <button className="font-semibold underline" onClick={onVerRecibos}>Subirlos en Recibos</button>}
          </li>
        )}
        {sinEscaneo && <li>Falta la promesa firmada escaneada{s.puede("promesa.firmada") ? ": súbala junto a la fecha de firma." : "."}</li>}
      </ul>
    </div>
  );
}

export { MEDIO_LABEL };
