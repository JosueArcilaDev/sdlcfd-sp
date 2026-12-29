"use client";

import { createAuthClient } from "better-auth/react";
import Link, { useLinkStatus } from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState, useTransition, type ReactNode } from "react";
import { fecha } from "@/lib/format";
import { MODO_DEMO } from "@/lib/demo";
import { useStore } from "@/lib/store";
import type { Accion } from "@/modules/permisos";
import { cambiarProyecto } from "@/server/acciones";
import { SIN_ETAPA, TODAS } from "@/lib/etapas";

const authClient = createAuthClient();

const NAV: { href: string; label: string; icon: string; permiso?: Accion }[] = [
  { href: "/inicio", label: "Inicio", icon: "M3 12l9-8 9 8M5 10v10h14V10" },
  { href: "/mapa", label: "Mapa de lotes", icon: "M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3zM9 3v15M15 6v15" },
  { href: "/ventas/nueva", label: "Nueva promesa", icon: "M12 5v14M5 12h14", permiso: "vender" },
  { href: "/ventas", label: "Ventas y cartera", icon: "M4 19h16M7 16V9M12 16V5M17 16v-4" },
  // Gerencia, cartera y contabilidad (los roles que ven todas las ventas).
  { href: "/reportes/intereses", label: "Informe de intereses", icon: "M5 19L19 5M7.5 9a1.5 1.5 0 100-3 1.5 1.5 0 000 3zM16.5 18a1.5 1.5 0 100-3 1.5 1.5 0 000 3z", permiso: "ventas.ver_todas" },
  { href: "/simulador", label: "Tabla de amortización", icon: "M4 4h16v16H4zM4 9h16M4 14h16M9 4v16" },
  { href: "/lotes", label: "Lotes", icon: "M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z" },
  { href: "/clientes", label: "Clientes", icon: "M16 19v-1a4 4 0 00-4-4H7a4 4 0 00-4 4v1M9.5 10a3.5 3.5 0 100-7 3.5 3.5 0 000 7zM21 19v-1a4 4 0 00-3-3.87M16 3.13a3.5 3.5 0 010 6.75" },
  { href: "/config/empresa", label: "Empresa", icon: "M3 21h18M5 21V7l7-4 7 4v14M9 9h1M14 9h1M9 13h1M14 13h1M10 21v-4h4v4", permiso: "config.editar" },
  { href: "/config/proyecto", label: "Proyecto", icon: "M4 7h16M4 12h16M4 17h10M18 15v4M16 17h4", permiso: "config.editar" },
  { href: "/config/bitacora", label: "Bitácora", icon: "M7 3h10a2 2 0 012 2v14a2 2 0 01-2 2H7a2 2 0 01-2-2V5a2 2 0 012-2zM9 8h6M9 12h6M9 16h4", permiso: "bitacora.ver" },
  { href: "/config/usuarios", label: "Usuarios", icon: "M12 15a3 3 0 100-6 3 3 0 000 6zM19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 11-2.83 2.83l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 11-4 0v-.09A1.65 1.65 0 009 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 11-2.83-2.83l.06-.06A1.65 1.65 0 004.6 15a1.65 1.65 0 00-1.51-1H3a2 2 0 110-4h.09A1.65 1.65 0 004.6 9a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 112.83-2.83l.06.06A1.65 1.65 0 009 4.6a1.65 1.65 0 001-1.51V3a2 2 0 114 0v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 112.83 2.83l-.06.06A1.65 1.65 0 0019.4 9a1.65 1.65 0 001.51 1H21a2 2 0 110 4h-.09a1.65 1.65 0 00-1.51 1z", permiso: "usuarios.gestionar" },
];

/** Pantallas del Pro (Entregas 2 y 3) que solo existen como vista previa en la demostración. */
const NAV_PRO: typeof NAV = [
  { href: "/pro/recordatorios", label: "Recordatorios de cobro", icon: "M18 8a6 6 0 10-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 01-3.4 0", permiso: "pago.registrar" },
  { href: "/pro/conciliacion", label: "Conciliación Davivienda", icon: "M3 10h18M5 10V20M19 10V20M9 10v10M15 10v10M2 20h20M12 3l9 5H3z", permiso: "pago.registrar" },
  { href: "/pro/tasa-mora", label: "Tasa de mora mensual", icon: "M19 5L5 19M6.5 9a2.5 2.5 0 100-5 2.5 2.5 0 000 5zM17.5 20a2.5 2.5 0 100-5 2.5 2.5 0 000 5z", permiso: "pago.registrar" },
  { href: "/pro/plano", label: "Editor de plano / DXF", icon: "M12 20h9M16.5 3.5a2.1 2.1 0 013 3L7 19l-4 1 1-4z", permiso: "lote.editar" },
  { href: "/pro/importar", label: "Importar ventas (Excel)", icon: "M12 3v12M7 10l5 5 5-5M5 21h14", permiso: "config.editar" },
  { href: "/reportes", label: "Reportes", icon: "M4 19h16M7 16v-5M12 16V8M17 16v-8", permiso: "ventas.ver_todas" },
];

const ROL_LABEL = { gerencia: "Gerencia", asesor: "Asesor", cartera: "Cartera", contabilidad: "Contabilidad" } as const;

export function Icon({ d, className = "size-5" }: { d: string; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      <path d={d} />
    </svg>
  );
}

/**
 * Indicador al instante en el enlace del menú mientras llega la página: el clic se siente de inmediato aunque el
 * servidor tarde. (No usamos loading.tsx: con streaming la respuesta sale con 200 antes de que una página llame a
 * notFound(), y las rutas prohibidas deben responder 404.)
 */
