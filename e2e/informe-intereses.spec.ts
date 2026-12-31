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
