"use client";

import { DocPage, InformeEtapasDoc } from "@/components/docs";

export default function InformeEtapas() {
  return (
    <DocPage volver="/lotes" titulo="Informe de lotes por etapa">
      <InformeEtapasDoc />
    </DocPage>
  );
}
