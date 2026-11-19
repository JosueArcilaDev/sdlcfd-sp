"use client";

import { createAuthClient } from "better-auth/react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, Field, inputCls } from "@/components/ui";
import { CLAVE_DEMO_UI, INGRESO_RAPIDO, MODO_DEMO } from "@/lib/demo";

const authClient = createAuthClient();

export default function Ingresar() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [clave, setClave] = useState("");
  const [error, setError] = useState("");
  const [enviando, setEnviando] = useState(false);

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    await ingresar(email, clave);
  }

  async function ingresar(correo: string, contrasena: string) {
    setError("");
    setEnviando(true);
    const { error: fallo } = await authClient.signIn.email({ email: correo.trim(), password: contrasena });
    if (fallo) {
      setError("Correo o contraseña incorrectos");
      setEnviando(false);
      return;
    }
    router.push("/inicio");
    router.refresh();
  }

  return (
    <main className="grid min-h-screen place-items-center bg-[#f6f5f2] px-5">
      <form onSubmit={enviar} className="w-full max-w-sm rounded-2xl border border-black/6 bg-white p-8 shadow-xl shadow-black/5">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/gemma-logo.png" alt="Gemma Constructora e Inmobiliaria" className="mx-auto h-12" />
        <h1 className="mt-6 text-center text-xl font-bold tracking-tight">Ingresar</h1>
        <p className="mt-1 text-center text-xs font-bold tracking-[0.2em] text-black/40">SDLCFD SP</p>
        <div className="mt-6 space-y-4">
          <Field label="Correo">
            <input className={inputCls} type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </Field>
          <Field label="Contraseña">
            <input className={inputCls} type="password" autoComplete="current-password" required value={clave} onChange={(e) => setClave(e.target.value)} />
          </Field>
          {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
          <Button type="submit" className="w-full" disabled={enviando}>{enviando ? "Ingresando…" : "Ingresar"}</Button>
        </div>
        {MODO_DEMO && (
          <div className="mt-6 border-t border-black/8 pt-5">
            <p className="rounded-lg bg-amber-50 px-3 py-2 text-center text-xs font-medium text-amber-800">Demostración: los datos se reinician periódicamente</p>
            <p className="mt-4 text-center text-xs font-semibold text-black/55">Ingreso rápido</p>
            <div className="mt-2 grid grid-cols-2 gap-2">
              {INGRESO_RAPIDO.map((u) => (
                <Button
                  key={u.email}
                  type="button"
                  variant="secondary"
                  disabled={enviando}
                  aria-label={`Ingreso rápido como ${u.rol}`}
                  onClick={() => {
                    setEmail(u.email);
                    setClave(CLAVE_DEMO_UI);
                    void ingresar(u.email, CLAVE_DEMO_UI);
                  }}
                >
                  {u.rol}
                </Button>
              ))}
            </div>
          </div>
        )}
      </form>
    </main>
  );
}
