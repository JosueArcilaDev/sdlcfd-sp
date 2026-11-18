"use client";

import { useParams } from "next/navigation";
import { useStore } from "@/lib/store";
import { DocPage, FichaLoteDoc } from "@/components/docs";

export default function Ficha() {
  const { id } = useParams<{ id: string }>();
  const s = useStore();
  const lote = s.lotes.find((l) => l.id === id);
  if (!lote) return <p>Lote no encontrado.</p>;
  return (
    <DocPage volver={`/mapa?lote=${lote.id}`} titulo={`Ficha técnica · Lote ${lote.numero} Manzana ${lote.manzana}`}>
      <FichaLoteDoc lote={lote} precio={s.estadoLote(lote) === "disponible" ? lote.precio : undefined} />
    </DocPage>
  );
}
