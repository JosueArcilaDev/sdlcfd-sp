"use client";

import { useParams } from "next/navigation";
import { useStore } from "@/lib/store";
import { DocPage, PromesaDoc } from "@/components/docs";

export default function Promesa() {
  const { id } = useParams<{ id: string }>();
  const s = useStore();
  const v = s.ventas.find((x) => x.id === id);
  const c = v && s.cliente(v.clienteId);
  if (!v || !c) return <p>Promesa no encontrada.</p>;
  return (
    <DocPage volver={`/ventas/${v.id}`} titulo={`Promesa de compraventa ${v.codigo}`} documentoId={v.documentoId} textoDescarga="Descargar promesa para firmar">
      <PromesaDoc venta={v} cliente={c} lotes={v.loteIds.map((l) => s.lote(l))} />
    </DocPage>
  );
}
