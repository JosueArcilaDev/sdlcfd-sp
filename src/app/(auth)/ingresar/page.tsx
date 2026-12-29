"use client";

import { createAuthClient } from "better-auth/react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, Field, inputCls } from "@/components/ui";

const authClient = createAuthClient();

export default function Ingresar() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [clave, setClave] = useState("");
  const [error, setError] = useState("");
  const [enviando, setEnviando] = useState(false);

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setEnviando(true);
    const { error: fallo } = await authClient.signIn.email({ email: email.trim(), password: clave });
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
        <img src="/santa-providencia-logo.png" alt="Constructora Santa Providencia S.A.S." className="mx-auto h-24" />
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
      </form>
    </main>
  );
}
