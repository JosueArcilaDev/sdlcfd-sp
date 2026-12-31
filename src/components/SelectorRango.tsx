"use client";

import { rangoAnio, rangoMeses, ultimos12Meses, type Rango } from "@/lib/historial-pagos";
import { inputCls } from "./ui";

/** Rango de fechas día a día, mes a mes o por año; las tres formas terminan en el mismo par desde/hasta. */
export function SelectorRango({ rango, onCambio, hoy, anios }: { rango: Rango; onCambio: (r: Rango) => void; hoy: string; anios: number[] }) {
  const boton = (activo: boolean) =>
    `rounded-full px-3 py-1.5 text-xs font-semibold transition ${activo ? "bg-ink text-white" : "bg-black/5 text-black/70 hover:bg-black/10"}`;
  const igual = (r: Rango) => r.desde === rango.desde && r.hasta === rango.hasta;
  const u12 = ultimos12Meses(hoy);
  return (
    <div className="flex flex-wrap items-end gap-4">
      <label className="block">
        <span className="mb-1 block text-xs font-semibold text-black/60">Desde</span>
        <input type="date" className={`${inputCls} w-auto`} value={rango.desde} max={rango.hasta} onChange={(e) => e.target.value && onCambio({ ...rango, desde: e.target.value })} />
      </label>
      <label className="block">
        <span className="mb-1 block text-xs font-semibold text-black/60">Hasta</span>
        <input type="date" className={`${inputCls} w-auto`} value={rango.hasta} min={rango.desde} onChange={(e) => e.target.value && onCambio({ ...rango, hasta: e.target.value })} />
      </label>
      <label className="block">
        <span className="mb-1 block text-xs font-semibold text-black/60">Mes inicial</span>
        <input type="month" className={`${inputCls} w-auto`} value={rango.desde.slice(0, 7)} onChange={(e) => e.target.value && onCambio(rangoMeses(e.target.value, rango.hasta.slice(0, 7) < e.target.value ? e.target.value : rango.hasta.slice(0, 7)))} />
      </label>
      <label className="block">
        <span className="mb-1 block text-xs font-semibold text-black/60">Mes final</span>
        <input type="month" className={`${inputCls} w-auto`} value={rango.hasta.slice(0, 7)} onChange={(e) => e.target.value && onCambio(rangoMeses(rango.desde.slice(0, 7) > e.target.value ? e.target.value : rango.desde.slice(0, 7), e.target.value))} />
      </label>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Atajos de rango">
        {anios.map((a) => (
          <button key={a} type="button" className={boton(igual(rangoAnio(a)))} onClick={() => onCambio(rangoAnio(a))}>{a}</button>
        ))}
        <button type="button" className={boton(igual(u12))} onClick={() => onCambio(u12)}>Últimos 12 meses</button>
      </div>
    </div>
  );
}
