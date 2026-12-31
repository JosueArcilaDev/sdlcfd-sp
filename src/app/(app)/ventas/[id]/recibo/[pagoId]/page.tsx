"use client";

import { useParams } from "next/navigation";
import { useStore } from "@/lib/store";
import { DocPage, ReciboDoc } from "@/components/docs";

export default function Recibo() {
  const { id, pagoId } = useParams<{ id: string; pagoId: string }>();
  const s = useStore();
  const v = s.ventas.find((x) => x.id === id);
  const p = v?.pagos.find((x) => x.id === decodeURIComponent(pagoId));
  const c = v && s.cliente(v.clienteId);
  if (!v || !p || !c || p.tipo === "reverso") return <p>Recibo no encontrado.</p>;
  return (
    <DocPage volver={`/ventas/${v.id}`} titulo={`Recibo ${p.recibo}${p.estado === "reversado" ? " (anulado)" : ""}`} documentoId={p.documentoId}>
      <ReciboDoc venta={v} pago={p} cliente={c} />
    </DocPage>
  );
}
