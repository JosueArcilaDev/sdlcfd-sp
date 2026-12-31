import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";

async function ingresar(page: Page, email: string) {
  await page.goto("/ingresar");
  await page.getByLabel("Correo").fill(email);
  await page.getByLabel("Contraseña").fill("demo12345");
  await page.getByRole("button", { name: "Ingresar" }).click();
  await page.waitForURL("**/inicio");
}

test("gerencia abre el informe de intereses desde el menú; el asesor no lo ve", async ({ page }) => {
  await ingresar(page, "gerencia@demo.local");
  await page.getByRole("navigation").getByRole("link", { name: "Informe de intereses" }).click();
  await expect(page.getByRole("heading", { name: "Informe de intereses" })).toBeVisible();
  await expect(page.locator("table tbody tr").first()).toBeVisible();

  await page.context().clearCookies();
  await ingresar(page, "asesor@demo.local");
  await expect(page.getByRole("navigation").getByRole("link", { name: "Informe de intereses" })).toHaveCount(0);
});

test("informe: valor del lote, refinanciaciones, Ver abre el desprendible con su PDF; pestaña Mensual y Excel de tres hojas", async ({ page }) => {
  await ingresar(page, "gerencia@demo.local");
  await page.goto("/reportes/intereses");
  const main = page.getByRole("main");
  const cab = main.getByRole("columnheader");
  await expect(cab.nth(2)).toHaveText("Valor del lote");
  await expect(cab.nth(3)).toHaveText("Refinanciaciones");
  await expect(cab.last()).toHaveText("Ver");

  // Excel con tres hojas.
  const [descarga] = await Promise.all([page.waitForEvent("download"), main.getByRole("button", { name: "Exportar a Excel" }).click()]);
  expect(descarga.suggestedFilename()).toMatch(/\.xlsx$/);
  const XLSX = await import("xlsx");
  const libro = XLSX.read(readFileSync(await descarga.path()));
  expect(libro.SheetNames).toEqual(["Por venta", "Mes a mes", "Total mensual"]);

  // Mensual: una fila por mes de los últimos 12 meses y el total.
  await main.getByRole("tab", { name: "Mensual" }).click();
  await main.getByRole("button", { name: "Últimos 12 meses" }).click();
  const mensual = main.getByRole("table", { name: "Reporte mensual" });
  await expect(mensual.locator("tbody tr")).toHaveCount(12);
  await expect(mensual.locator("tfoot")).toContainText("Total");

  // Ver: desprendible histórico de la primera venta.
  await main.getByRole("tab", { name: "Por venta" }).click();
  await main.getByRole("link", { name: "Ver", exact: true }).first().click();
  await page.waitForURL(/\/reportes\/intereses\/[0-9a-f-]{36}/);
  await expect(page.getByRole("heading", { name: /Desprendible histórico/ })).toBeVisible();
  await expect(page.getByText("Planes y refinanciaciones")).toBeVisible();
  await page.getByLabel("Desde").fill("2020-01-01");
  await page.getByLabel("Hasta").fill("2030-12-31");
  const meses = page.getByRole("table", { name: "Pagos mes a mes" });
  await expect(meses.locator("tbody tr").first()).toBeVisible();
  await expect(meses.getByRole("columnheader", { name: "Saldo de capital al cierre" })).toBeVisible();
  const pdf = page.getByRole("link", { name: "Descargar PDF" });
  await expect(pdf).toHaveAttribute("href", /\/api\/reportes\/desprendible\/[0-9a-f-]{36}\?desde=2020-01-01&hasta=2030-12-31/);
});

test("el asesor recibe 404 en el desprendible y su PDF", async ({ page }) => {
  await ingresar(page, "gerencia@demo.local");
  await page.goto("/reportes/intereses");
  const href = (await page.getByRole("main").getByRole("link", { name: "Ver", exact: true }).first().getAttribute("href"))!;
  const ventaId = href.split("/").pop()!;
  await page.context().clearCookies();
  await ingresar(page, "asesor@demo.local");
  expect((await page.request.get(`/api/reportes/desprendible/${ventaId}?desde=2020-01-01&hasta=2030-12-31`)).status()).toBe(404);
  await page.goto(href);
  await expect(page.getByText("Este informe es para gerencia, cartera y contabilidad.")).toBeVisible();
});
