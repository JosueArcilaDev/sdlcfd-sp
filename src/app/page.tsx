"use client";

import Link from "next/link";
import { useCallback, useMemo, useState } from "react";
import { CONDICIONES, PROYECTO } from "@/config/empresa";
import { pmt, tasaEA, total, tablaAmortizacion } from "@/lib/finance";
import { cop, num, parseMonto, pct } from "@/lib/format";
import { useStore } from "@/lib/store";
import type { EstadoLote } from "@/lib/types";
import { planoSvg } from "@/mocks/plano";
import { Leyenda, Plano } from "@/components/Plano";

const SVG = planoSvg();

const FLUJO = [
  { t: "Separar", d: "El asesor elige el lote en el mapa y lo separa con vencimiento automático." },
  { t: "Firmar la promesa", d: "Valor, abonos de cuota inicial, tasa y plazo. La promesa sale llena con el texto de Gemma." },
  { t: "Amortizar", d: "La tabla se calcula con las fórmulas exactas de su plantilla de Excel." },
  { t: "Cobrar", d: "Cada pago se aplica como dice la promesa: mora, intereses y luego capital. Recibo al instante." },
  { t: "Escriturar", d: "El sistema avisa cuando el precio está pago y el lote está listo para escritura." },
];

const MODULOS = [
  { t: "Mapa del proyecto", d: "Las manzanas G, O, P, Q y R con cada lote coloreado por estado. Un clic muestra linderos, valor y ficha técnica.", href: "/mapa", i: "M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3zM9 3v15M15 6v15" },
  { t: "Promesas de compraventa", d: "Asistente paso a paso: comprador, lote(s), cuota inicial en varios abonos, financiación y confirmación.", href: "/ventas/nueva", i: "M9 12h6M9 16h6M7 4h7l5 5v11a1 1 0 01-1 1H7a1 1 0 01-1-1V5a1 1 0 011-1z" },
  { t: "Tabla de amortización", d: "Réplica de la plantilla: cuota fija, cuota pactada y abono extra que acorta el plazo.", href: "/simulador", i: "M4 4h16v16H4zM4 9h16M4 14h16M9 4v16" },
  { t: "Cartera y mora", d: "Quién debe, cuánto y desde cuándo, con intereses de mora calculados día a día.", href: "/ventas", i: "M4 19h16M7 16V9M12 16V5M17 16v-4" },
  { t: "Abonos y refinanciación", d: "Abono extra con comparativo de ahorro y refinanciación por otrosí con nueva tabla.", href: "/ventas/v1", i: "M4 12a8 8 0 0114-5.3M20 12a8 8 0 01-14 5.3M18 3v4h-4M6 21v-4h4" },
  { t: "Documentos automáticos", d: "Promesa, recibo de abono con valor en letras, ficha técnica del lote y tabla imprimible.", href: "/ventas/v6/promesa", i: "M6 2h9l5 5v15H6zM14 2v6h6" },
];

const PLANES = [
  { n: "Básico", tag: "El Excel, pero ordenado y sin errores.", p: 5_000_000, m: 150_000, e: "6 a 8 semanas", items: ["Todo el núcleo del sistema", "1 urbanización, hasta 3 usuarios", "Mapa desde el SVG del CAD", "Documentos impresos desde el navegador", "Reportes de cartera, mora y recaudo"] },
  { n: "Pro", tag: "El sistema cobra solo y el equipo se reparte el trabajo.", p: 10_000_000, m: 290_000, e: "3 a 4 meses", destacado: true, items: ["Todo lo del Básico, más:", "Recordatorios de cobro por WhatsApp, SMS y correo", "Conciliación del extracto bancario", "Tasa de mora actualizada cada mes", "Roles: gerencia, asesor, cartera, contabilidad", "PDF con consecutivo enviados al cliente", "Editor del plano e importación DXF", "Migración de ventas actuales desde Excel"] },
  { n: "Profesional", tag: "El comprador paga y firma en línea. Plataforma completa.", p: 18_000_000, m: 590_000, e: "6 a 9 meses, por fases", items: ["Todo lo del Pro, más:", "Portal y app del comprador", "Pago en línea por PSE y tarjeta", "Firma electrónica de promesas", "CRM de ventas y comisiones", "Integración contable y facturación electrónica", "Flujo de caja proyectado", "Alta disponibilidad y SLA"] },
];

function Ico({ d, className = "size-6" }: { d: string; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      <path d={d} />
    </svg>
  );
}

