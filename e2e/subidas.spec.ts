import { expect, test, type Browser, type Page } from "@playwright/test";

async function sesion(browser: Browser, email: string): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  await page.goto("/ingresar");
  await page.getByLabel("Correo").fill(email);
  await page.getByLabel("Contraseña").fill("demo12345");
  await page.getByRole("button", { name: "Ingresar" }).click();
  await page.waitForURL("**/inicio");
  return page;
}

async function ventasVisibles(page: Page): Promise<string[]> {
  await page.goto("/ventas");
  await expect(page.locator("table tbody tr").first()).toBeVisible();
  const hrefs = await page.locator('table a[href^="/ventas/"]').evaluateAll((as) => as.map((a) => a.getAttribute("href") ?? ""));
  return [...new Set(hrefs.map((h) => h.match(/^\/ventas\/([0-9a-f-]{36})$/)?.[1]).filter((x): x is string => !!x))];
}

test("cartera sube la promesa firmada, se descarga igual y un asesor ajeno no la ve", async ({ browser }) => {
  const cartera = await sesion(browser, "cartera@demo.local");
  const asesor2 = await sesion(browser, "asesor2@demo.local");
  const deAsesor2 = new Set(await ventasVisibles(asesor2));
  const ventaId = (await ventasVisibles(cartera)).find((id) => !deAsesor2.has(id));
  expect(ventaId).toBeTruthy();

  const bytes = Buffer.from("%PDF-1.4\n% promesa firmada de prueba\n%%EOF\n");
  const pedir = await cartera.request.post("/api/subidas", {
    data: { ventaId, tipo: "promesa_firmada", nombre: "firmada.pdf", mime: "application/pdf", tamano: bytes.length },
  });
  expect(pedir.status()).toBe(200);
  const { documentoId, url } = await pedir.json();

  // Sin confirmar todavía: no se descarga.
  expect((await cartera.request.get(`/api/documentos/${documentoId}`)).status()).toBe(404);

  expect((await cartera.request.put(url, { data: bytes, headers: { "Content-Type": "application/pdf" } })).status()).toBe(200);
  // Otro usuario no puede escribir en la subida ajena.
  expect((await asesor2.request.put(url, { data: bytes, headers: { "Content-Type": "application/pdf" } })).status()).toBe(404);
  expect((await cartera.request.post(`/api/subidas/${documentoId}/confirmar`)).status()).toBe(200);

  const bajada = await cartera.request.get(`/api/documentos/${documentoId}`);
  expect(bajada.status()).toBe(200);
  expect(bajada.headers()["content-type"]).toBe("application/pdf");
  expect(Buffer.from(await bajada.body()).equals(bytes)).toBe(true);

  expect((await asesor2.request.get(`/api/documentos/${documentoId}`)).status()).toBe(404);

  // Un asesor no puede pedir subidas de promesa firmada.
  const prohibido = await asesor2.request.post("/api/subidas", {
    data: { ventaId: [...deAsesor2][0], tipo: "promesa_firmada", nombre: "x.pdf", mime: "application/pdf", tamano: 10 },
  });
  expect(prohibido.status()).toBe(403);
});
