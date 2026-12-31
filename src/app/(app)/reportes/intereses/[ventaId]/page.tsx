"use client";

import { useParams, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useMemo, useState } from "react";
import { cop, fecha, pct } from "@/lib/format";
import { COLUMNAS_MES, historialVenta, nombreMes, type Rango } from "@/lib/historial-pagos";
import { describeLotes, useStore } from "@/lib/store";
import { DocPage, Logo } from "@/components/docs";
import { SelectorRango } from "@/components/SelectorRango";
import { Card, Empty, PageHeader } from "@/components/ui";

const FECHA = /^\d{4}-\d{2}-\d{2}$/;
const MOTIVO: Record<string, string> = { venta: "Promesa", abono_extra: "Abono extra", refinanciacion: "Refinanciación", reverso: "Reverso de abono" };

export default function Page() {
  return (
    <Suspense>
      <Desprendible />
    </Suspense>
  );
}

/** Desprendible histórico de una venta: planes y refinanciaciones, y lo pagado mes a mes en el rango. */
function Desprendible() {
  const { ventaId } = useParams<{ ventaId: string }>();
  const q = useSearchParams();
  const router = useRouter();
  const s = useStore();
  const v = s.ventas.find((x) => x.id === ventaId);
  const c = v && s.cliente(v.clienteId);
  const pd = q.get("desde") ?? "", ph = q.get("hasta") ?? "";
  // El rango vive en el estado (cambios seguidos no se pisan) y se refleja en la URL para compartir el enlace.
  const [rango, setRango] = useState<Rango>(() => (FECHA.test(pd) && FECHA.test(ph) && pd <= ph ? { desde: pd, hasta: ph } : { desde: v?.fecha ?? s.hoy, hasta: s.hoy }));
  const h = useMemo(() => (v ? historialVenta(v, rango) : null), [v, rango.desde, rango.hasta]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!s.puede("ventas.ver_todas")) {
    return (
      <>
        <PageHeader title="Desprendible histórico" />
        <Empty>Este informe es para gerencia, cartera y contabilidad.</Empty>
      </>
    );
  }
  if (!v || !c || !h) return <Empty>Venta no encontrada en el proyecto activo.</Empty>;

  const anios = [...new Set(v.pagos.map((p) => Number(p.fecha.slice(0, 4))))].sort();
  const cambiar = (r: Rango) => {
    setRango(r);
    router.replace(`/reportes/intereses/${v.id}?desde=${r.desde}&hasta=${r.hasta}`, { scroll: false });
  };
  const th = "px-1.5 py-1 text-right";
  const td = "num px-1.5 py-1 text-right";

  return (
    <>
      <Card className="no-print mb-4">
        <SelectorRango rango={rango} onCambio={cambiar} hoy={s.hoy} anios={anios} />
      </Card>
      <DocPage
        volver="/reportes/intereses"
        titulo={`Desprendible histórico ${v.codigo}`}
        descargaHref={`/api/reportes/desprendible/${v.id}?desde=${rango.desde}&hasta=${rango.hasta}`}
      >
        <div className="flex items-start justify-between gap-6">
          <Logo className="w-40" />
          <div className="text-right">
            <div className="text-[15px] font-bold">DESPRENDIBLE HISTÓRICO DE PAGOS</div>
            <div>{s.proyecto.nombreDocs}</div>
            <div className="text-black/60">Del {fecha(rango.desde)} al {fecha(rango.hasta)}</div>
          </div>
        </div>
        <table className="grid-doc my-4 text-[12px]">
          <tbody>
            <tr>
              <td>Cliente<div className="font-semibold">{c.nombre}</div></td>
              <td>Cédula<div className="font-semibold">{c.documento}</div></td>
              <td>Promesa<div className="font-semibold">{v.codigo} · {fecha(v.fecha)}</div></td>
            </tr>
            <tr>
              <td>Lote(s)<div className="font-semibold">{describeLotes(v.loteIds)}</div></td>
              <td>Valor del lote<div className="num font-semibold">{cop(v.precio - v.descuento)}</div></td>
              <td>Condiciones vigentes<div className="font-semibold">{v.plan.length ? `${pct(v.tasaMensual)} mensual · ${v.plazo} meses · cuota ${cop(v.cuotaFija)}` : "Contado"}</div></td>
            </tr>
          </tbody>
        </table>

        <p className="mt-4 font-bold">Planes y refinanciaciones</p>
        <table className="grid-doc my-2 text-[11px]" aria-label="Planes y refinanciaciones">
          <thead><tr className="bg-gray-200"><th>Versión</th><th>Motivo</th><th>Otrosí</th><th>Fecha</th><th>Tasa</th><th>Plazo</th><th>Cuota</th><th>Interés pactado</th></tr></thead>
          <tbody>
            {v.planes.map((p) => (
              <tr key={p.version} className={p.vigente ? "font-semibold" : ""}>
                <td>{p.version}{p.vigente ? " (vigente)" : ""}</td>
                <td>{MOTIVO[p.motivo] ?? p.motivo}</td>
                <td>{p.otrosi ?? "—"}</td>
                <td>{fecha(p.motivo === "venta" ? v.fecha : p.fecha)}</td>
                <td>{pct(p.tasaMensual)}</td>
                <td>{p.plazo} meses</td>
                <td className="num text-right">{cop(p.cuotaFija)}</td>
                <td className="num text-right">{cop(p.interesPactado)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <p className="mt-4 font-bold">Pagos mes a mes</p>
        {h.meses.length === 0 ? (
          <p className="my-2 text-black/60">Sin pagos en este rango.</p>
        ) : (
          <table className="grid-doc my-2 text-[10.5px]" aria-label="Pagos mes a mes">
            <thead>
              <tr className="bg-gray-200">
                <th className="px-1.5 py-1 text-left">Mes</th>
                <th className="px-1.5 py-1 text-left">Recibos</th>
                <th className="px-1.5 py-1 text-left">Medio de pago</th>
                {COLUMNAS_MES.map(([k, t]) => <th key={k} className={th}>{t}</th>)}
                <th className={th}>Saldo de capital al cierre</th>
              </tr>
            </thead>
            <tbody>
              {h.meses.map((m) => (
                <tr key={m.mes}>
                  <td className="whitespace-nowrap px-1.5 py-1 capitalize">{nombreMes(m.mes)}</td>
                  <td className="px-1.5 py-1">{m.recibos.join(", ")}</td>
                  <td className="px-1.5 py-1">{m.medios}</td>
                  {COLUMNAS_MES.map(([k]) => <td key={k} className={`${td} ${k === "total" ? "font-semibold" : ""}`}>{cop(m[k])}</td>)}
                  <td className={td}>{cop(m.saldoCapital)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="font-bold">
                <td className="px-1.5 py-1" colSpan={3}>Total del rango</td>
                {COLUMNAS_MES.map(([k]) => <td key={k} className={td}>{cop(h.totales[k])}</td>)}
                <td />
              </tr>
            </tfoot>
          </table>
        )}
        <p className="mt-4 text-[10px] text-black/50">
          Cada pago cuenta en el mes de su fecha; un reverso resta en el mes en que se hizo. Saldo de capital al cierre = valor del lote − capital y abonos extra pagados hasta el último día del mes.
        </p>
      </DocPage>
    </>
  );
}
