"use client";

import { useParams } from "next/navigation";
import { MODO_DEMO } from "@/lib/demo";
import { useStore } from "@/lib/store";
import { EnviarAlCliente } from "@/components/VistaPrevia";
import { DocPage, PromesaDoc } from "@/components/docs";

export default function Promesa() {
  const { id } = useParams<{ id: string }>();
  const s = useStore();
  const v = s.ventas.find((x) => x.id === id);
  const c = v && s.cliente(v.clienteId);
  if (!v || !c) return <p>Promesa no encontrada.</p>;
  return (
    <DocPage volver={`/ventas/${v.id}`} acciones={MODO_DEMO && <EnviarAlCliente documento={`la promesa ${v.codigo}`} correo={c.email} celular={c.celular} />} titulo={`Promesa de compraventa ${v.codigo}`}>
      <PromesaDoc venta={v} cliente={c} lotes={v.loteIds.map((l) => s.lote(l))} />
    </DocPage>
  );
}