function Cargando() {
  const { pending } = useLinkStatus();
  if (!pending) return null;
  return (
    <span role="status" aria-label="Cargando" className="ml-auto size-3.5 shrink-0 animate-spin rounded-full border-2 border-current border-t-transparent" />
  );
}

export function Shell({ children }: { children: ReactNode }) {
  const s = useStore();
  const path = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [cambiando, startCambio] = useTransition();
  const active = (href: string) => (href === "/inicio" ? path === "/inicio" : href === "/ventas" ? path === "/ventas" || (/^\/ventas\//.test(path) && path !== "/ventas/nueva") : href === "/reportes" ? path === "/reportes" : path.startsWith(href));

  const item = (n: (typeof NAV)[number]) => (
    <Link
      key={n.href}
      href={n.href}
      onClick={() => setOpen(false)}
      className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition ${active(n.href) ? "bg-brand-500 font-semibold text-white" : "text-black/70 hover:bg-brand-50 hover:text-black"}`}
    >
      <Icon d={n.icon} />
      {n.label}
      <Cargando />
    </Link>
  );

  const elegirProyecto = (id: string) =>
    startCambio(async () => {
      // cambiarProyecto revalida el layout: la respuesta ya trae los datos del proyecto nuevo.
      await cambiarProyecto(id);
    });

  const elegirEtapa = (etapaId: string) =>
    startCambio(async () => {
      await s.dispatch({ type: "cambiarEtapa", etapaId });
    });
  const haySinEtapa = s.lotes.some((l) => l.etapaId === null);

  const salir = async () => {
    await authClient.signOut();
    router.push("/ingresar");
    router.refresh();
  };

  return (
    <div className="min-h-screen lg:flex">
      <aside className={`no-print fixed inset-y-0 left-0 z-40 flex w-64 transform flex-col border-r border-black/8 bg-white transition lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 ${open ? "translate-x-0" : "-translate-x-full"}`}>
        <div className="border-b border-black/8 px-5 pb-4 pt-5">
          <Link href="/inicio">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/santa-providencia-logo.png" alt="Constructora Santa Providencia S.A.S." className="w-44" />
          </Link>
          <div className="mt-3 text-[11px] font-semibold uppercase tracking-[0.18em] text-black/45">SDLCFD SP</div>
        </div>
        <div className="px-5 py-4">
          <div className="text-[11px] uppercase tracking-wider text-black/40">Proyecto</div>
          {s.proyectos.length > 1 ? (
            <select aria-label="Proyecto" className="mt-0.5 w-full rounded-md border border-black/12 bg-white px-2 py-1 text-sm font-bold" value={s.proyecto.id} disabled={cambiando} onChange={(e) => elegirProyecto(e.target.value)}>
              {s.proyectos.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
            </select>
          ) : (
            <div className="mt-0.5 text-sm font-bold">{s.proyecto.nombre}</div>
          )}
          <div className="text-xs text-black/50">{s.proyecto.municipio}</div>
          {s.etapas.length > 0 && (
            <>
              <div className="mt-3 text-[11px] uppercase tracking-wider text-black/40">Etapa</div>
              <select aria-label="Etapa" className="mt-0.5 w-full rounded-md border border-black/12 bg-white px-2 py-1 text-sm font-semibold" value={s.etapaSeleccionada} disabled={cambiando} onChange={(e) => elegirEtapa(e.target.value)}>
                <option value={TODAS}>Todas</option>
                {s.etapas.map((e) => <option key={e.id} value={e.id}>{e.nombre}</option>)}
                {haySinEtapa && <option value={SIN_ETAPA}>Sin etapa</option>}
              </select>
            </>
          )}
        </div>
        <nav className="min-h-0 flex-1 space-y-0.5 overflow-y-auto px-3">
          {NAV.filter((n) => !n.permiso || s.puede(n.permiso)).map(item)}
          {MODO_DEMO && (
            <>
              <div className="px-3 pb-1 pt-4 text-[11px] font-semibold uppercase tracking-wider text-violet-700/80">Pro (vista previa)</div>
              {NAV_PRO.filter((n) => !n.permiso || s.puede(n.permiso)).map(item)}
            </>
          )}
        </nav>
        <div className="border-t border-black/8 px-5 py-4 text-xs text-black/50">
          <div className="font-semibold text-black/80">{s.usuario.nombre}</div>
          {ROL_LABEL[s.usuario.rol]}
          <button onClick={salir} className="mt-2 block font-semibold text-brand-700 hover:underline">Salir</button>
        </div>
      </aside>
      {open && <div className="no-print fixed inset-0 z-30 bg-black/40 lg:hidden" onClick={() => setOpen(false)} />}

      <div className="min-w-0 flex-1">
        <header className="no-print sticky top-0 z-20 flex h-14 items-center justify-between border-b border-black/6 bg-white/90 px-4 backdrop-blur lg:px-8">
          <button className="rounded-lg p-2 hover:bg-black/5 lg:hidden" onClick={() => setOpen(true)} aria-label="Menú">
            <Icon d="M4 6h16M4 12h16M4 18h16" />
          </button>
          <div className="hidden text-sm text-black/50 lg:block">Hoy · {fecha(s.hoy)}</div>
          {MODO_DEMO && <div role="note" className="rounded-full border border-amber-300 bg-amber-50 px-3 py-1 text-[11px] font-semibold text-amber-800">Demostración · datos ficticios</div>}
          <div className="rounded-full bg-brand-50 px-3 py-1 text-xs font-medium text-brand-700">{s.usuario.nombre} · {ROL_LABEL[s.usuario.rol]}</div>
        </header>
        <main className="print-reset mx-auto max-w-7xl p-4 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
