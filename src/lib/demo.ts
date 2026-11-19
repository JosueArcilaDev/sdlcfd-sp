/** Modo demostración (DEMO=1 al compilar; next.config.mjs lo expone como NEXT_PUBLIC_DEMO). */
export const MODO_DEMO = process.env.NEXT_PUBLIC_DEMO === "1";

/** Usuarios de la demo para el ingreso rápido (clave `demo12345`, ver src/db/sembrar-demo.ts). */
export const INGRESO_RAPIDO: { rol: string; email: string }[] = [
  { rol: "Gerencia", email: "gerencia@demo.local" },
  { rol: "Asesor", email: "asesor@demo.local" },
  { rol: "Asesor 2", email: "asesor2@demo.local" },
  { rol: "Cartera", email: "cartera@demo.local" },
  { rol: "Contabilidad", email: "contabilidad@demo.local" },
];
export const CLAVE_DEMO_UI = "demo12345";
