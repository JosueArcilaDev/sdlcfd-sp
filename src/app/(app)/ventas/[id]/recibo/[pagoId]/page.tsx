"use client";

import { useParams } from "next/navigation";
import { MODO_DEMO } from "@/lib/demo";
import { useStore } from "@/lib/store";
import { EnviarAlCliente } from "@/components/VistaPrevia";
import { DocPage, ReciboDoc } from "@/components/docs";

export default function Recibo() {
  const { id, pagoId } = useParams<{ id: string; pagoId: string }>();
  const s = useStore();
  const v = s.ventas.find((x) => x.id === id);
  const p = v?.pagos.find((x) => x.id === decodeURIComponent(pagoId));
  const c = v && s.cliente(v.clienteId);
  if (!v || !p || !c || p.tipo === "reverso") return <p>Recibo no encontrado.</p>;
  return (
    <DocPage volver={`/ventas/${v.id}`} acciones={MODO_DEMO && <EnviarAlCliente documento={`recibo ${p.recibo}`} correo={c.email} celular={c.celular} />} titulo={`Recibo ${p.recibo}${p.estado === "reversado" ? " (anulado)" : ""}`}>
      <ReciboDoc venta={v} pago={p} cliente={c} />
    </DocPage>
  );
}
