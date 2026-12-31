import { expect, test, type Page } from "@playwright/test";

const CLAVE = "demo12345";

async function ingresar(page: Page, email: string) {
  await page.goto("/ingresar");
  await page.getByLabel("Correo").fill(email);
  await page.getByLabel("Contraseña").fill(CLAVE);
  await page.getByRole("button", { name: "Ingresar" }).click();
  await page.waitForURL("**/inicio");
}

async function salir(page: Page) {
  await page.getByRole("button", { name: "Salir" }).click();
  await page.waitForURL("**/ingresar");
}

const filaVenta = (page: Page, codigo: string) => page.getByRole("row").filter({ has: page.getByRole("link", { name: codigo, exact: true }) });

test("cartera marca la promesa firmada de una venta nueva y se ve en ventas", async ({ page }) => {
  // Asesor: separa G-11 y registra la promesa; nace sin firmar.
  await ingresar(page, "asesor@demo.local");
  await page.goto("/mapa?lote=G-11");
  await page.getByRole("button", { name: "Separar", exact: true }).click();
  const separar = page.getByRole("dialog", { name: "Separar lote G-11" });
  const opcion = separar.locator("option", { hasText: "Luz Mery Rendón Cardona" });
  await separar.getByLabel("Cliente").selectOption((await opcion.getAttribute("value"))!);
  await separar.getByRole("button", { name: "Separar lote" }).click();
  await expect(separar).toBeHidden();
  await page.getByRole("link", { name: "Firmar promesa" }).click();
  await page.waitForURL(/\/ventas\/nueva/);
  await page.getByRole("button", { name: "Continuar →" }).click();
  await page.getByLabel("Valor Inicial 1").fill("15.000.000");
  await page.getByRole("button", { name: "Continuar →" }).click();
  await page.getByRole("button", { name: "Registrar promesa" }).click();
  await page.waitForURL(/\/ventas\/[0-9a-f-]{36}/);
  const url = page.url().split("?")[0];
  await expect(page.getByText("Promesa: Sin firmar")).toBeVisible();
  await expect(page.getByLabel("Promesa firmada", { exact: true })).toHaveCount(0);
  const codigo = (await page.getByRole("heading", { level: 1 }).textContent())!.split(" · ")[0];
  await salir(page);

  // Cartera: la ve en el filtro "Sin firmar", la marca con la fecha por defecto (hoy) y sale del filtro.
  await ingresar(page, "cartera@demo.local");
  await expect(page.getByText(/\d+ de \d+ promesas firmadas/)).toBeVisible();
  await page.goto("/ventas");
  await page.getByRole("button", { name: "Sin firmar" }).click();
  await expect(filaVenta(page, codigo)).toBeVisible();
  await page.goto(url);
  await page.getByLabel("Promesa firmada", { exact: true }).check();
  await expect(page.getByLabel("Fecha de firma")).not.toHaveValue("");
  await page.getByRole("button", { name: "Guardar" }).click();
  await expect(page.getByText(/Firmada el /)).toBeVisible();
  await page.goto("/ventas");
  await expect(filaVenta(page, codigo).getByText(/Firmada /)).toBeVisible();
  await page.getByRole("button", { name: "Sin firmar" }).click();
  await expect(filaVenta(page, codigo)).toHaveCount(0);

  // Inicio: la recién firmada encabeza «Últimas promesas firmadas» con lote, manzana y quién firmó.
  await page.goto("/inicio");
  const ultimas = page.getByRole("region", { name: "Últimas promesas firmadas" });
  await expect(ultimas.getByRole("listitem").first()).toContainText("Luz Mery Rendón Cardona");
  await expect(ultimas.getByRole("listitem").first()).toContainText("Lote 11 · Manzana G");
});
