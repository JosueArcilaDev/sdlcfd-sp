"use client";

import { useEffect, useRef } from "react";
import type { EstadoLote } from "@/lib/types";

/**
 * Pinta cualquier SVG de plano: busca cada figura cuyo id sea un código de lote
 * y le pone data-estado para colorearla. Funciona igual con el SVG exportado del CAD.
 */
export function Plano({
  svg,
  estadoDe,
  seleccionado,
  visible,
  onSelect,
  onHover,
}: {
  svg: string;
  estadoDe: (id: string) => EstadoLote | undefined;
  seleccionado?: string | null;
  visible?: (id: string) => boolean;
  onSelect: (id: string) => void;
  onHover?: (id: string | null) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    let elegido: SVGElement | null = null;
    root.querySelectorAll<SVGElement>("[id]").forEach((el) => {
      const estado = estadoDe(el.id);
      if (!estado) return;
      el.classList.add("lote");
      el.dataset.estado = estado;
      el.dataset.sel = el.id === seleccionado ? "1" : "0";
      el.dataset.oculto = visible && !visible(el.id) ? "1" : "0";
      if (el.id === seleccionado) elegido = el;
    });
    // Con un lote seleccionado, el resto se pinta en grises (CSS `.plano[data-seleccion="1"]`).
    root.dataset.seleccion = elegido ? "1" : "0";
    // El SVG no tiene z-index: se pasa la figura al final de su grupo para que su borde no quede tapado por las vecinas.
    const fig = elegido as SVGElement | null;
    if (fig?.parentNode && fig.parentNode.lastElementChild !== fig) fig.parentNode.appendChild(fig);
  }, [svg, estadoDe, seleccionado, visible]);

  const loteDe = (t: EventTarget | null) => {
    const el = (t as Element | null)?.closest?.("[id]");
    return el && estadoDe(el.id) ? el.id : null;
  };

  return (
    <div
      ref={ref}
      className="plano select-none"
      onClick={(e) => {
        const id = loteDe(e.target);
        if (id) onSelect(id);
      }}
      onMouseOver={(e) => onHover?.(loteDe(e.target))}
      onMouseLeave={() => onHover?.(null)}
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}

export function Leyenda({ conteo }: { conteo: Record<EstadoLote, number> }) {
  const items: [EstadoLote, string, string][] = [
    ["disponible", "Disponible", "bg-disponible"],
    ["separado", "Separado", "bg-separado"],
    ["vendido", "Vendido", "bg-vendido"],
    ["bloqueado", "Bloqueado", "bg-bloqueado"],
  ];
  return (
    <div className="flex flex-wrap gap-4 text-xs">
      {items.map(([k, label, bg]) => (
        <span key={k} className="flex items-center gap-1.5">
          <span className={`size-3 rounded-sm ${bg}`} />
          {label} <b className="num">{conteo[k]}</b>
        </span>
      ))}
    </div>
  );
}
