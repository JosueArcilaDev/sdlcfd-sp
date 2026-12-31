/**
 * Sube un archivo del usuario en tres pasos: pedir (crea el documento y da la URL), subir directo
 * (R2 firmada o ruta local) y confirmar. Lo usan el voucher de un pago y la promesa firmada.
 */
export type DestinoSubida = { ventaId: string; tipo: "soporte_pago" | "promesa_firmada"; pagoId?: string };

async function error(r: Response, porDefecto: string): Promise<string> {
  const j = (await r.json().catch(() => null)) as { error?: string } | null;
  return j?.error ?? porDefecto;
}

export async function subirArchivo(archivo: File, destino: DestinoSubida): Promise<{ ok: true; documentoId: string } | { ok: false; error: string }> {
  try {
    const pedir = await fetch("/api/subidas", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...destino, nombre: archivo.name, mime: archivo.type, tamano: archivo.size }),
    });
    if (!pedir.ok) return { ok: false, error: await error(pedir, "No se pudo preparar la subida") };
    const { documentoId, url } = (await pedir.json()) as { documentoId: string; url: string };
    const subir = await fetch(url, { method: "PUT", body: archivo, headers: { "Content-Type": archivo.type } });
    if (!subir.ok) return { ok: false, error: "No se pudo subir el archivo; intente de nuevo" };
    const confirmar = await fetch(`/api/subidas/${documentoId}/confirmar`, { method: "POST" });
    if (!confirmar.ok) return { ok: false, error: await error(confirmar, "No se pudo confirmar la subida") };
    return { ok: true, documentoId };
  } catch {
    return { ok: false, error: "Sin conexión; intente de nuevo" };
  }
}
