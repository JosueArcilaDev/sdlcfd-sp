"use client";

import { useEffect, useLayoutEffect, useRef } from "react";
import { encuadre, textoOculto, type Caja } from "@/lib/plano";
import type { EstadoLote } from "@/lib/types";

/**
 * Caja del elemento en coordenadas del <svg> raíz (respeta las transformaciones de grupos del CAD).
 * null si el elemento no se dibuja (dentro de <defs>, <symbol>, display:none) o el navegador no puede medirlo.
 */
function cajaEnSvg(el: SVGGraphicsElement, svg: SVGSVGElement): Caja | null {
  let b: DOMRect, ctm: DOMMatrix | null, raiz: DOMMatrix | null;
  try {
    b = el.getBBox();
    ctm = el.getScreenCTM();
    raiz = svg.getScreenCTM();
  } catch {
    return null;
  }
  if (!ctm) return null;
  const m = raiz?.inverse().multiply(ctm);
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
  const enFuera = new Set(fuera);
  lotes.forEach((el) => (el.dataset.fuera = enFuera.has(el) ? "1" : "0"));
  const textos = Array.from(svg.querySelectorAll<SVGTextElement>("text"));
  if (!fuera.length) {
    textos.forEach((t) => (t.dataset.fuera = "0"));
    const vb = svg.dataset.vbOriginal;
    if (vb) svg.setAttribute("viewBox", vb);
    else svg.removeAttribute("viewBox");
    return;
  }
  const fueraSet = new Set(fuera);
  const medir = (els: SVGGraphicsElement[]) => els.map((el) => cajaEnSvg(el, svg)).filter((k): k is Caja => k !== null);
  const cajasFuera = medir(fuera);
  const dentro = medir(lotes.filter((el) => !fueraSet.has(el)));
  textos.forEach((t) => {
    const caja = cajaEnSvg(t, svg);
    t.dataset.fuera = caja && textoOculto(caja, cajasFuera, dentro) ? "1" : "0";
  });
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

  // El SVG se escribe a mano y solo cuando cambia: con dangerouslySetInnerHTML, React lo reescribía en
  // cada render (p. ej. al mover el cursor) y se perdían las marcas de selección y estado.
  useLayoutEffect(() => {
    if (ref.current) ref.current.innerHTML = svg;
  }, [svg]);

  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    const lotes: SVGGraphicsElement[] = [];
    let elegido: SVGGraphicsElement | null = null;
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
    // Con un lote seleccionado, el resto se oscurece (CSS `.plano[data-seleccion="1"]`).
    root.dataset.seleccion = elegido ? "1" : "0";
    // El SVG no tiene z-index: la figura elegida pasa al final de su grupo para que su borde no quede tapado.
    const fig = elegido as SVGGraphicsElement | null;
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
    />
  );
}

export function Leyenda({ conteo }: { conteo: Record<EstadoLote, number> }) {
  const items: [EstadoLote, string, string][] = [
    ["disponible", "Disponible", "bg-disponible"],
    ["separado", "Separado", "bg-separado"],
    ["vendido", "Escriturado", "bg-vendido"],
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
