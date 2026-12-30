"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useStore } from "@/lib/store";
import { PaginaVistaPrevia } from "@/components/VistaPrevia";
import { Button, Card, Empty, Field, inputCls } from "@/components/ui";

/** Capas del DXF de ejemplo y qué figuras del SVG del proyecto representan. */
const CAPAS: { id: string; nombre: string; selector: string; figuras: number }[] = [
  { id: "LOTES", nombre: "LOTES (polilíneas cerradas)", selector: "[data-fig]", figuras: 0 },
  { id: "VIAS", nombre: "VIAS", selector: ".via, .via-lbl", figuras: 7 },
  { id: "ZONAS_VERDES", nombre: "ZONAS_VERDES", selector: ".verde, .arbol, .verde-lbl", figuras: 25 },
  { id: "TEXTOS", nombre: "TEXTOS", selector: "text", figuras: 0 },
  { id: "MANZANAS", nombre: "MANZANAS (rótulos)", selector: ".mz-tag", figuras: 5 },
  { id: "COTAS", nombre: "COTAS", selector: ".cota-inexistente", figuras: 312 },
];

const SIN_CODIGO = 8;

/** Simula la importación: las figuras de lote quedan como `data-fig`; las últimas llegan sin código. */
function importarSvg(svg: string, codigos: string[]) {
  const sinCodigo = new Set(codigos.slice(-SIN_CODIGO));
  let n = 0;
  const salida = svg.replace(/\sid="([^"]+)"/g, (m, id: string) => {
    if (!codigos.includes(id)) return m;
    n++;
    return sinCodigo.has(id) ? ` data-fig="fig-${n}" data-sincodigo="1"` : ` data-fig="fig-${n}" data-codigo="${id}"`;
  });
  return { svg: salida, total: n };
}

