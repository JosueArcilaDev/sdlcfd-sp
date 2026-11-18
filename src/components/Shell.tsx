"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import { PROYECTO } from "@/config/empresa";
import { fecha } from "@/lib/format";
import { HOY } from "@/lib/store";

const NAV = [
  { href: "/inicio", label: "Inicio", icon: "M3 12l9-8 9 8M5 10v10h14V10" },
  { href: "/mapa", label: "Mapa de lotes", icon: "M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3zM9 3v15M15 6v15" },
  { href: "/ventas/nueva", label: "Nueva promesa", icon: "M12 5v14M5 12h14" },
  { href: "/ventas", label: "Ventas y cartera", icon: "M4 19h16M7 16V9M12 16V5M17 16v-4" },
  { href: "/simulador", label: "Tabla de amortización", icon: "M4 4h16v16H4zM4 9h16M4 14h16M9 4v16" },
  { href: "/lotes", label: "Lotes", icon: "M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z" },
  { href: "/clientes", label: "Clientes", icon: "M16 19v-1a4 4 0 00-4-4H7a4 4 0 00-4 4v1M9.5 10a3.5 3.5 0 100-7 3.5 3.5 0 000 7zM21 19v-1a4 4 0 00-3-3.87M16 3.13a3.5 3.5 0 010 6.75" },
];

export function Icon({ d, className = "size-5" }: { d: string; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      <path d={d} />
    </svg>
  );
}

export function Shell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const active = (href: string) => (href === "/inicio" ? path === "/inicio" : href === "/ventas" ? path === "/ventas" || /^\/ventas\/v/.test(path) : path.startsWith(href));

  return (
    <div className="min-h-screen lg:flex">
      <aside className={`no-print fixed inset-y-0 left-0 z-40 flex w-64 transform flex-col border-r border-black/8 bg-white transition lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 ${open ? "translate-x-0" : "-translate-x-full"}`}>
        <div className="border-b border-black/8 px-5 pb-4 pt-5">
          <Link href="/" title="Volver a la presentación">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/gemma-logo.png" alt="Gemma Constructora e Inmobiliaria" className="w-44" />
          </Link>
          <div className="mt-3 text-[11px] font-semibold uppercase tracking-[0.18em] text-black/45">SDLCFD SP</div>
        </div>
        <div className="px-5 py-4">
          <div className="text-[11px] uppercase tracking-wider text-black/40">Proyecto</div>
          <div className="mt-0.5 text-sm font-bold">{PROYECTO.nombre}</div>
          <div className="text-xs text-black/50">{PROYECTO.municipio}</div>
        </div>
        <nav className="flex-1 space-y-0.5 px-3">
          {NAV.map((n) => (
            <Link
              key={n.href}
              href={n.href}
              onClick={() => setOpen(false)}
              className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition ${active(n.href) ? "bg-brand-500 font-semibold text-white" : "text-black/70 hover:bg-brand-50 hover:text-black"}`}
            >
              <Icon d={n.icon} />
              {n.label}
            </Link>
          ))}
        </nav>
        <div className="border-t border-black/8 px-5 py-4 text-xs text-black/50">
          <div className="font-semibold text-black/80">Gerencia</div>
          Prototipo · datos simulados
          <Link href="/" className="mt-2 block font-semibold text-brand-700 hover:underline">← Volver a la presentación</Link>
        </div>
      </aside>
      {open && <div className="no-print fixed inset-0 z-30 bg-black/40 lg:hidden" onClick={() => setOpen(false)} />}

      <div className="min-w-0 flex-1">
        <header className="no-print sticky top-0 z-20 flex h-14 items-center justify-between border-b border-black/6 bg-white/90 px-4 backdrop-blur lg:px-8">
          <button className="rounded-lg p-2 hover:bg-black/5 lg:hidden" onClick={() => setOpen(true)} aria-label="Menú">
            <Icon d="M4 6h16M4 12h16M4 18h16" />
          </button>
          <div className="hidden text-sm text-black/50 lg:block">Hoy · {fecha(HOY)}</div>
          <div className="rounded-full bg-brand-50 px-3 py-1 text-xs font-medium text-brand-700">Modo demostración: los cambios se pierden al recargar</div>
        </header>
        <main className="print-reset mx-auto max-w-7xl p-4 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
