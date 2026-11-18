"use client";

import { useParams } from "next/navigation";
import { useStore } from "@/lib/store";
import { DocPage, ReciboDoc } from "@/components/docs";

export default function Recibo() {
  const { id, pagoId } = useParams<{ id: string; pagoId: string }>();
  const s = useStore();
  const v = s.ventas.find((x) => x.id === id);
  const p = v?.pagos.find((x) => x.id === decodeURIComponent(pagoId));
  if (!v || !p) return <p>Recibo no encontrado.</p>;
  return (
    <DocPage volver={`/ventas/${v.id}`} titulo={`Recibo ${p.recibo}`}>
      <ReciboDoc venta={v} pago={p} cliente={s.cliente(v.clienteId)} />
    </DocPage>
  );
}
