"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useMemo, useState } from "react";
import { tasaEA, total, type Modelo } from "@/lib/finance";
import { MODELO_LABEL, cop, num, parseMonto, pct } from "@/lib/format";
import { ErrorForm, construirPlan, describeLotes, useClaveIdempotencia, useEnvio, useStore } from "@/lib/store";
import type { MedioPago } from "@/lib/types";
import { PlanTable } from "@/components/PlanTable";
import { MiniUbicacion } from "@/components/docs";
import { NuevoClienteModal } from "@/components/NuevoClienteModal";
import { BadgeLote, Button, Card, Field, PageHeader, inputCls } from "@/components/ui";
import { addMonths } from "@/lib/finance";

export default function Page() {
  return (
    <Suspense>
      <NuevaVenta />
    </Suspense>
  );
}

const PASOS = ["Comprador y lote", "Precio y forma de pago", "Confirmar promesa"];

interface FilaInicial {
  valor: string;
  fecha: string;
}

function NuevaVenta() {
  const s = useStore();
  const router = useRouter();
  const params = useSearchParams();

  const [paso, setPaso] = useState(0);
  const [clienteId, setClienteId] = useState(params.get("cliente") ?? "");
  const [loteIds, setLoteIds] = useState<string[]>(params.get("lote") ? [params.get("lote")!] : []);
  const [nuevoCliente, setNuevoCliente] = useState(false);

  const lotesSel = loteIds.map((id) => s.lote(id)).filter(Boolean);
  const [clave, renovarClave] = useClaveIdempotencia();
  const { pendiente, error, enviar } = useEnvio();
  const precioLista = lotesSel.reduce((a, l) => a + l.precio, 0);

  const [modelo, setModelo] = useState<Modelo>("credito");
  const [descuento, setDescuento] = useState("0");
  const [iniciales, setIniciales] = useState<FilaInicial[]>([{ valor: "", fecha: s.hoy }]);
  const [tasa, setTasa] = useState(String(+(s.condiciones.tasaMensual * 100).toFixed(4)).replace(".", ","));
  const [modoCalculo, setModoCalculo] = useState<"plazo" | "cuota">("plazo");
  const [plazo, setPlazo] = useState(s.condiciones.plazoMeses);
  const [cuotaFija, setCuotaFija] = useState("");
  const [desembolso, setDesembolso] = useState(s.hoy);
  const [gastos, setGastos] = useState(num(s.condiciones.gastosAdministrativos));
  const [medio, setMedio] = useState<MedioPago>("efectivo");

  const vendibles = s.lotesEtapa.filter((l) => ["disponible", "separado"].includes(s.estadoLote(l)));
  const desc = parseMonto(descuento);
  const neto = precioLista - desc;
  const inicialDefault = Math.round((neto * 0.25) / 500_000) * 500_000;
  const inis = modelo === "contado" ? [{ valor: neto, fecha: s.hoy }] : iniciales.map((f, i) => ({ valor: i === 0 && !f.valor ? inicialDefault : parseMonto(f.valor), fecha: f.fecha }));
  const tasaMensual = modelo === "credito" ? (Number(tasa.replace(",", ".")) || 0) / 100 : 0;

  const calc = useMemo(() => {
    try {
      return { ok: true as const, ...construirPlan({ precio: precioLista, descuento: desc, modelo, iniciales: inis, tasaMensual, plazo, cuotaFija: modoCalculo === "cuota" && modelo !== "contado" ? parseMonto(cuotaFija) || undefined : undefined, fechaDesembolso: desembolso }) };
    } catch (e) {
      return { ok: false as const, error: (e as Error).message };
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [precioLista, desc, modelo, JSON.stringify(inis), tasaMensual, plazo, modoCalculo, cuotaFija, desembolso]);

  const puedeSeguir = paso === 0 ? !!clienteId && loteIds.length > 0 : paso === 1 ? calc.ok && neto > 0 && (modelo === "contado" || calc.totalInicial < neto) : true;

  const confirmar = async () => {
    if (!calc.ok) return;
    const input = { clienteId, loteIds, precio: precioLista, descuento: desc, modelo, iniciales: inis, tasaMensual, plazo, cuotaFija: modoCalculo === "cuota" ? parseMonto(cuotaFija) || undefined : undefined, fechaDesembolso: desembolso, gastosAdmin: parseMonto(gastos), medio };
    const r = await enviar(() => s.dispatch({ type: "crearVenta", input, claveIdempotencia: clave }));
    if (r.ok && r.id) {
      renovarClave();
      router.push(`/ventas/${r.id}?nueva=1`);
    }
  };

  const setIni = (i: number, k: keyof FilaInicial, v: string) => setIniciales((xs) => xs.map((x, j) => (j === i ? { ...x, [k]: v } : x)));

  return (
    <>
      <PageHeader title="Nueva promesa de compraventa" subtitle="Registra la venta, la forma de pago y genera la tabla de amortización con las fórmulas de la plantilla." />

      <ol className="mb-6 flex flex-wrap gap-2">
        {PASOS.map((p, i) => (
          <li key={p} className={`flex items-center gap-2 rounded-full px-4 py-1.5 text-sm ${i === paso ? "bg-brand-500 font-semibold text-white" : i < paso ? "bg-brand-100 text-brand-700" : "bg-black/5 text-black/45"}`}>
            <span className="num">{i + 1}.</span> {p}
          </li>
        ))}
      </ol>

      {paso === 0 && (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card title="Prometiente comprador" actions={s.puede("cliente.crear") && <button className="text-xs font-semibold text-brand-700 hover:underline" onClick={() => setNuevoCliente(true)}>+ Nuevo cliente</button>}>
            <Field label="Selecciona el comprador">
              <select className={inputCls} value={clienteId} onChange={(e) => setClienteId(e.target.value)}>
                <option value="">— Elegir —</option>
                {s.clientes.map((c) => <option key={c.id} value={c.id}>{c.nombre} · CC {c.documento}</option>)}
              </select>
            </Field>
            {clienteId && (() => { const c = s.cliente(clienteId); return c && (
              <dl className="mt-4 grid grid-cols-2 gap-2 text-sm">
                <div><dt className="text-black/50">Estado civil</dt><dd>{c.estadoCivil}</dd></div>
                <div><dt className="text-black/50">Celular</dt><dd>{c.celular}</dd></div>
                <div className="col-span-2"><dt className="text-black/50">Dirección de correspondencia</dt><dd>{c.direccion}</dd></div>
                <div className="col-span-2"><dt className="text-black/50">Correo</dt><dd>{c.email}</dd></div>
              </dl>
            ); })()}
          </Card>
          <Card title="Lote(s)">
            <Field label="Agrega uno o varios lotes" hint="Una promesa puede incluir varios lotes (ej. Lotes 17 y 18 Manzana R).">
              <select className={inputCls} value="" onChange={(e) => e.target.value && setLoteIds((xs) => [...new Set([...xs, e.target.value])])}>
                <option value="">— Agregar lote —</option>
                {vendibles.filter((l) => !loteIds.includes(l.id)).map((l) => <option key={l.id} value={l.id}>Mz {l.manzana} · Lote {l.numero} · {l.area} m² · {cop(l.precio)}{s.sepPorLote.has(l.id) ? " (separado)" : ""}</option>)}
              </select>
            </Field>
            <div className="mt-4 space-y-2">
              {lotesSel.map((l) => (
                <div key={l.id} className="flex items-center justify-between rounded-lg bg-brand-50 p-3">
                  <div>
                    <div className="font-semibold">Lote {l.numero} Manzana {l.manzana}</div>
                    <div className="text-xs text-black/55">{l.area} m² · {l.frente} × {l.fondo} m · {l.esquinero ? "esquinero" : "medianero"}</div>
                  </div>
                  <div className="flex items-center gap-3 text-right">
                    <div><BadgeLote estado={s.estadoLote(l)} /><div className="num mt-1 font-bold text-brand-700">{cop(l.precio)}</div></div>
                    <button className="text-black/40 hover:text-red-600" onClick={() => setLoteIds((xs) => xs.filter((x) => x !== l.id))} aria-label="Quitar">✕</button>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}

      {paso === 1 && (
        <div className="grid gap-6 xl:grid-cols-[400px_1fr]">
          <div className="space-y-6">
            <Card title="Ingrese los datos">
              <div className="space-y-4">
                <div className="grid grid-cols-3 gap-1 rounded-lg bg-black/5 p-1 text-xs">
                  {(Object.keys(MODELO_LABEL) as Modelo[]).map((m) => (
                    <button key={m} onClick={() => setModelo(m)} className={`rounded-md px-2 py-1.5 ${modelo === m ? "bg-white font-bold shadow-sm" : "text-black/55"}`}>{MODELO_LABEL[m]}</button>
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Valor lote"><input className={`${inputCls} bg-black/3 font-semibold`} value={cop(precioLista)} readOnly /></Field>
                  <Field label="Descuento"><input className={inputCls} value={descuento} onChange={(e) => setDescuento(e.target.value)} /></Field>
                </div>

                {modelo !== "contado" && (
                  <div>
                    <div className="mb-1 flex items-center justify-between text-xs font-semibold text-black/60">
                      <span>Cuota inicial (abonos)</span>
                      <button className="text-brand-700 hover:underline" onClick={() => setIniciales((xs) => [...xs, { valor: "", fecha: addMonths(xs.at(-1)!.fecha, 1) }])}>+ Agregar abono</button>
                    </div>
                    <div className="space-y-2">
                      {iniciales.map((f, i) => (
                        <div key={i} className="grid grid-cols-[70px_1fr_130px_20px] items-center gap-2">
                          <span className="text-xs font-semibold">{i === 0 ? "Inicial 1" : `Inicial 1.${i}`}</span>
                          <input aria-label={`Valor ${i === 0 ? "Inicial 1" : `Inicial 1.${i}`}`} className={inputCls} placeholder={i === 0 ? num(inicialDefault) : "0"} value={f.valor} onChange={(e) => setIni(i, "valor", e.target.value)} />
                          <input type="date" className={inputCls} value={f.fecha} onChange={(e) => setIni(i, "fecha", e.target.value)} />
                          {i > 0 ? <button className="text-black/40 hover:text-red-600" onClick={() => setIniciales((xs) => xs.filter((_, j) => j !== i))}>✕</button> : <span />}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {modelo !== "contado" && (
                  <>
                    {modelo === "credito" && (
                      <Field label="Tasa (mensual) %" hint={`Conversión de tasas · Efectiva anual: ${pct(tasaEA(tasaMensual))}`}>
                        <input className={inputCls} value={tasa} onChange={(e) => setTasa(e.target.value)} />
                      </Field>
                    )}
                    <div className="grid grid-cols-2 gap-1 rounded-lg bg-black/5 p-1 text-xs">
                      <button onClick={() => setModoCalculo("plazo")} className={`rounded-md px-2 py-1.5 ${modoCalculo === "plazo" ? "bg-white font-bold shadow-sm" : "text-black/55"}`}>Calcular cuota por plazo</button>
                      <button onClick={() => setModoCalculo("cuota")} className={`rounded-md px-2 py-1.5 ${modoCalculo === "cuota" ? "bg-white font-bold shadow-sm" : "text-black/55"}`}>Cuota fija pactada</button>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      {modoCalculo === "plazo" ? (
                        <Field label="Tiempo (meses)" hint={plazo % 12 === 0 ? `${plazo / 12} años` : undefined}>
                          <input type="number" className={inputCls} value={plazo} onChange={(e) => setPlazo(Number(e.target.value))} />
                        </Field>
                      ) : (
                        <Field label="Valor cuota pactada"><input className={inputCls} placeholder="2.000.000" value={cuotaFija} onChange={(e) => setCuotaFija(e.target.value)} /></Field>
                      )}
                      <Field label="Fecha desembolso" hint="La cuota 1 vence un mes después">
                        <input type="date" className={inputCls} value={desembolso} onChange={(e) => setDesembolso(e.target.value)} />
                      </Field>
                    </div>
                  </>
                )}
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Gastos administrativos"><input className={inputCls} value={gastos} onChange={(e) => setGastos(e.target.value)} /></Field>
                  <Field label="Medio de pago">
                    <select className={inputCls} value={medio} onChange={(e) => setMedio(e.target.value as MedioPago)}>
                      <option value="efectivo">Efectivo</option>
                      <option value="transferencia">Transferencia</option>
                      <option value="consignacion">Consignación</option>
                    </select>
                  </Field>
                </div>
              </div>
            </Card>
          </div>

          <div className="min-w-0 space-y-6">
            <Card title="Lotes Gemma · resumen">
              {calc.ok ? (
                <dl className="num grid grid-cols-2 gap-x-8 gap-y-1.5 text-sm md:grid-cols-3">
                  <Row k="Valor lote" v={cop(neto)} />
                  {calc.iniciales.map((c, i) => <Row key={i} k={i === 0 ? "Abono 1" : `Abono 1,${i}`} v={cop(c.valor)} />)}
                  <Row k="Total abonado" v={cop(calc.totalInicial)} strong />
                  <Row k="Monto crédito" v={cop(calc.montoCredito)} strong />
                  {modelo === "credito" && <Row k="Tasa (mensual)" v={pct(tasaMensual)} />}
                  {modelo !== "contado" && <Row k="Tiempo meses" v={String(calc.plan.length)} />}
                  {modelo !== "contado" && <Row k="Cuota mensual" v={cop(calc.cuotaFija)} strong accent />}
                  {modelo === "credito" && <Row k="Total intereses" v={cop(total(calc.plan, "interes"))} />}
                </dl>
              ) : (
                <p className="text-sm text-red-700">{calc.error}</p>
              )}
              {lotesSel.length > 0 && (
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  {lotesSel.map((l) => <div key={l!.id} className="rounded-lg border border-black/10 p-1"><MiniUbicacion lote={l!} /></div>)}
                </div>
              )}
            </Card>
            {calc.ok && modelo !== "contado" && (
              <Card title={`Tabla de amortización cuota fija · crédito por ${cop(calc.montoCredito)}`}>
                <PlanTable plan={calc.plan} iniciales={calc.iniciales} montoInicial={calc.montoCredito} fechaDesembolso={desembolso} conEstado={false} maxHeight="26rem" />
              </Card>
            )}
          </div>
        </div>
      )}

      {paso === 2 && calc.ok && (
        <Card title="Revisa y confirma la promesa">
          <dl className="grid gap-x-10 gap-y-2 text-sm md:grid-cols-2">
            <Row k="Prometiente comprador" v={s.cliente(clienteId)?.nombre ?? ""} />
            <Row k="Inmueble" v={describeLotes(loteIds)} />
            <Row k="Forma de pago" v={MODELO_LABEL[modelo]} />
            <Row k="Precio" v={cop(neto)} />
            <Row k="Cuota inicial" v={`${cop(calc.totalInicial)} en ${calc.iniciales.length} abono(s)`} />
            {modelo !== "contado" && <Row k="Saldo" v={`${cop(calc.montoCredito)} en ${calc.plan.length} cuotas de ${cop(calc.cuotaFija)}`} />}
            {modelo === "credito" && <Row k="Tasa" v={`${pct(tasaMensual)} mensual (${pct(tasaEA(tasaMensual))} E.A.)`} />}
            <Row k="Gastos administrativos" v={cop(parseMonto(gastos))} />
            <Row k={`Arras de retracto (${pct(s.condiciones.arrasPct, 0)})`} v={cop(neto * s.condiciones.arrasPct)} />
          </dl>
          <p className="mt-4 rounded-lg bg-brand-50 p-3 text-sm text-brand-700">Al registrar se marca el lote como escriturado, se emiten los recibos de gastos administrativos e Inicial 1 y queda lista la promesa de compraventa para imprimir.</p>
        </Card>
      )}

      {error && <div className="mt-6"><ErrorForm error={error} /></div>}
      <div className="mt-6 flex justify-between">
        <Button variant="secondary" disabled={paso === 0} onClick={() => setPaso((p) => p - 1)}>← Atrás</Button>
        {paso < 2 ? <Button disabled={!puedeSeguir} onClick={() => setPaso((p) => p + 1)}>Continuar →</Button> : <Button disabled={pendiente} onClick={confirmar}>{pendiente ? "Registrando…" : "Registrar promesa"}</Button>}
      </div>

      <NuevoClienteModal open={nuevoCliente} onClose={() => setNuevoCliente(false)} onCreated={(id) => setClienteId(id)} />
    </>
  );
}

function Row({ k, v, strong, accent }: { k: string; v: string; strong?: boolean; accent?: boolean }) {
  return (
    <div className="flex justify-between gap-4 border-b border-black/6 py-1">
      <dt className="text-black/55">{k}</dt>
      <dd className={`text-right ${strong ? "font-bold" : ""} ${accent ? "text-brand-700" : ""}`}>{v}</dd>
    </div>
  );
}
