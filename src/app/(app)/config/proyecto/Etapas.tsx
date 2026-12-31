"use client";

import { useState } from "react";
import { Button, Card, Field, inputCls } from "@/components/ui";
import { ErrorForm, useEnvio, useStore } from "@/lib/store";

/** Etapas del proyecto activo: crear, renombrar, ordenar, eliminar y asignar una manzana completa. */
export function Etapas() {
  const s = useStore();
  const { pendiente, error, enviar } = useEnvio();
  const [nueva, setNueva] = useState("");
  const [editando, setEditando] = useState<{ id: string; nombre: string } | null>(null);
  const manzanas = [...new Set(s.lotes.map((l) => l.manzana))].sort();
  const [manzana, setManzana] = useState(manzanas[0] ?? "");
  const [elegido, setDestino] = useState<string | null>(null);
  const destino = elegido ?? s.etapas[0]?.id ?? "";
  const [aviso, setAviso] = useState("");

  const correr = async (fn: () => ReturnType<typeof s.dispatch>, exito = "") => {
    setAviso("");
    const r = await enviar(fn);
    if (r.ok && exito) setAviso(exito.replace("{n}", r.id ?? "0"));
    return r;
  };

  return (
    <Card title="Etapas">
      <p className="mb-3 text-sm text-black/60">
        Agrupan los lotes del plano. En el menú se elige una etapa y el mapa, la lista de lotes y la nueva venta muestran solo esa etapa; la lista de ventas tiene su propio filtro por etapa.
      </p>
      <ul className="mb-4 divide-y divide-black/5">
        {s.etapas.map((e, i) => (
          <li key={e.id} className="flex flex-wrap items-center gap-2 py-2">
            {editando?.id === e.id ? (
              <form
                className="flex flex-1 gap-2"
                onSubmit={async (ev) => {
                  ev.preventDefault();
                  const r = await correr(() => s.dispatch({ type: "renombrarEtapa", etapaId: e.id, nombre: editando.nombre }));
                  if (r.ok) setEditando(null);
                }}
              >
                <input aria-label="Nuevo nombre" className={inputCls} value={editando.nombre} onChange={(ev) => setEditando({ id: e.id, nombre: ev.target.value })} />
                <Button type="submit" disabled={pendiente}>Guardar</Button>
                <Button type="button" variant="ghost" onClick={() => setEditando(null)}>Cancelar</Button>
              </form>
            ) : (
              <>
                <span className="flex-1 text-sm font-medium">{e.nombre}</span>
                <span className="text-xs text-black/50">{e.lotes} {e.lotes === 1 ? "lote" : "lotes"}</span>
                <Button variant="ghost" aria-label={`Subir ${e.nombre}`} disabled={pendiente || i === 0} onClick={() => correr(() => s.dispatch({ type: "moverEtapa", etapaId: e.id, direccion: "subir" }))}>↑</Button>
                <Button variant="ghost" aria-label={`Bajar ${e.nombre}`} disabled={pendiente || i === s.etapas.length - 1} onClick={() => correr(() => s.dispatch({ type: "moverEtapa", etapaId: e.id, direccion: "bajar" }))}>↓</Button>
                <Button variant="ghost" onClick={() => setEditando({ id: e.id, nombre: e.nombre })}>Renombrar</Button>
                <Button
                  variant="ghost"
                  disabled={pendiente}
                  onClick={() => {
                    if (confirm(`¿Eliminar la etapa ${e.nombre}?`)) void correr(() => s.dispatch({ type: "eliminarEtapa", etapaId: e.id }));
                  }}
                >
                  Eliminar
                </Button>
              </>
            )}
          </li>
        ))}
        {s.etapas.length === 0 && <li className="py-2 text-sm text-black/50">Este proyecto no tiene etapas.</li>}
      </ul>

      <form
        className="mb-5 flex flex-wrap items-end gap-2"
        onSubmit={async (ev) => {
          ev.preventDefault();
          const r = await correr(() => s.dispatch({ type: "crearEtapa", nombre: nueva }));
          if (r.ok) setNueva("");
        }}
      >
        <div className="min-w-56 flex-1">
          <Field label="Nueva etapa"><input className={inputCls} value={nueva} onChange={(e) => setNueva(e.target.value)} placeholder="Ej. Etapa 1" /></Field>
        </div>
        <Button type="submit" disabled={pendiente}>Agregar</Button>
      </form>

      {s.etapas.length > 0 && manzanas.length > 0 && (
        <form
          className="flex flex-wrap items-end gap-2"
          onSubmit={(ev) => {
            ev.preventDefault();
            void correr(() => s.dispatch({ type: "asignarManzana", manzana, etapaId: destino || null }), "{n} lotes asignados");
          }}
        >
          <Field label="Manzana">
            <select className={inputCls} value={manzana} onChange={(e) => setManzana(e.target.value)}>
              {manzanas.map((m) => <option key={m} value={m}>{m}</option>)}
            </select>
          </Field>
          <Field label="Pasar a la etapa">
            <select className={inputCls} value={destino} onChange={(e) => setDestino(e.target.value)}>
              {s.etapas.map((e) => <option key={e.id} value={e.id}>{e.nombre}</option>)}
              <option value="">Sin etapa</option>
            </select>
          </Field>
          <Button type="submit" disabled={pendiente}>Asignar</Button>
        </form>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <ErrorForm error={error} />
        {aviso && <span role="status" className="text-sm text-emerald-700">{aviso}</span>}
      </div>
    </Card>
  );
}
