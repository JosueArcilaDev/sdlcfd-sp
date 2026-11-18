"use client";

import { useActionState } from "react";
import { Button, Field, inputCls } from "@/components/ui";
import { cambiarRolAccion, crearUsuarioAccion, desactivarUsuarioAccion } from "./acciones";

const ROLES = ["gerencia", "asesor", "cartera", "contabilidad"] as const;
const MensajeError = ({ r }: { r: { ok: boolean; error?: string } | null }) =>
  r && !r.ok ? <p role="alert" className="text-sm text-red-700">{r.error}</p> : null;

export function FormNuevoUsuario() {
  const [r, accion, pendiente] = useActionState(crearUsuarioAccion, null);
  return (
    <form action={accion} className="grid gap-3 sm:grid-cols-2">
      <Field label="Nombre"><input name="nombre" required className={inputCls} /></Field>
      <Field label="Correo"><input name="email" type="email" required className={inputCls} /></Field>
      <Field label="Rol">
        <select name="rol" defaultValue="asesor" className={inputCls}>{ROLES.map((x) => <option key={x} value={x}>{x}</option>)}</select>
      </Field>
      <Field label="Contraseña inicial" hint="Mínimo 8 caracteres"><input name="clave" type="password" minLength={8} required autoComplete="new-password" className={inputCls} /></Field>
      <div className="flex items-center gap-3 sm:col-span-2">
        <Button type="submit" disabled={pendiente}>Crear usuario</Button>
        <MensajeError r={r} />
        {r?.ok && <span className="text-sm text-emerald-700">Usuario creado</span>}
      </div>
    </form>
  );
}

export function FilaAcciones({ id, rol, activo, esYo }: { id: string; rol: string; activo: boolean; esYo: boolean }) {
  const [rr, cambiar, cp] = useActionState(cambiarRolAccion, null);
  const [rd, desactivar, dp] = useActionState(desactivarUsuarioAccion, null);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <form action={cambiar} className="flex items-center gap-2">
        <input type="hidden" name="usuarioId" value={id} />
        <select name="rol" defaultValue={rol} disabled={esYo} className={`${inputCls} !w-auto`}>{ROLES.map((x) => <option key={x} value={x}>{x}</option>)}</select>
        <Button type="submit" variant="secondary" disabled={esYo || cp}>Cambiar rol</Button>
      </form>
      {activo && !esYo && (
        <form action={desactivar}>
          <input type="hidden" name="usuarioId" value={id} />
          <Button type="submit" variant="danger" disabled={dp}>Desactivar</Button>
        </form>
      )}
      <MensajeError r={rr} />
      <MensajeError r={rd} />
    </div>
  );
}
