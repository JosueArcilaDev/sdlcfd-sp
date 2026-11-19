"use client";

import { useState } from "react";
import { Button, Card, Field, inputCls } from "@/components/ui";
import { num, parseMonto, pctATexto, textoAPct } from "@/lib/format";
import { ErrorForm, useEnvio, useStore } from "@/lib/store";
import type { ProyectoInput } from "@/modules/catalogo";

type Estado = {
  nombre: string; nombreDocs: string; ubicacion: string; municipio: string; licencia: string; tradicion: string; matriculaGlobal: string; cedulaCatastralGlobal: string;
  tasaMensual: string; plazoMeses: string; gastosAdministrativos: string; arrasPct: string; clausulaPenalPct: string; tasaMoraMensual: string; diasSeparacion: string;
};

const TEXTOS: [keyof Estado, string][] = [
  ["nombre", "Nombre"], ["nombreDocs", "Nombre en los documentos"], ["ubicacion", "Ubicación"], ["municipio", "Municipio"],
  ["licencia", "Licencia de urbanismo"], ["matriculaGlobal", "Matrícula inmobiliaria global"], ["cedulaCatastralGlobal", "Cédula catastral global"],
];
const CONDICIONES: [keyof Estado, string][] = [
  ["tasaMensual", "Tasa mensual %"], ["plazoMeses", "Plazo (meses)"], ["gastosAdministrativos", "Gastos administrativos ($)"],
  ["arrasPct", "Arras %"], ["clausulaPenalPct", "Cláusula penal %"], ["tasaMoraMensual", "Tasa de mora mensual %"], ["diasSeparacion", "Días de separación"],
];

/** `editar`: el proyecto activo. `crear`: proyecto nuevo con su plano SVG (cada figura con id "MANZANA-NÚMERO" es un lote). */
export function FormProyecto({ modo }: { modo: "editar" | "crear" }) {
  const s = useStore();
  const c = s.condiciones;
  const p = s.proyecto;
  const inicial = (): Estado => ({
    ...(modo === "editar"
      ? { nombre: p.nombre, nombreDocs: p.nombreDocs, ubicacion: p.ubicacion, municipio: p.municipio, licencia: p.licencia, tradicion: p.tradicion, matriculaGlobal: p.matriculaGlobal, cedulaCatastralGlobal: p.cedulaCatastralGlobal }
      : { nombre: "", nombreDocs: "", ubicacion: "", municipio: "", licencia: "", tradicion: "", matriculaGlobal: "", cedulaCatastralGlobal: "" }),
    // Al crear, el punto de partida son las condiciones del proyecto activo.
    tasaMensual: pctATexto(c.tasaMensual), plazoMeses: String(c.plazoMeses), gastosAdministrativos: num(c.gastosAdministrativos),
    arrasPct: pctATexto(c.arrasPct), clausulaPenalPct: pctATexto(c.clausulaPenalPct), tasaMoraMensual: pctATexto(c.tasaMoraMensual),
    diasSeparacion: String(c.diasSeparacion),
  });
  const [f, setF] = useState<Estado>(inicial);
  const [plano, setPlano] = useState<File | null>(null);
  const [mensaje, setMensaje] = useState("");
  const [errorLocal, setErrorLocal] = useState("");
  const { pendiente, error, enviar } = useEnvio();
  const set = (k: keyof Estado) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });

  const armar = (): ProyectoInput | null => {
    const pcts = { tasaMensual: textoAPct(f.tasaMensual), arrasPct: textoAPct(f.arrasPct), clausulaPenalPct: textoAPct(f.clausulaPenalPct), tasaMoraMensual: textoAPct(f.tasaMoraMensual) };
    const enteros = { plazoMeses: Number(f.plazoMeses), diasSeparacion: Number(f.diasSeparacion) };
    if ([...Object.values(pcts), ...Object.values(enteros)].some((x) => !Number.isFinite(x))) {
      setErrorLocal("Revisa los porcentajes, el plazo y los días: deben ser números.");
      return null;
    }
    setErrorLocal("");
    return {
      nombre: f.nombre, nombreDocs: f.nombreDocs, ubicacion: f.ubicacion, municipio: f.municipio, licencia: f.licencia, tradicion: f.tradicion,
      matriculaGlobal: f.matriculaGlobal, cedulaCatastralGlobal: f.cedulaCatastralGlobal,
      condiciones: { ...pcts, ...enteros, gastosAdministrativos: parseMonto(f.gastosAdministrativos) },
      urbanismo: s.urbanismo,
    };
  };

  return (
    <Card title={modo === "editar" ? `Editar ${p.nombre}` : "Crear proyecto nuevo"}>
      <form
        className="grid gap-3 sm:grid-cols-2"
        onSubmit={async (e) => {
          e.preventDefault();
          setMensaje("");
          const proyecto = armar();
          if (!proyecto) return;
          if (modo === "editar") {
            const r = await enviar(() => s.dispatch({ type: "editarProyecto", proyecto }));
            if (r.ok) setMensaje("Proyecto guardado");
            return;
          }
          if (!plano) return setErrorLocal("Adjunta el plano en formato SVG.");
          const svg = await plano.text();
          const r = await enviar(async () => {
            const creado = await s.dispatch({ type: "crearProyecto", proyecto, planoSvg: svg });
            // Cambia al proyecto nuevo para que se vea de inmediato.
            return creado.ok && creado.id ? s.dispatch({ type: "cambiarProyecto", proyectoId: creado.id }) : creado;
          });
          if (r.ok) {
            setMensaje("Proyecto creado");
            setF(inicial());
            setPlano(null);
          }
        }}
      >
        {TEXTOS.map(([k, label]) => (
          <Field key={k} label={label}><input className={inputCls} value={f[k]} onChange={set(k)} required /></Field>
        ))}
        <div className="sm:col-span-2">
          <Field label="Tradición del inmueble" hint="Texto de la cláusula SEGUNDA de la promesa (escrituras, notarías, matrícula). Si queda vacío, la promesa muestra un marcador de pendiente.">
            <textarea className={inputCls} rows={5} value={f.tradicion} onChange={(e) => setF({ ...f, tradicion: e.target.value })} />
          </Field>
        </div>
        {CONDICIONES.map(([k, label]) => (
          <Field key={k} label={label}><input className={inputCls} value={f[k]} onChange={set(k)} inputMode="decimal" required /></Field>
        ))}
        {modo === "crear" && (
          <div className="sm:col-span-2">
            <Field label="Plano del proyecto (SVG)" hint="Cada figura con id MANZANA-NÚMERO (ej. G-07) se crea como lote. El archivo se sanea al subirlo.">
              <input type="file" accept=".svg,image/svg+xml" className={inputCls} onChange={(e) => setPlano(e.target.files?.[0] ?? null)} required />
            </Field>
          </div>
        )}
        <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
          <Button type="submit" disabled={pendiente}>{modo === "editar" ? "Guardar proyecto" : "Crear proyecto"}</Button>
          <ErrorForm error={errorLocal || error} />
          {mensaje && <span role="status" className="text-sm text-emerald-700">{mensaje}</span>}
        </div>
      </form>
    </Card>
  );
}