export default function EditorPlanoPage() {
  const s = useStore();
  const ref = useRef<HTMLDivElement>(null);
  const [cargado, setCargado] = useState(false);
  const [capas, setCapas] = useState<Record<string, boolean>>(Object.fromEntries(CAPAS.map((c) => [c.id, c.id !== "COTAS"])));
  const [asignados, setAsignados] = useState<Record<string, string>>({});
  const [sel, setSel] = useState<string | null>(null);
  const [codigo, setCodigo] = useState("");
  const [error, setError] = useState("");
  const [publicado, setPublicado] = useState(false);

  const codigos = useMemo(() => s.lotes.map((l) => l.id), [s.lotes]);
  const importado = useMemo(() => importarSvg(s.planoSvg, codigos), [s.planoSvg, codigos]);
  const faltan = useMemo(() => codigos.slice(-SIN_CODIGO).filter((c) => !Object.values(asignados).includes(c)), [codigos, asignados]);

  useEffect(() => {
    const root = ref.current;
    if (!root || !cargado) return;
    for (const c of CAPAS) root.querySelectorAll<SVGElement>(c.selector).forEach((el) => (el.style.display = capas[c.id] ? "" : "none"));
    root.querySelectorAll<SVGElement>("[data-fig]").forEach((el) => {
      const fig = el.dataset.fig!;
      const sinCodigo = el.dataset.sincodigo === "1" && !asignados[fig];
      el.style.fill = fig === sel ? "#ee733a" : sinCodigo ? "#f3c96b" : asignados[fig] ? "#3f9a5c" : "#8b97a8";
      el.style.stroke = fig === sel ? "#1d1d1b" : "#fff";
      el.style.strokeWidth = fig === sel ? "3" : "1.5";
      el.style.strokeDasharray = sinCodigo ? "4 3" : "";
      el.style.cursor = "pointer";
    });
  }, [cargado, capas, asignados, sel, importado]);

  const asignar = (e: React.FormEvent) => {
    e.preventDefault();
    const c = codigo.trim().toUpperCase();
    if (!/^[A-Z]+-\d+$/.test(c)) return setError("Use el formato MANZANA-NÚMERO, por ejemplo Q-12");
    if (Object.values(asignados).includes(c) || (codigos.includes(c) && !faltan.includes(c))) return setError(`El código ${c} ya está asignado a otra figura`);
    setError("");
    setAsignados((a) => ({ ...a, [sel!]: c }));
    setSel(null);
    setCodigo("");
  };

  const figSel = sel && ref.current?.querySelector<SVGElement>(`[data-fig="${sel}"]`);
  const codigoActual = figSel ? asignados[sel!] ?? figSel.dataset.codigo : undefined;

  return (
    <PaginaVistaPrevia
      titulo="Editor del plano · importación DXF"
      entrega={3}
      subtitulo="Se sube el DXF del CAD, se eligen las capas y se convierten las polilíneas cerradas en figuras; a cada figura se le asigna su código de lote."
      acciones={<Button onClick={() => { setCargado(true); setAsignados({}); setSel(null); }}>Cargar DXF de ejemplo</Button>}
    >
      {!cargado ? (
        <Card><Empty>Use <b>Cargar DXF de ejemplo</b> para simular la importación del plano de {s.proyecto.nombre}.</Empty></Card>
      ) : (
        <div className="grid gap-6 xl:grid-cols-[260px_1fr_300px]">
          <Card title="Capas del DXF">
            <ul className="space-y-2 text-sm">
              {CAPAS.map((c) => (
                <li key={c.id}>
                  <label className="flex items-center gap-2">
                    <input type="checkbox" checked={capas[c.id]} onChange={(e) => setCapas((x) => ({ ...x, [c.id]: e.target.checked }))} />
                    <span className="font-mono text-xs">{c.nombre}</span>
                    <span className="ml-auto text-xs text-black/45">{c.id === "LOTES" ? importado.total : c.figuras}</span>
                  </label>
                </li>
              ))}
            </ul>
            <p className="mt-4 text-xs text-black/50">alejandria_v7.dxf · {importado.total} polilíneas cerradas convertidas a figuras.</p>
          </Card>

          <Card title="Plano importado">
            <div className="mb-3 flex flex-wrap gap-3 text-xs">
              <span className="flex items-center gap-1.5"><span className="size-3 rounded-sm bg-[#8b97a8]" />Con código</span>
              <span className="flex items-center gap-1.5"><span className="size-3 rounded-sm border border-dashed border-black/40 bg-[#f3c96b]" />Sin código ({faltan.length})</span>
              <span className="flex items-center gap-1.5"><span className="size-3 rounded-sm bg-[#3f9a5c]" />Asignado ahora</span>
            </div>
            <div
              ref={ref}
              className="plano select-none"
              onClick={(e) => {
                const el = (e.target as Element).closest?.("[data-fig]") as SVGElement | null;
                if (el) { setSel(el.dataset.fig!); setCodigo(""); setError(""); }
              }}
              dangerouslySetInnerHTML={{ __html: importado.svg }}
            />
          </Card>

          <Card title="Figura seleccionada">
            {!sel ? (
              <p className="text-sm text-black/50">Haga clic en una figura del plano. Las amarillas con borde punteado no tienen código de lote.</p>
            ) : (
              <div className="space-y-3 text-sm">
                <div className="rounded-lg bg-black/4 p-3"><div className="text-xs text-black/50">Figura</div><div className="font-mono font-semibold">{sel}</div></div>
                {codigoActual ? (
                  <p>Código de lote: <b>{codigoActual}</b></p>
                ) : (
                  <form onSubmit={asignar} className="space-y-3">
                    <Field label="Asignar código de lote" hint={faltan.length ? `Pendientes: ${faltan.join(", ")}` : undefined}>
                      <input className={inputCls} value={codigo} onChange={(e) => setCodigo(e.target.value)} placeholder="Q-12" autoFocus />
                    </Field>
                    {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p>}
                    <Button type="submit" className="w-full">Asignar código</Button>
                  </form>
                )}
              </div>
            )}
            <div className="mt-6 border-t border-black/8 pt-4">
              <Button variant="secondary" className="w-full" disabled={faltan.length > 0} onClick={() => setPublicado(true)}>
                Publicar plano {faltan.length > 0 && `(faltan ${faltan.length})`}
              </Button>
              {publicado && <p role="status" className="mt-2 text-xs text-emerald-800">Simulado: cuando esté listo, este plano reemplaza el del proyecto y crea los lotes nuevos.</p>}
            </div>
          </Card>
        </div>
      )}
    </PaginaVistaPrevia>
  );
}
