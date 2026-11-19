import { createHmac, timingSafeEqual } from "node:crypto";

function secreto(): string {
  const s = process.env.TOKEN_INTERNO_SECRET;
  if (!s) throw new Error("Falta TOKEN_INTERNO_SECRET");
  return s;
}

function firma(ruta: string, expira: number): string {
  return createHmac("sha256", secreto()).update(`${ruta}|${expira}`).digest("base64url");
}

/** Token de un solo propósito para una ruta exacta: `<expiraEpochSeg>.<hmac>`. */
export function firmarToken(ruta: string, ttlSeg = 60): string {
  const expira = Math.floor(Date.now() / 1000) + ttlSeg;
  return `${expira}.${firma(ruta, expira)}`;
}

export function verificarToken(token: string, ruta: string): boolean {
  const m = /^(\d{1,12})\.([A-Za-z0-9_-]+)$/.exec(token);
  if (!m) return false;
  const expira = Number(m[1]);
  if (expira < Math.floor(Date.now() / 1000)) return false;
  const esperado = Buffer.from(firma(ruta, expira));
  const recibido = Buffer.from(m[2]);
  return esperado.length === recibido.length && timingSafeEqual(esperado, recibido);
}
