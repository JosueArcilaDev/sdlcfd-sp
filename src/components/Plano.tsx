"use client";

import { useEffect, useRef } from "react";
import { centroDentro, encuadre, type Caja } from "@/lib/plano";
import type { EstadoLote } from "@/lib/types";

/** Caja del elemento en coordenadas del <svg> raíz (respeta las transformaciones de grupos del CAD). */
function cajaEnSvg(el: SVGGraphicsElement, svg: SVGSVGElement): Caja {
  const b = el.getBBox();
  const m = svg.getScreenCTM()?.inverse().multiply(el.getScreenCTM() ?? new DOMMatrix());
  if (!m) return { x: b.x, y: b.y, width: b.width, height: b.height };
  const pts = [[b.x, b.y], [b.x + b.width, b.y], [b.x, b.y + b.height], [b.x + b.width, b.y + b.height]].map(([x, y]) => new DOMPoint(x, y).matrixTransform(m));
  const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
  return { x: Math.min(...xs), y: Math.min(...ys), width: Math.max(...xs) - Math.min(...xs), height: Math.max(...ys) - Math.min(...ys) };
}

/** Oculta los lotes fuera de la etapa (y sus números) y encuadra el plano en los lotes de la etapa. */
function aplicarEtapa(root: HTMLElement, lotes: SVGGraphicsElement[], enEtapa?: (id: string) => boolean) {
  const svg = root.querySelector("svg");
  if (!svg) return;
  if (svg.dataset.vbOriginal === undefined) svg.dataset.vbOriginal = svg.getAttribute("viewBox") ?? "";
  const fuera = enEtapa ? lotes.filter((el) => !enEtapa(el.id)) : [];
  lotes.forEach((el) => (el.dataset.fuera = fuera.includes(el) ? "1" : "0"));
  const textos = Array.from(svg.querySelectorAll<SVGTextElement>("text"));
  if (!fuera.length) {
    textos.forEach((t) => (t.dataset.fuera = "0"));
    const vb = svg.dataset.vbOriginal;
    if (vb) svg.setAttribute("viewBox", vb);
    else svg.removeAttribute("viewBox");
    return;
  }
  const cajasFuera = fuera.map((el) => cajaEnSvg(el, svg));
  const dentro = lotes.filter((el) => !fuera.includes(el)).map((el) => cajaEnSvg(el, svg));
  textos.forEach((t) => (t.dataset.fuera = centroDentro(cajaEnSvg(t, svg), cajasFuera) ? "1" : "0"));
  const vb = encuadre(dentro, 20);
  if (vb) svg.setAttribute("viewBox", `${vb.x} ${vb.y} ${vb.width} ${vb.height}`);
}

/**
 * Pinta cualquier SVG de plano: busca cada figura cuyo id sea un código de lote
 * y le pone data-estado para colorearla. Funciona igual con el SVG exportado del CAD.
 */
export function Plano({
  svg,
  estadoDe,
  seleccionado,
  visible,
  enEtapa,
  onSelect,
  onHover,
}: {
  svg: string;
  estadoDe: (id: string) => EstadoLote | undefined;
  seleccionado?: string | null;
  visible?: (id: string) => boolean;
  /** Lotes de la etapa elegida; los demás se ocultan y el plano se encuadra en estos. */
  enEtapa?: (id: string) => boolean;
  onSelect: (id: string) => void;
  onHover?: (id: string | null) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    const lotes: SVGGraphicsElement[] = [];
    let elegido: SVGElement | null = null;
    root.querySelectorAll<SVGGraphicsElement>("[id]").forEach((el) => {
      const estado = estadoDe(el.id);
      if (!estado) return;
      lotes.push(el);
      el.classList.add("lote");
      el.dataset.estado = estado;
      el.dataset.sel = el.id === seleccionado ? "1" : "0";
      el.dataset.oculto = visible && !visible(el.id) ? "1" : "0";
      if (el.id === seleccionado) elegido = el;
    });
    // Marca en la raíz si hay un lote seleccionado.
    root.dataset.seleccion = elegido ? "1" : "0";
    // El SVG no tiene z-index: se pasa la figura al final de su grupo para que su borde no quede tapado por las vecinas.
    const fig = elegido as SVGElement | null;
    if (fig?.parentNode && fig.parentNode.lastElementChild !== fig) fig.parentNode.appendChild(fig);
    aplicarEtapa(root, lotes, enEtapa);
  }, [svg, estadoDe, seleccionado, visible, enEtapa]);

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
