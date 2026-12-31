"use client";

import { useState } from "react";
import { ErrorForm, useEnvio, useStore } from "@/lib/store";
import type { Cliente } from "@/lib/types";
import { Button, Field, Modal, inputCls } from "./ui";

const VACIO: Omit<Cliente, "id"> = { nombre: "", genero: "F", documento: "", expedida: "", estadoCivil: "Soltero(a)", direccion: "", telefono: "N/A", celular: "", email: "", ciudad: "" };

/** Campos del cuadro "1.2. EL (LA-LOS) PROMETIENTE (S) COMPRADOR (A-ES)" de la promesa. */
export function NuevoClienteModal({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated?: (id: string) => void }) {
  const s = useStore();
  const [f, setF] = useState(VACIO);
  const { pendiente, error, enviar } = useEnvio();
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });
  return (
    <Modal open={open} onClose={onClose} title="Nuevo prometiente comprador">
      <div className="grid grid-cols-2 gap-3">
        <div className="col-span-2"><Field label="Nombre titular"><input className={inputCls} value={f.nombre} onChange={set("nombre")} /></Field></div>
        <Field label="Cédula de ciudadanía"><input className={inputCls} value={f.documento} onChange={set("documento")} /></Field>
        <Field label="Género (para el recibo)">
          <select className={inputCls} value={f.genero} onChange={set("genero")}><option value="F">Femenino (la señora)</option><option value="M">Masculino (el señor)</option></select>
        </Field>
        <Field label="Estado civil"><input className={inputCls} value={f.estadoCivil} onChange={set("estadoCivil")} /></Field>
        <Field label="Ciudad"><input className={inputCls} value={f.ciudad} onChange={set("ciudad")} /></Field>
        <div className="col-span-2"><Field label="Dirección de correspondencia"><input className={inputCls} value={f.direccion} onChange={set("direccion")} /></Field></div>
        <Field label="Teléfono"><input className={inputCls} value={f.telefono} onChange={set("telefono")} /></Field>
        <Field label="Celular"><input className={inputCls} value={f.celular} onChange={set("celular")} /></Field>
        <div className="col-span-2"><Field label="Correo electrónico"><input className={inputCls} value={f.email} onChange={set("email")} /></Field></div>
      </div>
      <div className="mt-4"><ErrorForm error={error} /></div>
      <div className="mt-5 flex justify-end gap-2">
        <Button variant="secondary" onClick={onClose}>Cancelar</Button>
        <Button
          disabled={pendiente || !f.nombre || !f.documento}
          onClick={async () => {
            const r = await enviar(() => s.dispatch({ type: "crearCliente", cliente: { ...f, expedida: f.expedida || f.ciudad } }));
            if (!r.ok) return;
            if (r.id) onCreated?.(r.id);
            setF(VACIO);
            onClose();
          }}
        >
          Guardar cliente
        </Button>
      </div>
    </Modal>
  );
}
