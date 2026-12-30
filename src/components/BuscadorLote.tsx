"use client";

import { useEffect, useId, useRef, useState } from "react";
import { buscarLotes } from "@/lib/buscar-lote";
import type { Lote } from "@/lib/types";
import { inputCls } from "@/components/ui";

const etiqueta = (l: Lote) => `Manzana ${l.manzana} · Lote ${l.numero}`;

/**
 * Campo para escoger un lote escribiendo: "G" deja la manzana G, "5" los lotes 5, "G5" o "G-05" el lote exacto.
 * Flechas para moverse, Enter para escoger, Escape para cerrar.
 */
export function BuscadorLote({ label, lotes, valor, onElegir, detalle }: {
  label: string;
  lotes: Lote[];
  valor: string;
  onElegir: (id: string) => void;
  /** Texto extra de cada opción (precio, estado…). */
  detalle?: (l: Lote) => string;
}) {
  const id = useId();
  const elegido = lotes.find((l) => l.id === valor);
  const [abierto, setAbierto] = useState(false);
  const [texto, setTexto] = useState("");
  const [activo, setActivo] = useState(0);
  const lista = useRef<HTMLUListElement>(null);
  const opciones = abierto ? buscarLotes(lotes, texto) : [];

  useEffect(() => {
    lista.current?.querySelector(`[data-i="${activo}"]`)?.scrollIntoView({ block: "nearest" });
  }, [activo, abierto]);

  const cerrar = () => { setAbierto(false); setTexto(""); };
  const elegir = (l: Lote) => { onElegir(l.id); cerrar(); };

  return (
    <div className="relative">
      <label htmlFor={`${id}-campo`} className="mb-1 block text-xs font-semibold text-black/60">{label}</label>
      <input
        id={`${id}-campo`}
        role="combobox"
        aria-expanded={abierto}
        aria-controls={`${id}-lista`}
        aria-autocomplete="list"
        aria-activedescendant={abierto && opciones[activo] ? `${id}-op-${activo}` : undefined}
        autoComplete="off"
        className={inputCls}
        placeholder="Escribe la manzana y/o el número, p. ej. G5"
        value={abierto ? texto : elegido ? etiqueta(elegido) : ""}
        onFocus={() => { setAbierto(true); setTexto(""); setActivo(0); }}
        onClick={() => !abierto && (setAbierto(true), setTexto(""), setActivo(0))}
        onBlur={cerrar}
        onChange={(e) => { setTexto(e.target.value); setActivo(0); setAbierto(true); }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") { e.preventDefault(); if (!abierto) setAbierto(true); else setActivo((i) => Math.min(i + 1, opciones.length - 1)); }
          else if (e.key === "ArrowUp") { e.preventDefault(); setActivo((i) => Math.max(i - 1, 0)); }
          else if (e.key === "Enter" && abierto) { e.preventDefault(); if (opciones[activo]) elegir(opciones[activo]); }
          else if (e.key === "Escape") { cerrar(); }
        }}
      />
      {abierto && (
        <ul ref={lista} id={`${id}-lista`} role="listbox" aria-label="Lotes"
          className="absolute z-20 mt-1 max-h-72 w-full overflow-auto rounded-lg border border-black/12 bg-white py-1 text-sm shadow-lg">
          {opciones.length === 0 && <li className="px-3 py-2 text-black/45">Ningún lote coincide con “{texto}”.</li>}
          {opciones.map((l, i) => (
            <li key={l.id} id={`${id}-op-${i}`} data-i={i} role="option" aria-selected={i === activo}
              className={`cursor-pointer px-3 py-1.5 ${i === activo ? "bg-brand-500 text-white" : l.id === valor ? "bg-brand-50" : ""}`}
              onMouseDown={(e) => e.preventDefault()}
              onMouseEnter={() => setActivo(i)}
              onClick={() => elegir(l)}>
              {etiqueta(l)}{detalle && ` · ${detalle(l)}`}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
