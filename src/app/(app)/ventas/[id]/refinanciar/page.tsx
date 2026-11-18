"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { refinanciar, resumen, tasaEA, total, type Cuota } from "@/lib/finance";
import { cop, fecha, pct } from "@/lib/format";
import { ErrorForm, describeLotes, useEnvio, useStore } from "@/lib/store";
import { PlanTable } from "@/components/PlanTable";
import { Button, Card, Field, PageHeader, inputCls } from "@/components/ui";

const pendientes = (p: Cuota[]) => p.filter((c) => c.pagado < c.valor);

export default function Refinanciar() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const s = useStore();
  const venta = s.ventas.find((v) => v.id === id);

  const [plazo, setPlazo] = useState(72);
  const [tasa, setTasa] = useState(venta ? String(+(venta.tasaMensual * 100).toFixed(2)).replace(".", ",") : "1,7");
  const [desembolso, setDesembolso] = useState(s.hoy);
  const { pendiente, error, enviar } = useEnvio();
  const [capitalizar, setCapitalizar] = useState(true);

  const tasaMensual = (Number(tasa.replace(",", ".")) || 0) / 100;
  const sim = useMemo(() => {
    if (!venta) return null;
    try {
      return refinanciar(venta.plan, { tasaMensual, plazo, fechaDesembolso: desembolso, capitalizarIntereses: capitalizar, hoy: s.hoy });
    } catch {
      return null;
    }
  }, [venta, tasaMensual, plazo, desembolso, capitalizar, s.hoy]);

  if (!venta) return <p>Promesa no encontrada.</p>;
  const confirmar = async () => {
    const res = await enviar(() => s.dispatch({ type: "refinanciar", ventaId: venta.id, input: { tasaMensual, plazo, fechaDesembolso: desembolso, capitalizarIntereses: capitalizar } }));
    if (res.ok) router.push(`/ventas/${venta.id}`);
  };
  const r = resumen(venta.plan, s.hoy);
  const antes = pendientes(venta.plan);
  const despues = sim ? pendientes(sim.plan) : [];

  const fila = (k: string, a: string, b: string) => (
    <tr className="border-b border-black/5">
      <td className="py-2 text-black/55">{k}</td>
      <td className="py-2 text-right">{a}</td>
      <td className="py-2 text-right font-semibold text-brand-700">{b}</td>
    </tr>
  );

  return (
    <>
      <PageHeader title={`Refinanciar ${venta.codigo}`} subtitle={<>{s.cliente(venta.clienteId)?.nombre} · {describeLotes(venta.loteIds)} · <Link href={`/ventas/${venta.id}`} className="text-brand-700 hover:underline">volver a la promesa</Link></>} />

      <div className="mb-6 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
        Propuesta para validar con la PO. La promesa (cláusula TERCERA, parágrafo primero) exige firmar un <b>otrosí</b> cuando cambia la forma de pago: aquí se rehace la tabla sobre el saldo del crédito, con opción de sumar los intereses vencidos. Las cuotas pagadas no cambian.
      </div>

      <div className="grid gap-6 xl:grid-cols-[360px_1fr]">
        <div className="space-y-6">
          <Card title="Situación actual del crédito">
            <dl className="num space-y-2 text-sm">
              <div className="flex justify-between"><dt className="text-black/55">Saldo capital</dt><dd className="font-semibold">{cop(r.saldoCapital)}</dd></div>
              <div className="flex justify-between"><dt className="text-black/55">Cuotas vencidas</dt><dd className={r.cuotasVencidas ? "font-semibold text-red-700" : ""}>{r.cuotasVencidas} ({cop(r.valorVencido)})</dd></div>
              <div className="flex justify-between"><dt className="text-black/55">Intereses vencidos sin pagar</dt><dd>{cop(r.interesVencido)}</dd></div>
              <div className="flex justify-between"><dt className="text-black/55">Cuota actual</dt><dd>{cop(venta.cuotaFija)} · {pct(venta.tasaMensual)}</dd></div>
            </dl>
          </Card>
          <Card title="Nuevas condiciones (otrosí)">
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <Field label="Tiempo (meses)"><input type="number" className={inputCls} value={plazo} onChange={(e) => setPlazo(Number(e.target.value))} /></Field>
                <Field label="Tasa mensual (%)" hint={`${pct(tasaEA(tasaMensual))} E.A.`}><input className={inputCls} value={tasa} onChange={(e) => setTasa(e.target.value)} /></Field>
              </div>
              <Field label="Fecha de refinanciación" hint="La primera cuota nueva vence un mes después"><input type="date" className={inputCls} value={desembolso} onChange={(e) => setDesembolso(e.target.value)} /></Field>
              <label className="flex items-start gap-2 text-sm">
                <input type="checkbox" className="mt-0.5 accent-brand-500" checked={capitalizar} onChange={(e) => setCapitalizar(e.target.checked)} />
                <span>Capitalizar intereses vencidos <span className="text-black/50">({cop(r.interesVencido)})</span></span>
              </label>
              <div className="rounded-lg bg-brand-50 p-3 text-sm">Nuevo monto: <b className="num">{cop(sim?.base ?? 0)}</b></div>
              <ErrorForm error={error} />
              <Button className="w-full" disabled={!sim || pendiente || !s.puede("refinanciar")} onClick={confirmar}>
                Confirmar refinanciación
              </Button>
            </div>
          </Card>
        </div>

        <div className="min-w-0 space-y-6">
          <Card title="Comparativo">
            <table className="num w-full text-sm">
              <thead className="text-xs text-black/50"><tr className="border-b border-black/8"><th /><th className="py-2 text-right">Tabla actual</th><th className="py-2 text-right">Nueva tabla</th></tr></thead>
              <tbody>
                {fila("Cuotas por pagar", String(antes.length), String(despues.length))}
                {fila("Cuota mensual", cop(venta.cuotaFija), cop(despues[0] ? despues[0].interes + despues[0].capital : 0))}
                {fila("Cuotas vencidas", String(r.cuotasVencidas), "0")}
                {fila("Intereses por pagar", cop(total(antes, "interes")), cop(total(despues, "interes")))}
                {fila("Termina", antes.at(-1) ? fecha(antes.at(-1)!.fecha) : "—", despues.at(-1) ? fecha(despues.at(-1)!.fecha) : "—")}
              </tbody>
            </table>
          </Card>
          <Card title="Nueva tabla de amortización">
            <PlanTable plan={despues} montoInicial={sim?.base} fechaDesembolso={desembolso} conEstado={false} />
          </Card>
        </div>
      </div>
    </>
  );
}