function Check({ light }: { light?: boolean }) {
  return (
    <span className={`mt-0.5 grid size-5 shrink-0 place-items-center rounded-full ${light ? "bg-white text-brand-600" : "bg-brand-500 text-white"}`}>
      <svg viewBox="0 0 16 16" className="size-3" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round"><path d="M4 8.5l2.5 2.5L12 5.5" /></svg>
    </span>
  );
}

export default function Landing() {
  const s = useStore();
  const [sel, setSel] = useState<string | null>("G-07");
  const lotesPorId = useMemo(() => new Map(s.lotes.map((l) => [l.id, l])), [s.lotes]);
  const estadoDe = useCallback((id: string) => { const l = lotesPorId.get(id); return l && s.estadoLote(l); }, [lotesPorId, s]);
  const conteo = useMemo(() => {
    const c: Record<EstadoLote, number> = { disponible: 0, separado: 0, vendido: 0, bloqueado: 0 };
    s.lotes.forEach((l) => c[s.estadoLote(l)]++);
    return c;
  }, [s]);
  const lote = sel ? lotesPorId.get(sel) : undefined;

  // calculadora en vivo
  const [valor, setValor] = useState("62.000.000");
  const [inicial, setInicial] = useState("15.000.000");
  const [plazo, setPlazo] = useState(CONDICIONES.plazoMeses);
  const [tasa, setTasa] = useState(CONDICIONES.tasaMensual);
  const monto = Math.max(0, parseMonto(valor) - parseMonto(inicial));
  const cuota = pmt(tasa, plazo, monto);
  const intereses = useMemo(() => {
    try { return total(tablaAmortizacion({ monto, tasaMensual: tasa, plazo, fechaDesembolso: "2026-01-01" }), "interes"); } catch { return 0; }
  }, [monto, tasa, plazo]);

  return (
    <div className="bg-white">
      {/* NAV */}
      <header className="sticky top-0 z-30 border-b border-black/5 bg-white/85 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5">
          <div className="flex items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/gemma-logo.png" alt="Gemma Constructora e Inmobiliaria" className="h-9" />
            <span className="hidden border-l border-black/10 pl-3 text-xs font-bold tracking-[0.2em] text-black/50 sm:block">SDLCFD SP</span>
          </div>
          <nav className="hidden items-center gap-7 text-sm text-black/65 md:flex">
            <a href="#como" className="hover:text-black">Cómo funciona</a>
            <a href="#modulos" className="hover:text-black">Módulos</a>
            <a href="#excel" className="hover:text-black">Su Excel</a>
            <a href="#planes" className="hover:text-black">Planes</a>
          </nav>
          <Link href="/inicio" className="rounded-full bg-ink px-4 py-2 text-sm font-semibold text-white hover:bg-black">Entrar a la demo →</Link>
        </div>
      </header>

      {/* HERO */}
      <section className="relative overflow-hidden bg-ink text-white">
        <svg className="pointer-events-none absolute -right-40 -top-10 w-[700px] opacity-[0.07]" viewBox="0 0 100 87"><path d="M50 0 L100 87 L0 87 Z M50 22 L81 76 L19 76 Z" fill="#ee733a" fillRule="evenodd" /></svg>
        <div className="mx-auto grid max-w-6xl items-center gap-12 px-5 py-20 lg:grid-cols-[1fr_1.1fr] lg:py-24">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-white/15 px-3 py-1 text-xs text-white/70">
              <span className="size-2 rounded-full bg-brand-500" /> Prototipo funcional · {PROYECTO.nombre}
            </div>
            <h1 className="mt-6 text-4xl font-extrabold leading-[1.05] tracking-tight sm:text-5xl lg:text-6xl">
              Toda la venta de lotes, <span className="text-brand-500">en un solo sistema.</span>
            </h1>
            <p className="mt-6 max-w-xl text-lg text-white/70">
              Separación, promesa de compraventa, tabla de amortización, abonos, refinanciación y cartera, con <b className="text-white">las mismas fórmulas y documentos</b> que Gemma ya usa.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/inicio" className="rounded-full bg-brand-500 px-6 py-3 font-semibold text-white shadow-lg shadow-brand-500/30 hover:bg-brand-600">Probar el sistema</Link>
              <a href="#planes" className="rounded-full border border-white/20 px-6 py-3 font-semibold text-white hover:bg-white/10">Ver planes</a>
            </div>
            <p className="mt-6 text-xs text-white/40">Demostración con datos simulados. Los cambios que haga se reinician al recargar.</p>
          </div>

          <div className="rounded-2xl bg-white p-4 text-ink shadow-2xl shadow-black/40">
            <div className="mb-3 flex items-center justify-between px-1">
              <div className="text-sm font-bold">Mapa en vivo · {s.lotes.length} lotes</div>
              <div className="flex gap-1.5"><span className="size-2.5 rounded-full bg-black/10" /><span className="size-2.5 rounded-full bg-black/10" /><span className="size-2.5 rounded-full bg-brand-500" /></div>
            </div>
            <Plano svg={SVG} estadoDe={estadoDe} seleccionado={sel} onSelect={setSel} />
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3 px-1">
              <Leyenda conteo={conteo} />
            </div>
            {lote && (
              <div className="mt-3 flex items-center justify-between rounded-xl bg-brand-50 px-4 py-3 text-sm">
                <div>
                  <div className="font-bold">Lote {lote.numero} · Manzana {lote.manzana}</div>
                  <div className="text-xs text-black/55">{lote.area} m² · {lote.frente} × {lote.fondo} m · {s.estadoLote(lote)}</div>
                </div>
                <div className="text-right">
                  <div className="num font-extrabold text-brand-700">{cop(lote.precio)}</div>
                  <Link href={`/lotes/${lote.id}/ficha`} className="text-xs font-semibold text-brand-700 hover:underline">Ver ficha técnica →</Link>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* CIFRAS */}
      <section className="border-b border-black/5 bg-[#f6f5f2]">
        <div className="mx-auto grid max-w-6xl grid-cols-2 gap-6 px-5 py-10 md:grid-cols-4">
          {[
            ["$1.136.707", "Cuota de la Mz R Lt 16, idéntica a su Excel"],
            ["15 / 15", "Pruebas automáticas contra sus documentos"],
            ["5", "Documentos que se generan solos"],
            ["0", "Hojas de cálculo sueltas"],
          ].map(([v, t]) => (
            <div key={t}>
              <div className="num text-3xl font-extrabold tracking-tight text-brand-600">{v}</div>
              <div className="mt-1 text-sm text-black/60">{t}</div>
            </div>
          ))}
        </div>
      </section>

      {/* CÓMO FUNCIONA */}
      <section id="como" className="mx-auto max-w-6xl px-5 py-20">
        <div className="text-xs font-bold uppercase tracking-[0.2em] text-brand-600">Cómo funciona</div>
        <h2 className="mt-2 max-w-2xl text-3xl font-extrabold tracking-tight sm:text-4xl">Del plano a la escritura, sin cambiar de herramienta.</h2>
        <ol className="mt-12 grid gap-6 md:grid-cols-5">
          {FLUJO.map((f, i) => (
            <li key={f.t} className="relative">
              <div className="flex items-center gap-3">
                <span className="grid size-10 place-items-center rounded-full bg-ink font-bold text-white">{i + 1}</span>
                {i < FLUJO.length - 1 && <span className="hidden h-px flex-1 bg-black/10 md:block" />}
              </div>
              <h3 className="mt-4 font-bold">{f.t}</h3>
              <p className="mt-1 text-sm text-black/60">{f.d}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* MÓDULOS */}
      <section id="modulos" className="bg-[#f6f5f2]">
        <div className="mx-auto max-w-6xl px-5 py-20">
          <div className="text-xs font-bold uppercase tracking-[0.2em] text-brand-600">Módulos</div>
          <h2 className="mt-2 max-w-2xl text-3xl font-extrabold tracking-tight sm:text-4xl">Todo lo que pidió la constructora. Cada uno se puede probar ya.</h2>
          <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {MODULOS.map((m) => (
              <Link key={m.t} href={m.href} className="group rounded-2xl border border-black/5 bg-white p-6 shadow-sm transition hover:-translate-y-1 hover:shadow-lg">
                <div className="grid size-12 place-items-center rounded-xl bg-brand-50 text-brand-600 transition group-hover:bg-brand-500 group-hover:text-white"><Ico d={m.i} /></div>
                <h3 className="mt-5 text-lg font-bold">{m.t}</h3>
                <p className="mt-2 text-sm text-black/60">{m.d}</p>
                <div className="mt-4 text-sm font-semibold text-brand-700">Abrir en la demo →</div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* EXCEL */}
      <section id="excel" className="mx-auto grid max-w-6xl items-center gap-12 px-5 py-20 lg:grid-cols-2">
        <div>
          <div className="text-xs font-bold uppercase tracking-[0.2em] text-brand-600">Sus fórmulas, no unas parecidas</div>
          <h2 className="mt-2 text-3xl font-extrabold tracking-tight sm:text-4xl">La plantilla de amortización de Gemma, ahora dentro del sistema.</h2>
          <p className="mt-4 text-black/65">Mismos redondeos, misma cuota, mismo día de vencimiento. El abono extra funciona igual que la columna de su Excel: la cuota se mantiene y el plazo se acorta.</p>
          <ul className="mt-6 space-y-3 text-sm">
            {["Cuota = REDONDEAR(−PAGO(tasa; meses; monto))", "Intereses = REDONDEAR.MENOS(saldo × tasa)", "Abono extra → mismo valor de cuota, menos meses", "Cuota inicial en varios abonos (Abono 1, 1,1, 1,2…)"].map((x) => (
              <li key={x} className="flex gap-3"><Check /><span>{x}</span></li>
            ))}
          </ul>
          <Link href="/simulador" className="mt-8 inline-block rounded-full bg-ink px-6 py-3 font-semibold text-white hover:bg-black">Abrir la tabla completa →</Link>
        </div>
        <div className="rounded-2xl border border-black/8 bg-white p-6 shadow-xl shadow-black/5">
          <div className="text-sm font-bold">Pruébelo aquí mismo</div>
          <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
            <label><span className="text-xs font-semibold text-black/55">Valor del lote</span><input className="mt-1 w-full rounded-lg border border-black/10 px-3 py-2" value={valor} onChange={(e) => setValor(e.target.value)} /></label>
            <label><span className="text-xs font-semibold text-black/55">Cuota inicial</span><input className="mt-1 w-full rounded-lg border border-black/10 px-3 py-2" value={inicial} onChange={(e) => setInicial(e.target.value)} /></label>
            <label><span className="text-xs font-semibold text-black/55">Tasa mensual</span>
              <select className="mt-1 w-full rounded-lg border border-black/10 px-3 py-2" value={tasa} onChange={(e) => setTasa(Number(e.target.value))}>
                {[0, 0.01, 0.012, 0.015, 0.017, 0.02].map((t) => <option key={t} value={t}>{t === 0 ? "Sin interés" : pct(t)}</option>)}
              </select>
            </label>
            <label><span className="text-xs font-semibold text-black/55">Plazo</span>
              <select className="mt-1 w-full rounded-lg border border-black/10 px-3 py-2" value={plazo} onChange={(e) => setPlazo(Number(e.target.value))}>
                {[12, 24, 36, 48, 60, 72].map((p) => <option key={p} value={p}>{p} meses</option>)}
              </select>
            </label>
          </div>
          <div className="mt-6 rounded-xl bg-ink p-5 text-white">
            <div className="text-xs uppercase tracking-widest text-white/50">Cuota mensual</div>
            <div className="num mt-1 text-4xl font-extrabold text-brand-500">{cop(cuota)}</div>
            <div className="num mt-3 grid grid-cols-3 gap-3 text-xs text-white/60">
              <div>Crédito<div className="text-sm font-semibold text-white">{cop(monto)}</div></div>
              <div>Intereses<div className="text-sm font-semibold text-white">{cop(intereses)}</div></div>
              <div>Tasa E.A.<div className="text-sm font-semibold text-white">{pct(tasaEA(tasa))}</div></div>
            </div>
          </div>
          <p className="mt-3 text-xs text-black/45">Con {num(62_000_000)} de valor, {num(15_000_000)} de inicial, 1,70 % y 72 meses da {cop(1_136_707)}: el mismo valor de la hoja “financiamiento”.</p>
        </div>
      </section>

      {/* DOCUMENTOS */}
      <section className="bg-ink text-white">
        <div className="mx-auto max-w-6xl px-5 py-20">
          <div className="text-xs font-bold uppercase tracking-[0.2em] text-brand-500">Documentos</div>
          <h2 className="mt-2 max-w-2xl text-3xl font-extrabold tracking-tight sm:text-4xl">Con el formato que ya usan. Listos para imprimir o guardar en PDF.</h2>
          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              ["Promesa de compraventa", "Sección I llena con comprador, lote, linderos y forma de pago, y la Sección II con sus cláusulas.", "/ventas/v6/promesa"],
              ["Recibo de abono", "“Se recibe de… la suma de…” con el valor en letras y cómo se aplicó el pago.", "/ventas/v1/recibo/p0-0"],
              ["Ficha técnica del lote", "Área y medidas, ubicación en la manzana y descripción con linderos.", "/lotes/G-07/ficha"],
              ["Tabla de amortización", "Como la plantilla: datos de entrada, resumen “Lotes Gemma” y todas las cuotas.", "/ventas/v1/tabla"],
            ].map(([t, d, h]) => (
              <Link key={t} href={h} className="rounded-2xl border border-white/10 bg-white/5 p-6 transition hover:border-brand-500 hover:bg-white/10">
                <div className="h-1 w-10 rounded bg-brand-500" />
                <h3 className="mt-4 font-bold">{t}</h3>
                <p className="mt-2 text-sm text-white/60">{d}</p>
                <div className="mt-4 text-sm font-semibold text-brand-500">Ver ejemplo →</div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* PLANES */}
      <section id="planes" className="mx-auto max-w-6xl px-5 py-20">
        <div className="text-center">
          <div className="text-xs font-bold uppercase tracking-[0.2em] text-brand-600">Planes</div>
          <h2 className="mx-auto mt-2 max-w-2xl text-3xl font-extrabold tracking-tight sm:text-4xl">Los tres cumplen. La diferencia es cuánto trabaja el sistema por ustedes.</h2>
        </div>
        <div className="mt-14 grid items-stretch gap-6 lg:grid-cols-3">
          {PLANES.map((p) => {
            const pro = p.destacado, prof = p.n === "Profesional";
            return (
              <div key={p.n} className={`relative flex flex-col rounded-3xl p-8 ${pro ? "bg-ink text-white shadow-2xl shadow-black/25 lg:-my-4 lg:py-12" : prof ? "bg-gradient-to-br from-brand-500 to-brand-700 text-white" : "border border-black/10 bg-white"}`}>
                {pro && <span className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full bg-brand-500 px-4 py-1 text-xs font-extrabold tracking-widest text-white">RECOMENDADO</span>}
                {prof && <span className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full bg-ink px-4 py-1 text-xs font-extrabold tracking-widest text-white">MÁXIMO VALOR</span>}
                <div className={`text-sm font-extrabold uppercase tracking-[0.2em] ${pro ? "text-brand-500" : ""}`}>{p.n}</div>
                <p className={`mt-2 min-h-12 ${pro || prof ? "text-white/80" : "text-black/60"}`}>{p.tag}</p>
                <div className="num mt-6 text-4xl font-extrabold tracking-tight">{cop(p.p)}</div>
                <div className={`text-sm ${pro || prof ? "text-white/60" : "text-black/50"}`}>pago único + {cop(p.m)}/mes</div>
                <ul className="mt-8 flex-1 space-y-3 text-sm">
                  {p.items.map((x, i) => (
                    <li key={x} className="flex gap-3">{i === 0 && p.n !== "Básico" ? <b>{x}</b> : <><Check light={prof} /><span>{x}</span></>}</li>
                  ))}
                </ul>
                <div className={`mt-8 text-xs ${pro || prof ? "text-white/60" : "text-black/45"}`}>Entrega estimada: {p.e}</div>
              </div>
            );
          })}
        </div>
        <p className="mt-10 text-center text-xs text-black/45">Valores en pesos colombianos, antes de IVA si aplica. Servicios de terceros (mensajes, firma electrónica, pasarela de pagos, facturación) se pagan según consumo.</p>
      </section>

      {/* CTA */}
      <section className="px-5 pb-20">
        <div className="mx-auto flex max-w-6xl flex-col items-center gap-6 rounded-3xl bg-brand-500 px-8 py-14 text-center text-white">
          <h2 className="max-w-2xl text-3xl font-extrabold tracking-tight sm:text-4xl">La mejor forma de evaluarlo es usarlo.</h2>
          <p className="max-w-xl text-white/85">Registre una promesa, aplique un pago con mora o haga un abono extra y vea cómo cambia la tabla.</p>
          <Link href="/inicio" className="rounded-full bg-ink px-7 py-3.5 font-semibold text-white hover:bg-black">Entrar a la demo →</Link>
        </div>
      </section>

      <footer className="border-t border-black/5">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-8 text-xs text-black/45">
          <div className="flex items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/gemma-logo.png" alt="" className="h-6 opacity-70" />
            <span>SDLCFD SP · Prototipo para {PROYECTO.nombre}</span>
          </div>
          <span>Datos de demostración simulados · Desarrollado por JosuDev</span>
        </div>
      </footer>
    </div>
  );
}
