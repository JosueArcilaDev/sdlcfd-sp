"use client";

import { useParams } from "next/navigation";
import { describeLotes, useStore } from "@/lib/store";
import { DocPage, TablaAmortizacionDoc } from "@/components/docs";

export default function Tabla() {
  const { id } = useParams<{ id: string }>();
  const s = useStore();
  const v = s.ventas.find((x) => x.id === id);
  const c = v && s.cliente(v.clienteId);
  if (!v || !c) return <p>Promesa no encontrada.</p>;
  const lotes = describeLotes(v.loteIds).toUpperCase();
  return (
    <DocPage volver={`/ventas/${v.id}`} titulo={`Tabla de amortización ${v.codigo}`}>
      <TablaAmortizacionDoc titulo={lotes} valorLote={v.precio - v.descuento} iniciales={v.iniciales} monto={v.montoCredito} tasa={v.tasaMensual} plazo={v.plazo} desembolso={v.fechaDesembolso} plan={v.plan} obligacion={`${v.codigo} · ${c.nombre}`} />
    </DocPage>
  );
}
