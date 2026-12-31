"use client";

import Link from "next/link";
import { useState } from "react";
import { Button, Card, Field, inputCls } from "@/components/ui";
import { num, parseMonto } from "@/lib/format";
import { ErrorForm, useEnvio, useStore } from "@/lib/store";

type Inicial = {
  precio: number; area: number; frente: number; fondo: number; esquinero: boolean;
  linderos: { norte: string; sur: string; oriente: string; occidente: string }; matricula: string; nomenclatura: string; bloqueado: boolean;
  etapaId: string | null;
};

const dec = (t: string) => Number(t.trim().replace(",", "."));
const aTexto = (n: number) => String(n).replace(".", ",");

export function FormLote({ codigo, inicial }: { codigo: string; inicial: Inicial }) {
  const s = useStore();
  const [precio, setPrecio] = useState(num(inicial.precio));
  const [medidas, setMedidas] = useState({ area: aTexto(inicial.area), frente: aTexto(inicial.frente), fondo: aTexto(inicial.fondo) });
  const [esquinero, setEsquinero] = useState(inicial.esquinero);
  const [bloqueado, setBloqueado] = useState(inicial.bloqueado);
  const [linderos, setLinderos] = useState(inicial.linderos);
  const [matricula, setMatricula] = useState(inicial.matricula);
  const [nomenclatura, setNomenclatura] = useState(inicial.nomenclatura);
  const [etapaId, setEtapaId] = useState(inicial.etapaId ?? "");
  const [guardado, setGuardado] = useState(false);
  const [errorLocal, setErrorLocal] = useState("");
  const { pendiente, error, enviar } = useEnvio();

  return (
    <Card>
      <form
        className="grid gap-3 sm:grid-cols-2"
        onSubmit={async (e) => {
          e.preventDefault();
          setGuardado(false);
          const area = dec(medidas.area), frente = dec(medidas.frente), fondo = dec(medidas.fondo);
          if (![area, frente, fondo].every(Number.isFinite)) return setErrorLocal("Área, frente y fondo deben ser números.");
          setErrorLocal("");
          const r = await enviar(() =>
            s.dispatch({ type: "editarLote", loteId: codigo, cambios: { precio: parseMonto(precio), area, frente, fondo, esquinero, linderos, matricula, nomenclatura, bloqueado, etapaId: etapaId || null } }),
          );
          setGuardado(r.ok);
        }}
      >
        <Field label="Precio ($)"><input className={inputCls} value={precio} onChange={(e) => setPrecio(e.target.value)} inputMode="numeric" /></Field>
        <Field label="Matrícula inmobiliaria"><input className={inputCls} value={matricula} onChange={(e) => setMatricula(e.target.value)} /></Field>
        <Field label="Área (m²)"><input className={inputCls} value={medidas.area} onChange={(e) => setMedidas({ ...medidas, area: e.target.value })} inputMode="decimal" /></Field>
        <Field label="Nomenclatura"><input className={inputCls} value={nomenclatura} onChange={(e) => setNomenclatura(e.target.value)} /></Field>
        <Field label="Frente (m)"><input className={inputCls} value={medidas.frente} onChange={(e) => setMedidas({ ...medidas, frente: e.target.value })} inputMode="decimal" /></Field>
        <Field label="Fondo (m)"><input className={inputCls} value={medidas.fondo} onChange={(e) => setMedidas({ ...medidas, fondo: e.target.value })} inputMode="decimal" /></Field>
        {(["norte", "sur", "oriente", "occidente"] as const).map((k) => (
          <Field key={k} label={`Lindero ${k}`}><input className={inputCls} value={linderos[k]} onChange={(e) => setLinderos({ ...linderos, [k]: e.target.value })} /></Field>
        ))}
        <Field label="Etapa">
          <select className={inputCls} value={etapaId} onChange={(e) => setEtapaId(e.target.value)}>
            <option value="">Sin etapa</option>
            {s.etapas.map((x) => <option key={x.id} value={x.id}>{x.nombre}</option>)}
          </select>
        </Field>
        <div className="hidden sm:block" />
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={esquinero} onChange={(e) => setEsquinero(e.target.checked)} /> Lote esquinero</label>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={bloqueado} onChange={(e) => setBloqueado(e.target.checked)} /> Bloqueado (no se puede separar ni vender)</label>
        <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
          <Button type="submit" disabled={pendiente}>Guardar lote</Button>
          <Link href="/lotes" className="text-sm font-semibold text-brand-700 hover:underline">Volver a lotes</Link>
          <ErrorForm error={errorLocal || error} />
          {guardado && <span role="status" className="text-sm text-emerald-700">Lote guardado</span>}
        </div>
      </form>
    </Card>
  );
}
