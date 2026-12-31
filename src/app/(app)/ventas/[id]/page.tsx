"use client";

import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useMemo, useState } from "react";
import { abonoExtra, aplicarPago, tasaEA, total, type Cuota } from "@/lib/finance";
import { MODELO_LABEL, cop, fecha, num, parseMonto, pct } from "@/lib/format";
import { ErrorForm, cuotasDe, describeLotes, useClaveIdempotencia, useEnvio, useStore } from "@/lib/store";
import type { Pago, Venta } from "@/lib/types";
import { faltaVoucher, textoMedios } from "@/lib/medios-pago";
import { BotonSubir, Pendientes, subirVoucherDe, urlDocumento, useMedioPago } from "./medios";
import { PlanTable } from "@/components/PlanTable";
import { tituloRecibo } from "@/components/docs";
import { BadgeCartera, Button, Card, Field, Modal, PageHeader, Stat, inputCls } from "@/components/ui";

export default function Page() {
  return (
    <Suspense>
      <DetalleVenta />
    </Suspense>
  );
}

type Tab = "plan" | "recibos" | "historial";

function DetalleVenta() {
  const { id } = useParams<{ id: string }>();
  const nueva = useSearchParams().get("nueva");
  const s = useStore();
  const venta = s.ventas.find((v) => v.id === id);
  const [tab, setTab] = useState<Tab>("plan");
  const [modal, setModal] = useState<"pago" | "abono" | null>(null);
  const [reversar, setReversar] = useState<Pago | null>(null);
  const [planViejo, setPlanViejo] = useState<Cuota[] | null>(null);

  const c = venta && s.cliente(venta.clienteId);
  if (!venta || !c) return <p>Promesa no encontrada en el proyecto activo. <Link href="/ventas" className="text-brand-700 underline">Volver</Link></p>;

  const r = s.resumenVenta(venta);
  const validos = venta.pagos.filter((p) => p.estado === "vigente" && p.tipo !== "reverso");
  const recibido = validos.reduce((a, p) => a + p.monto, 0);
  const activo = r.saldoCapital > 0;
  const cobra = s.puede("pago.registrar");

  return (
    <>
      {nueva && (
        <div className="mb-4 rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
          ✓ Promesa registrada. {describeLotes(venta.loteIds)} quedó como <b>escriturado</b>. <Link className="font-semibold underline" href={`/ventas/${venta.id}/promesa`}>Imprimir promesa de compraventa</Link>
        </div>
      )}
      <PageHeader
        title={`${venta.codigo} · ${c.nombre}`}
        subtitle={<>{describeLotes(venta.loteIds)} · {MODELO_LABEL[venta.modelo]}{venta.tasaMensual > 0 && ` al ${pct(venta.tasaMensual)} mensual`} · venta del {fecha(venta.fecha)}</>}
        actions={
          activo && (
            <>
              {cobra && <Button onClick={() => setModal("pago")}>Registrar pago</Button>}
              {cobra && venta.plan.length > 0 && <Button variant="secondary" onClick={() => setModal("abono")}>Abono extra a capital</Button>}
              {s.puede("refinanciar") && venta.plan.length > 0 && <Link href={`/ventas/${venta.id}/refinanciar`} className="inline-flex items-center rounded-lg border border-black/12 bg-white px-4 py-2 text-sm font-semibold hover:bg-black/3">Refinanciar</Link>}
            </>
          )
        }
      />

      <PromesaFirmada venta={venta} />
      <Pendientes venta={venta} onVerRecibos={() => setTab("recibos")} />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Precio" value={cop(venta.precio - venta.descuento)} hint={`+ gastos administrativos ${cop(venta.gastosAdmin)}`} />
        <Stat label="Total recibido" value={cop(recibido)} tone="good" hint={`${validos.length} recibos`} />
        <Stat label="Saldo del precio" value={cop(r.saldoCapital)} hint={`${r.cuotasRestantes} cuotas por pagar`} />
        <Stat
          label="Para ponerse al día"
          value={cop(r.totalParaPonerseAlDia)}
          tone={r.totalParaPonerseAlDia ? "danger" : "default"}
          hint={r.cuotasVencidas ? `${cop(r.valorVencido)} vencido + ${cop(r.moraCausada)} mora · ${r.diasMora} días` : "Sin cuotas vencidas"}
        />
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[1fr_320px]">
        <div className="min-w-0">
          <div className="flex gap-1 border-b border-black/10">
            {(["plan", "recibos", "historial"] as Tab[]).map((t) => (
              <button key={t} onClick={() => setTab(t)} className={`-mb-px border-b-2 px-4 py-2 text-sm ${tab === t ? "border-brand-500 font-semibold text-brand-700" : "border-transparent text-black/50"}`}>
                {{ plan: "Plan de pagos", recibos: `Recibos (${venta.pagos.length})`, historial: `Historial (${venta.eventos.length})` }[t]}
              </button>
            ))}
          </div>
          <div className="mt-4">
            {tab === "plan" && <PlanTable pagos={venta.pagos} ventaId={venta.id} plan={venta.plan} iniciales={venta.iniciales} montoInicial={venta.plan.length ? venta.montoCredito : undefined} fechaDesembolso={venta.fechaDesembolso} maxHeight="36rem" />}

            {tab === "recibos" && (
              <Card>
                <table className="num w-full text-sm">
                  <thead className="text-left text-xs text-black/50"><tr className="border-b border-black/8"><th className="py-2">Recibo</th><th>Fecha</th><th>Concepto</th><th>Medio</th><th className="text-right">Valor</th><th /></tr></thead>
                  <tbody>
                    {[...venta.pagos].reverse().map((p) => {
                      const anulado = p.estado === "reversado";
                      const reverso = p.tipo === "reverso";
                      return (
                        <tr key={p.id} className={`border-b border-black/5 ${anulado ? "text-black/40" : ""}`}>
                          <td className="py-2.5 font-semibold">{p.recibo}</td>
                          <td>{fecha(p.fecha)}</td>
                          <td>
                            <div className={`font-medium ${anulado ? "line-through" : ""}`}>{tituloRecibo(p)}</div>
                            <div className="text-xs text-black/45">{p.aplicadoA}{p.mora ? ` · mora ${cop(p.mora)}` : ""}</div>
                            {anulado && <span className="mt-0.5 inline-flex rounded-full bg-red-100 px-2 py-0.5 text-[11px] font-bold text-red-700">ANULADO</span>}
                          </td>
                          <td>
                            <div>{textoMedios(p)}</div>
                            {p.voucherId && <a className="text-xs font-semibold text-brand-700 hover:underline" href={urlDocumento(p.voucherId)} target="_blank" rel="noreferrer">Voucher</a>}
                            {faltaVoucher(p) && <span className="inline-flex rounded-full bg-red-100 px-2 py-0.5 text-[11px] font-bold text-red-700">Falta voucher</span>}
                            {!reverso && !anulado && cobra && p.medio !== "efectivo" && (
                              <div><BotonSubir destino={{ ventaId: venta.id, tipo: "soporte_pago", pagoId: p.id }} texto={p.voucherId ? "Cambiar voucher" : "Subir voucher"} etiqueta={`Subir voucher del recibo ${p.recibo}`} /></div>
                            )}
                          </td>
                          <td className={`text-right font-semibold ${anulado ? "line-through" : ""}`}>{reverso ? `−${cop(p.monto)}` : cop(p.monto)}</td>
                          <td className="space-x-3 text-right">
                            {!anulado && !reverso && s.puede("pago.reversar") && (
                              <button className="text-xs font-semibold text-red-700 hover:underline" onClick={() => setReversar(p)}>Reversar</button>
                            )}
                            {!reverso && <Link className="text-xs font-semibold text-brand-700 hover:underline" href={`/ventas/${venta.id}/recibo/${p.id}`}>Ver recibo</Link>}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </Card>
            )}

            {tab === "historial" && (
              <Card>
                <ol className="relative space-y-5 border-l border-black/10 pl-5">
                  {[...venta.eventos].reverse().map((e, i) => (
                    <li key={i}>
                      <span className={`absolute -left-1.5 mt-1 size-3 rounded-full ${e.tipo === "refinanciacion" ? "bg-amber-500" : e.tipo === "abono_extra" ? "bg-brand-500" : "bg-ink"}`} />
                      <div className="text-sm font-semibold">{e.descripcion}</div>
                      <div className="text-xs text-black/50">{fecha(e.fecha)}</div>
                      {e.planAnterior && <button className="mt-1 text-xs font-semibold text-brand-700 hover:underline" onClick={() => setPlanViejo(e.planAnterior!)}>Ver tabla anterior ({e.planAnterior.length} cuotas)</button>}
                    </li>
                  ))}
                </ol>
              </Card>
            )}
          </div>
        </div>

        <div className="space-y-6">
          <Card title="Lotes Gemma">
            <dl className="num space-y-1.5 text-sm">
              <Fila k="Valor lote" v={cop(venta.precio - venta.descuento)} />
              {venta.iniciales.map((x, i) => <Fila key={i} k={i === 0 ? "Abono 1" : `Abono 1,${i}`} v={cop(x.valor)} sub={x.pagado >= x.valor ? "pagado" : fecha(x.fecha)} />)}
              <Fila k="Total abonado" v={cop(total(venta.iniciales, "valor"))} strong />
              {venta.plan.length > 0 && (
                <>
                  <Fila k="Monto crédito" v={cop(venta.montoCredito)} strong />
                  {venta.tasaMensual > 0 && <Fila k="Tasa (mensual)" v={`${pct(venta.tasaMensual)} · ${pct(tasaEA(venta.tasaMensual))} E.A.`} />}
                  <Fila k="Tiempo" v={`${venta.plan.length} meses`} />
                  <Fila k="Cuota mensual" v={cop(venta.cuotaFija)} strong accent />
                  <Fila k="Desembolso" v={fecha(venta.fechaDesembolso)} />
                </>
              )}
            </dl>
          </Card>
          <Card title="Documentos">
            <div className="grid gap-2 text-sm">
              <Link href={`/ventas/${venta.id}/promesa`} className="rounded-lg border border-black/10 px-3 py-2 font-semibold hover:bg-brand-50">📄 Promesa de compraventa</Link>
              {venta.promesaFirmadaId && <a href={urlDocumento(venta.promesaFirmadaId)} target="_blank" rel="noreferrer" className="rounded-lg border border-black/10 px-3 py-2 font-semibold hover:bg-brand-50">✍️ Promesa firmada (escaneada)</a>}
              {venta.plan.length > 0 && <Link href={`/ventas/${venta.id}/tabla`} className="rounded-lg border border-black/10 px-3 py-2 font-semibold hover:bg-brand-50">📊 Tabla de amortización</Link>}
              {venta.loteIds.map((l) => <Link key={l} href={`/lotes/${l}/ficha`} className="rounded-lg border border-black/10 px-3 py-2 font-semibold hover:bg-brand-50">📐 Ficha técnica {l}</Link>)}
            </div>
          </Card>
          <Card title="Comprador">
            <div className="text-sm">
              <div className="font-semibold">{c.nombre}</div>
              <div className="text-black/55">CC {c.documento} · {c.estadoCivil}</div>
              <div className="text-black/55">{c.celular} · {c.email}</div>
              <div className="mt-2">{activo ? <BadgeCartera diasMora={r.diasMora} /> : <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">Pagado · listo para escriturar</span>}</div>
            </div>
          </Card>
        </div>
      </div>

      <PagoModal open={modal === "pago"} venta={venta} onClose={() => setModal(null)} onDone={() => setTab("recibos")} />
      <AbonoModal open={modal === "abono"} venta={venta} onClose={() => setModal(null)} />
      {reversar && <ReversoModal pago={reversar} onClose={() => setReversar(null)} />}
      <Modal open={!!planViejo} onClose={() => setPlanViejo(null)} title="Tabla anterior" wide>
        {planViejo && <PlanTable plan={planViejo} />}
      </Modal>
    </>
  );
}

function Fila({ k, v, sub, strong, accent }: { k: string; v: string; sub?: string; strong?: boolean; accent?: boolean }) {
  return (
    <div className="flex justify-between gap-3 border-b border-black/5 pb-1">
      <dt className="text-black/55">{k}{sub && <span className="ml-1 text-[11px] text-black/35">({sub})</span>}</dt>
      <dd className={`text-right ${strong ? "font-bold" : ""} ${accent ? "text-brand-700" : ""}`}>{v}</dd>
    </div>
  );
}

function PagoModal({ open, venta, onClose, onDone }: { open: boolean; venta: Venta; onClose: () => void; onDone: () => void }) {
  const s = useStore();
  const router = useRouter();
  const r = s.resumenVenta(venta);
  const sugerido = r.totalParaPonerseAlDia || (r.proximaCuota ? r.proximaCuota.valor - r.proximaCuota.pagado : 0);
  const [monto, setMonto] = useState("");
  const valor = parseMonto(monto) || sugerido;
  const m = useMedioPago(valor);
  const sim = useMemo(() => aplicarPago(cuotasDe(venta), valor, s.hoy, s.condiciones.tasaMoraMensual), [venta, valor, s.hoy, s.condiciones.tasaMoraMensual]);
  const [clave, renovarClave] = useClaveIdempotencia();
  const { pendiente, error, enviar } = useEnvio();
  const registrar = async () => {
    const res = await enviar(() => s.dispatch({ type: "pagar", ventaId: venta.id, monto: valor, fecha: s.hoy, medios: m.partes, claveIdempotencia: clave }));
    if (!res.ok) return;
    await subirVoucherDe(m.voucher, venta.id, res.id);
    renovarClave();
    setMonto("");
    m.reiniciar();
    router.refresh();
    onClose();
    onDone();
  };

  return (
    <Modal open={open} onClose={onClose} title="Registrar pago">
      <div className="space-y-4 text-sm">
        <div className="rounded-lg bg-black/4 p-3">
          {r.cuotasVencidas > 0 ? (
            <>Tiene <b>{r.cuotasVencidas} cuota(s) vencidas</b> por <b className="num">{cop(r.valorVencido)}</b> y <b className="num">{cop(r.moraCausada)}</b> de intereses de mora ({pct(s.condiciones.tasaMoraMensual)} mensual, {r.diasMora} días).</>
          ) : (
            <>Próxima cuota: <b className="num">{cop(sugerido)}</b> el {r.proximaCuota && fecha(r.proximaCuota.fecha)}.</>
          )}
        </div>
        <Field label="Valor recibido"><input className={inputCls} placeholder={num(sugerido)} value={monto} onChange={(e) => setMonto(e.target.value)} /></Field>
        {m.campos}
        <div className="rounded-lg border border-black/10 p-3">
          <div className="mb-1 text-xs font-semibold text-black/55">Aplicación según la promesa (cláusula TERCERA): primero intereses, luego capital</div>
          <dl className="num space-y-1">
            {sim.mora > 0 && <div className="flex justify-between"><dt>Intereses de mora</dt><dd>{cop(sim.mora)}</dd></div>}
            <div className="flex justify-between"><dt>Intereses corrientes</dt><dd>{cop(sim.intereses)}</dd></div>
            <div className="flex justify-between"><dt>Abono al precio (capital)</dt><dd>{cop(sim.capital)}</dd></div>
            <div className="flex justify-between text-xs text-black/50"><dt>Cuotas</dt><dd className="text-right">{sim.detalle.join(", ") || "—"}</dd></div>
            {sim.sobrante > 0 && <div className="flex justify-between text-amber-700"><dt>Excede la deuda</dt><dd>{cop(sim.sobrante)}</dd></div>}
          </dl>
        </div>
        <ErrorForm error={error} />
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>Cancelar</Button>
          <Button disabled={pendiente || valor <= 0 || sim.sobrante > 0 || !m.listo} onClick={registrar}>
            Registrar {cop(valor)}
          </Button>
        </div>
      </div>
    </Modal>
  );
}

function AbonoModal({ open, venta, onClose }: { open: boolean; venta: Venta; onClose: () => void }) {
  const s = useStore();
  const router = useRouter();
  const [monto, setMonto] = useState("5.000.000");
  const valor = parseMonto(monto);
  const m = useMedioPago(valor);
  const r = s.resumenVenta(venta);
  const saldoCredito = venta.plan.reduce((a, c) => a + c.capital, 0) - venta.plan.reduce((a, c) => a + Math.min(c.capital, Math.max(0, c.pagado - c.abonoExtra - c.interes)), 0);

  const sim = useMemo(() => {
    const pend = (p: Cuota[]) => p.filter((c) => c.pagado < c.valor);
    const antes = pend(venta.plan);
    const nuevo = abonoExtra(venta.plan, valor, venta.tasaMensual, venta.cuotaFija);
    const despues = pend(nuevo);
    return { antes: { n: antes.length, fin: antes.at(-1)?.fecha, int: total(antes, "interes") }, despues: { n: despues.length, fin: despues.at(-1)?.fecha, int: total(despues, "interes") } };
  }, [venta, valor]);
  const [clave, renovarClave] = useClaveIdempotencia();
  const { pendiente, error, enviar } = useEnvio();
  const aplicar = async () => {
    const res = await enviar(() => s.dispatch({ type: "abonoExtra", ventaId: venta.id, monto: valor, fecha: s.hoy, medios: m.partes, claveIdempotencia: clave }));
    if (!res.ok) return;
    await subirVoucherDe(m.voucher, venta.id, res.id);
    renovarClave();
    m.reiniciar();
    router.refresh();
    onClose();
  };

  return (
    <Modal open={open} onClose={onClose} title="Abono extra a capital" wide>
      <div className="space-y-5 text-sm">
        <p className="rounded-lg bg-brand-50 p-3 text-brand-700">Como en la columna <b>“Abono extra”</b> de la plantilla de amortización: el abono se suma a la próxima cuota, <b>la cuota mensual se mantiene en {cop(venta.cuotaFija)}</b> y el plazo se acorta.</p>
        {r.cuotasVencidas > 0 && <p className="rounded-lg bg-red-50 p-3 text-red-800">La promesa tiene {r.cuotasVencidas} cuota(s) vencidas. Lo normal es ponerse al día primero.</p>}
        <div className="grid gap-4 md:grid-cols-[1fr_2fr]">
          <div className="space-y-3">
            <Field label="Valor del abono extra" hint={`Saldo del crédito: ${cop(saldoCredito)}`}><input className={inputCls} value={monto} onChange={(e) => setMonto(e.target.value)} /></Field>
            {m.campos}
          </div>
          <table className="num w-full text-sm">
            <thead className="text-xs text-black/50"><tr className="border-b border-black/10"><th /><th className="py-2 text-right">Antes</th><th className="py-2 text-right">Después</th></tr></thead>
            <tbody>
              <tr className="border-b border-black/5"><td className="py-2 text-black/55">Cuota mensual</td><td className="text-right">{cop(venta.cuotaFija)}</td><td className="text-right font-bold">{cop(venta.cuotaFija)}</td></tr>
              <tr className="border-b border-black/5"><td className="py-2 text-black/55">Cuotas por pagar</td><td className="text-right">{sim.antes.n}</td><td className="text-right font-bold text-brand-700">{sim.despues.n}</td></tr>
              <tr className="border-b border-black/5"><td className="py-2 text-black/55">Termina</td><td className="text-right">{sim.antes.fin && fecha(sim.antes.fin)}</td><td className="text-right font-bold">{sim.despues.fin && fecha(sim.despues.fin)}</td></tr>
              <tr className="border-b border-black/5"><td className="py-2 text-black/55">Intereses futuros</td><td className="text-right">{cop(sim.antes.int)}</td><td className="text-right font-bold">{cop(sim.despues.int)}</td></tr>
              <tr><td className="py-2 font-semibold text-emerald-700">Ahorro en intereses</td><td /><td className="text-right font-bold text-emerald-700">{cop(sim.antes.int - sim.despues.int)}</td></tr>
            </tbody>
          </table>
        </div>
        <ErrorForm error={error} />
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>Cancelar</Button>
          <Button disabled={pendiente || valor <= 0 || valor >= saldoCredito || !m.listo} onClick={aplicar}>Aplicar abono extra</Button>
        </div>
      </div>
    </Modal>
  );
}

function ReversoModal({ pago, onClose }: { pago: Pago; onClose: () => void }) {
  const s = useStore();
  const [motivo, setMotivo] = useState("");
  const { pendiente, error, enviar } = useEnvio();
  const confirmar = async () => {
    const r = await enviar(() => s.dispatch({ type: "reversar", pagoId: pago.id, motivo: motivo.trim() }));
    if (r.ok) onClose();
  };
  return (
    <Modal open onClose={onClose} title={`Reversar recibo ${pago.recibo}`}>
      <div className="space-y-4 text-sm">
        <p className="rounded-lg bg-red-50 p-3 text-red-800">
          Se anula el recibo <b>{pago.recibo}</b> por <b className="num">{cop(pago.monto)}</b> ({tituloRecibo(pago)}) y se deshace su aplicación a las cuotas. Queda registrado en la bitácora.
        </p>
        <Field label="Motivo"><input className={inputCls} value={motivo} onChange={(e) => setMotivo(e.target.value)} /></Field>
        <ErrorForm error={error} />
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>Cancelar</Button>
          <Button variant="danger" disabled={pendiente || !motivo.trim()} onClick={confirmar}>Confirmar reverso</Button>
        </div>
      </div>
    </Modal>
  );
}

/** Estado de firma de la promesa; gerencia y cartera lo marcan con su fecha. */
function PromesaFirmada({ venta }: { venta: Venta }) {
  const s = useStore();
  const { pendiente, error, enviar } = useEnvio();
  const [marcada, setMarcada] = useState(venta.promesaFirmadaEl !== null);
  const [fechaFirma, setFechaFirma] = useState(venta.promesaFirmadaEl ?? s.hoy);
  const estado = venta.promesaFirmadaEl ? (
    <span className="font-semibold text-emerald-700">Firmada el {fecha(venta.promesaFirmadaEl)}</span>
  ) : (
    <span className="font-semibold text-red-700">Sin firmar</span>
  );
  if (!s.puede("promesa.firmada")) return <p className="mb-4 text-sm">Promesa: {estado}</p>;
  const cambio = marcada !== (venta.promesaFirmadaEl !== null) || (marcada && fechaFirma !== venta.promesaFirmadaEl);
  return (
    <form
      className="mb-4 flex flex-wrap items-center gap-3 rounded-lg border border-black/8 bg-white px-4 py-3 text-sm"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!marcada && !confirm("¿Marcar la promesa como sin firmar?")) return;
        await enviar(() => s.dispatch({ type: "marcarPromesaFirmada", ventaId: venta.id, firmada: marcada, ...(marcada ? { fecha: fechaFirma } : {}) }));
      }}
    >
      <label className="flex items-center gap-2 font-medium">
        <input type="checkbox" checked={marcada} onChange={(e) => setMarcada(e.target.checked)} /> Promesa firmada
      </label>
      {marcada && (
        <label className="flex items-center gap-2">
          Fecha de firma
          <input type="date" className={`${inputCls} w-auto`} value={fechaFirma} min={venta.fecha} max={s.hoy} onChange={(e) => setFechaFirma(e.target.value)} />
        </label>
      )}
      <Button type="submit" variant="secondary" disabled={pendiente || !cambio}>Guardar</Button>
      {estado}
      <span className="ml-auto flex items-center gap-3">
        {venta.promesaFirmadaId && <a className="text-xs font-semibold text-brand-700 hover:underline" href={urlDocumento(venta.promesaFirmadaId)} target="_blank" rel="noreferrer">Ver escaneo</a>}
        <BotonSubir
          destino={{ ventaId: venta.id, tipo: "promesa_firmada" }}
          texto={venta.promesaFirmadaId ? "Cambiar promesa firmada (PDF)" : "Subir promesa firmada (PDF)"}
          etiqueta="Subir promesa firmada"
          onSubido={async () => {
            // Si aún no figura firmada, queda firmada con la fecha escrita.
            if (!venta.promesaFirmadaEl) await s.dispatch({ type: "marcarPromesaFirmada", ventaId: venta.id, firmada: true, fecha: fechaFirma });
          }}
        />
      </span>
      <ErrorForm error={error} />
    </form>
  );
}
