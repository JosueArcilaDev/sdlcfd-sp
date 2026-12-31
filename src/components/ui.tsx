"use client";

import type { ReactNode } from "react";
import type { EstadoLote } from "@/lib/types";
import type { EstadoCuota } from "@/lib/finance";

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-black/55">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function Card({ children, className = "", title, actions }: { children: ReactNode; className?: string; title?: ReactNode; actions?: ReactNode }) {
  return (
    <section aria-label={typeof title === "string" ? title : undefined} className={`rounded-xl border border-black/6 bg-white shadow-sm ${className}`}>
      {title && (
        <div className="flex items-center justify-between gap-3 border-b border-black/6 px-5 py-3.5">
          <h2 className="text-sm font-semibold">{title}</h2>
          {actions}
        </div>
      )}
      <div className="p-5">{children}</div>
    </section>
  );
}

export function Stat({
  label,
  value,
  hint,
  tone = "default",
  onClick,
  activo,
  controla,
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  tone?: "default" | "danger" | "good";
  /** Con `onClick` la tarjeta es un botón (abre un detalle); `activo` la resalta. */
  onClick?: () => void;
  activo?: boolean;
  /** id del panel que abre (aria-controls). */
  controla?: string;
}) {
  const color = tone === "danger" ? "text-red-700" : tone === "good" ? "text-emerald-700" : "text-black/85";
  const contenido = (
    <>
      <div className="text-xs font-medium text-black/50">{label}</div>
      <div className={`num mt-1 text-2xl font-bold tracking-tight ${color}`}>{value}</div>
      {hint && <div className="mt-1 text-xs text-black/50">{hint}</div>}
    </>
  );
  if (!onClick) return <div className="rounded-xl border border-black/6 bg-white p-4 shadow-sm">{contenido}</div>;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-expanded={!!activo}
      aria-controls={controla}
      className={`rounded-xl border bg-white p-4 text-left shadow-sm outline-none transition hover:border-brand-500/60 hover:shadow-md focus-visible:ring-2 focus-visible:ring-brand-500 ${activo ? "border-brand-500 ring-2 ring-brand-500/40" : "border-black/6"}`}
    >
      {contenido}
    </button>
  );
}

const LOTE_STYLE: Record<EstadoLote, string> = {
  disponible: "bg-emerald-100 text-emerald-800",
  separado: "bg-amber-100 text-amber-800",
  vendido: "bg-blue-100 text-blue-800",
  bloqueado: "bg-gray-200 text-gray-700",
};
export const LOTE_LABEL: Record<EstadoLote, string> = { disponible: "Disponible", separado: "Separado", vendido: "Escriturado", bloqueado: "Bloqueado" };

export function BadgeLote({ estado }: { estado: EstadoLote }) {
  return <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${LOTE_STYLE[estado]}`}>{LOTE_LABEL[estado]}</span>;
}

const CUOTA_STYLE: Record<EstadoCuota, string> = {
  pagada: "bg-emerald-100 text-emerald-800",
  parcial: "bg-amber-100 text-amber-800",
  vencida: "bg-red-100 text-red-800",
  pendiente: "bg-gray-100 text-gray-600",
};
const CUOTA_LABEL: Record<EstadoCuota, string> = { pagada: "Pagada", parcial: "Parcial", vencida: "Vencida", pendiente: "Pendiente" };

export function BadgeCuota({ estado }: { estado: EstadoCuota }) {
  return <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${CUOTA_STYLE[estado]}`}>{CUOTA_LABEL[estado]}</span>;
}

export function BadgeCartera({ diasMora }: { diasMora: number }) {
  if (diasMora <= 0) return <span className="inline-flex rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">Al día</span>;
  const tone = diasMora > 60 ? "bg-red-600 text-white" : "bg-red-100 text-red-800";
  return <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${tone}`}>Mora {diasMora} d</span>;
}

export function Button({ children, variant = "primary", className = "", ...props }: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "secondary" | "ghost" | "danger" }) {
  const v = {
    primary: "bg-brand-600 text-white hover:bg-brand-700 disabled:bg-black/20",
    secondary: "border border-black/12 bg-white hover:bg-black/3",
    ghost: "hover:bg-black/5",
    danger: "bg-red-600 text-white hover:bg-red-700",
  }[variant];
  return (
    <button {...props} className={`inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition disabled:cursor-not-allowed ${v} ${className}`}>
      {children}
    </button>
  );
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-semibold text-black/60">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-black/45">{hint}</span>}
    </label>
  );
}

export const inputCls = "w-full rounded-lg border border-black/12 bg-white px-3 py-2 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20";

export function Modal({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={title} className={`max-h-[90vh] w-full overflow-auto rounded-2xl bg-white shadow-xl ${wide ? "max-w-4xl" : "max-w-lg"}`} onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-black/6 px-5 py-4">
          <h3 className="font-semibold">{title}</h3>
          <button onClick={onClose} className="rounded-lg p-1 text-black/50 hover:bg-black/5" aria-label="Cerrar">
            ✕
          </button>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="rounded-lg border border-dashed border-black/15 p-6 text-center text-sm text-black/50">{children}</div>;
}
