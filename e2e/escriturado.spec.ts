import { expect, test, type Page } from "@playwright/test";

async function ingresar(page: Page, email: string) {
  await page.goto("/ingresar");
  await page.getByLabel("Correo").fill(email);
  await page.getByLabel("Contraseña").fill("demo12345");
  await page.getByRole("button", { name: "Ingresar" }).click();
  await page.waitForURL("**/inicio");
}

test("Fase 1: Ventas dice Pagado y En proceso de escrituras; los lotes vendidos dicen Escriturado", async ({ page }) => {
  await ingresar(page, "gerencia@demo.local");
  const main = page.getByRole("main");

  // Inicio: la tarjeta de lotes cuenta escriturados, no vendidos.
  await expect(main.getByText(/\d+ escriturados/)).toBeVisible();
  await expect(main.getByText(/\d+ vendidos/)).toHaveCount(0);

  // Ventas: "Pagado" (no "Pagadas"/"Pagada") y la columna "En proceso de escrituras".
  await page.goto("/ventas");
  await expect(main.getByRole("heading", { name: "Ventas y cartera" })).toBeVisible();
  await expect(main.getByRole("columnheader", { name: "En proceso de escrituras" })).toBeVisible();
  await expect(main.getByRole("columnheader", { name: "Próxima cuota" })).toHaveCount(0);
  await expect(main.getByRole("button", { name: "Pagado", exact: true })).toBeVisible();
  await expect(main.getByText(/Pagadas?\b/)).toHaveCount(0);

  // Lotes: insignia y filtro de estado con "Escriturado".
  await page.goto("/lotes");
  await expect(main.locator("table tbody tr").first()).toBeVisible();
  await expect(main.locator("table").getByText("Escriturado", { exact: true }).first()).toBeVisible();
  await expect(main.getByText("Vendido", { exact: true })).toHaveCount(0);
  await expect(main.locator("option", { hasText: "Escriturado" })).toHaveCount(1);

  // Mapa: filtro y leyenda.
  await page.goto("/mapa");
  await expect(main.getByRole("button", { name: "Escriturado", exact: true })).toBeVisible();
  await expect(main.getByText(/^Escriturado/).first()).toBeVisible();
  await expect(main.getByText(/vendido/i)).toHaveCount(0);

  // Informe por etapa.
  await page.goto("/lotes/informe");
  await expect(main.getByRole("columnheader", { name: "Escriturados" }).first()).toBeVisible();
  await expect(main.getByRole("columnheader", { name: "Vendidos" })).toHaveCount(0);
});
