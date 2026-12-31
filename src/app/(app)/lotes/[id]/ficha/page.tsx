"use client";

import { useParams } from "next/navigation";
import { useStore } from "@/lib/store";
import { DocPage, FichaLoteDoc } from "@/components/docs";
import { Simulador } from "@/components/Simulador";

export default function Ficha() {
  const { id } = useParams<{ id: string }>();
  const s = useStore();
  const lote = s.lotes.find((l) => l.id === id);
  if (!lote) return <p>Lote no encontrado.</p>;
  return (
    <>
    <DocPage volver={`/mapa?lote=${lote.id}`} titulo={`Ficha técnica · Lote ${lote.numero} Manzana ${lote.manzana}`}>
      <FichaLoteDoc lote={lote} precio={s.estadoLote(lote) === "disponible" ? lote.precio : undefined} />
    </DocPage>
    {/* La tabla del lote, lista para llenar; no sale al imprimir la ficha. */}
    <div id="tabla" className="no-print scroll-mt-20"><Simulador key={lote.id} loteInicial={lote.id} enFicha /></div>
    </>
  );
}
