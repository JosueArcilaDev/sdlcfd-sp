import { env } from "../env";
import type { DepsPdf } from "../modules/documentos";
import { almacen } from "./almacen";

/** Renderiza `url` a PDF (carta, con fondos, esperando a que la red quede inactiva). */
export async function renderizarPdf(url: string): Promise<Uint8Array> {
  const puppeteer = (await import("puppeteer-core")).default;
  // Desarrollo: conectarse a un Chrome/Edge ya abierto (--remote-debugging-port), útil donde el binario se desprende al lanzarlo.
  const ws = process.env.VERCEL ? undefined : process.env.CHROME_WS;
  let executablePath = "";
  let args: string[] = [];
  if (ws) {
    // sin lanzar nada
  } else if (process.env.VERCEL) {
    const chromium = (await import("@sparticuz/chromium")).default;
    executablePath = await chromium.executablePath();
    args = chromium.args;
  } else {
    if (!process.env.CHROME_PATH) throw new Error("Falta CHROME_PATH para generar PDF fuera de Vercel");
    executablePath = process.env.CHROME_PATH;
    args = [];
  }
  const navegador = ws ? await puppeteer.connect({ browserWSEndpoint: ws }) : await puppeteer.launch({ executablePath, args, headless: true });
  const pagina = await navegador.newPage();
  try {
    const respuesta = await pagina.goto(url, { waitUntil: "networkidle0", timeout: 60_000 });
    if (!respuesta || !respuesta.ok()) throw new Error(`El render de ${new URL(url).pathname} respondió ${respuesta?.status() ?? "sin respuesta"}`);
    await pagina.emulateMediaType("print");
    return await pagina.pdf({ format: "letter", printBackground: true, preferCSSPageSize: true });
  } finally {
    if (ws) {
      await pagina.close().catch(() => {});
      await navegador.disconnect();
    }
    else await navegador.close();
  }
}

/** Dependencias reales de `generarPdf`/`obtenerPdf`: almacén, Chrome y URL interna de la app. */
export function depsPdf(): DepsPdf {
  return { almacen: almacen(), renderizar: renderizarPdf, baseUrl: process.env.APP_URL ?? env.BETTER_AUTH_URL };
}
