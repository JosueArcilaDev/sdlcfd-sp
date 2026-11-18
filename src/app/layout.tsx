import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "SDLCFD SP · Gemma Constructora e Inmobiliaria",
  description: "Sistema de lotificación con financiación directa",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es">
      <body className="antialiased">{children}</body>
    </html>
  );
}
