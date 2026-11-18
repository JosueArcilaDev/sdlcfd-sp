"use client";

import Link from "next/link";
import { useState } from "react";
import { cop } from "@/lib/format";
import { useStore } from "@/lib/store";
import { NuevoClienteModal } from "@/components/NuevoClienteModal";
import { BadgeCartera, Button, Card, PageHeader, inputCls } from "@/components/ui";

export default function Clientes() {
  const s = useStore();
  const [q, setQ] = useState("");
  const [nuevo, setNuevo] = useState(false);
  const filas = s.clientes
    .filter((c) => `${c.nombre} ${c.documento} ${c.ciudad}`.toLowerCase().includes(q.toLowerCase()))
    .map((c) => {
      const ventas = s.ventas.filter((v) => v.clienteId === c.id);
      const rs = ventas.map((v) => s.resumenVenta(v));
      return { c, ventas, saldo: rs.reduce((a, r) => a + r.saldoCapital, 0), mora: Math.max(0, ...rs.map((r) => r.diasMora)), separados: s.separaciones.filter((x) => x.clienteId === c.id) };
    });

  return (
    <>
      <PageHeader title="Clientes" subtitle={`${s.clientes.length} compradores registrados`} actions={s.puede("cliente.crear") && <Button onClick={() => setNuevo(true)}>+ Nuevo cliente</Button>} />
      <Card>
        <input className={`${inputCls} mb-4 max-w-xs`} placeholder="Buscar por nombre, cédula o ciudad…" value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="overflow-x-auto">
          <table className="num w-full min-w-[760px] text-sm">
            <thead className="text-left text-xs text-black/50">
              <tr className="border-b border-black/8"><th className="py-2">Cliente</th><th>Contacto</th><th>Lotes</th><th className="text-right">Saldo total</th><th className="pl-4">Cartera</th></tr>
            </thead>
            <tbody>
              {filas.map(({ c, ventas, saldo, mora, separados }) => (
                <tr key={c.id} className="border-b border-black/5 align-top">
                  <td className="py-2.5"><div className="font-medium">{c.nombre}</div><div className="text-xs text-black/45">CC {c.documento} · {c.estadoCivil} · {c.ciudad}</div></td>
                  <td className="py-2.5"><div>{c.celular}</div><div className="text-xs text-black/45">{c.email}</div></td>
                  <td className="py-2.5">
                    <div className="flex flex-wrap gap-1">
                      {ventas.map((v) => <Link key={v.id} href={`/ventas/${v.id}`} className="rounded bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-800 hover:bg-slate-200">{v.loteIds.join(" + ")}</Link>)}
                      {separados.map((x) => <Link key={x.loteId} href={`/mapa?lote=${x.loteId}`} className="rounded bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-800">{x.loteId} (sep.)</Link>)}
                      {!ventas.length && !separados.length && <span className="text-black/30">—</span>}
                    </div>
                  </td>
                  <td className="py-2.5 text-right font-semibold">{ventas.length ? cop(saldo) : "—"}</td>
                  <td className="py-2.5 pl-4">{ventas.length > 0 && saldo > 0 ? <BadgeCartera diasMora={mora} /> : null}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
      <NuevoClienteModal open={nuevo} onClose={() => setNuevo(false)} />
    </>
  );
}
