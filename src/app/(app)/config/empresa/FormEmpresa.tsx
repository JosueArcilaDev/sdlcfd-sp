"use client";

import { useState } from "react";
import { Button, Card, Field, inputCls } from "@/components/ui";
import { ErrorForm, useEnvio, useStore } from "@/lib/store";
import type { EmpresaInput } from "@/modules/catalogo";

const CAMPOS: [keyof EmpresaInput, string][] = [
  ["razonSocial", "Razón social"], ["nit", "NIT"], ["representanteLegal", "Representante legal"], ["cedulaRepresentante", "Cédula del representante"],
  ["cedulaRepresentanteExpedida", "Cédula expedida en"], ["direccion", "Dirección"], ["ciudadFirma", "Ciudad de firma"],
  ["cuentaRecaudo", "Cuenta de recaudo"], ["notaria", "Notaría"],
];

export function FormEmpresa() {
  const s = useStore();
  const [f, setF] = useState<EmpresaInput>({ ...s.empresa });
  const [guardado, setGuardado] = useState(false);
  const { pendiente, error, enviar } = useEnvio();
  return (
    <Card>
      <form
        className="grid gap-3 sm:grid-cols-2"
        onSubmit={async (e) => {
          e.preventDefault();
          setGuardado(false);
          const r = await enviar(() => s.dispatch({ type: "editarEmpresa", empresa: f }));
          setGuardado(r.ok);
        }}
      >
        {CAMPOS.map(([k, label]) => (
          <Field key={k} label={label}>
            <input className={inputCls} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} required />
          </Field>
        ))}
        <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
          <Button type="submit" disabled={pendiente}>Guardar empresa</Button>
          <ErrorForm error={error} />
          {guardado && <span role="status" className="text-sm text-emerald-700">Empresa guardada</span>}
        </div>
      </form>
    </Card>
  );
}
