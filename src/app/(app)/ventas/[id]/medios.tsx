"use client";

import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { num, parseMonto } from "@/lib/format";
import { MEDIO_LABEL, armarPartes, pagosSinVoucher, type MedioFormulario } from "@/lib/medios-pago";
import { useStore } from "@/lib/store";
import { subirArchivo, type DestinoSubida } from "@/lib/subir";
import type { MedioPago, Venta } from "@/lib/types";
import { Field, inputCls } from "@/components/ui";

export const ACEPTA = "application/pdf,image/jpeg,image/png";
export const urlDocumento = (id: string) => `/api/documentos/${id}`;

/**
 * Campos del medio de pago: efectivo, transferencia, consignación o mixto (efectivo + uno de los otros dos).
 * Fuera de efectivo el voucher es obligatorio. `listo` dice si el formulario se puede enviar.
 */
export function useMedioPago(total: number) {
  const [medio, setMedio] = useState<MedioFormulario>("efectivo");
  const [efectivo, setEfectivo] = useState("");
  const [otro, setOtro] = useState("");
  const [otroMedio, setOtroMedio] = useState<Exclude<MedioPago, "efectivo">>("transferencia");
  const [voucher, setVoucher] = useState<File | null>(null);
  const { partes, error } = armarPartes({ medio, total, efectivo: parseMonto(efectivo), otro: parseMonto(otro), otroMedio });
  const pideVoucher = medio !== "efectivo";
  const listo = !error && partes.length > 0 && (!pideVoucher || !!voucher);
  const reiniciar = () => { setMedio("efectivo"); setEfectivo(""); setOtro(""); setVoucher(null); };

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
        <Field label="Voucher" hint="Obligatorio en transferencia y consignación · PDF, JPG o PNG, hasta 15 MB">
          <input type="file" accept={ACEPTA} className="block w-full text-sm" onChange={(e) => setVoucher(e.target.files?.[0] ?? null)} />
        </Field>
      )}
    </div>
  );
  return { campos, partes, voucher, listo, reiniciar };
}

/** Sube el voucher de un pago recién registrado; si falla, el pago queda registrado y se avisa. */
export async function subirVoucherDe(voucher: File | null, ventaId: string, pagoId: string | undefined) {
  if (!voucher || !pagoId) return;
  const r = await subirArchivo(voucher, { ventaId, tipo: "soporte_pago", pagoId });
  if (!r.ok) alert(`El pago quedó registrado, pero el voucher no se subió: ${r.error}. Súbalo desde la pestaña Recibos.`);
}

/** Botón que abre el selector de archivo y sube de una vez (voucher de un pago o promesa firmada). */
export function BotonSubir({ destino, texto, etiqueta, onSubido }: { destino: DestinoSubida; texto: string; etiqueta: string; onSubido?: () => Promise<void> | void }) {
  const router = useRouter();
  const id = useId();
  const [estado, setEstado] = useState<"" | "subiendo" | string>("");
  return (
    <span className="inline-flex items-center gap-2">
      <label htmlFor={id} className="cursor-pointer text-xs font-semibold text-brand-700 hover:underline">
        {estado === "subiendo" ? "Subiendo…" : texto}
      </label>
      <input
        id={id}
        type="file"
        accept={ACEPTA}
        aria-label={etiqueta}
        className="sr-only"
        disabled={estado === "subiendo"}
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (!f) return;
          setEstado("subiendo");
          const r = await subirArchivo(f, destino);
          if (!r.ok) return setEstado(r.error);
          await onSubido?.();
          setEstado("");
          router.refresh();
        }}
      />
      {estado && estado !== "subiendo" && <span className="text-xs text-red-700">{estado}</span>}
    </span>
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
