"use client";

import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { Simulador } from "@/components/Simulador";

/** Tabla de amortización; con `?lote=G-03` arranca con ese lote escogido. */
function Pagina() {
  const lote = useSearchParams().get("lote") ?? undefined;
  return <Simulador key={lote} loteInicial={lote} />;
}

export default function SimuladorPage() {
  return <Suspense><Pagina /></Suspense>;
}
