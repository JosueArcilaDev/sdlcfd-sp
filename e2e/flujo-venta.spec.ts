import { expect, test, type Page } from "@playwright/test";
import { numeroALetras } from "../src/lib/finance";

const CLAVE = "demo12345";
const CUOTA = /\$\s?1\.136\.707/;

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

test("asesor vende, cartera cobra, gerencia reversa y otro asesor no ve la venta", async ({ page }) => {
  // 1. Asesor: separa G-07 para un cliente sembrado y firma la promesa 62M / 15M / 1,7 % / 72.
  await ingresar(page, "asesor@demo.local");
  await page.goto("/mapa?lote=G-07");
  await page.getByRole("button", { name: "Separar", exact: true }).click();
  const separar = page.getByRole("dialog", { name: "Separar lote G-07" });
  const opcion = separar.locator("option", { hasText: "Luz Mery Rendón Cardona" });
  await separar.getByLabel("Cliente").selectOption((await opcion.getAttribute("value"))!);
  await separar.getByRole("button", { name: "Separar lote" }).click();
  await expect(separar).toBeHidden();

  await page.getByRole("link", { name: "Firmar promesa" }).click();
  await page.waitForURL(/\/ventas\/nueva/);
  await page.getByRole("button", { name: "Continuar →" }).click();
  await page.getByLabel("Valor Inicial 1").fill("15.000.000");
  await expect(page.getByLabel("Tasa (mensual) %")).toHaveValue("1,7");
  await expect(page.getByLabel("Tiempo (meses)")).toHaveValue("72");
  await page.getByRole("button", { name: "Continuar →" }).click();
  await page.getByRole("button", { name: "Registrar promesa" }).click();
  await page.waitForURL(/\/ventas\/[0-9a-f-]{36}/);
  await expect(page.getByText("Promesa registrada")).toBeVisible();
  await expect(page.getByRole("table").getByText(CUOTA).first()).toBeVisible();
  const urlVenta = page.url().split("?")[0];
  await salir(page);

  // 2. Cartera: registra el pago de la cuota y ve el recibo.
  await ingresar(page, "cartera@demo.local");
  await page.goto(urlVenta);
  await page.getByRole("button", { name: "Registrar pago" }).click();
  const pago = page.getByRole("dialog", { name: "Registrar pago" });
  await pago.getByLabel("Valor recibido").fill("1.136.707");
  await pago.getByRole("button", { name: /^Registrar \$/ }).click();
  await expect(pago).toBeHidden();
  const fila = page.getByRole("row").filter({ hasText: "ABONO (CUOTA 1)" });
  await expect(fila).toBeVisible();
  await fila.getByRole("link", { name: "Ver recibo" }).click();
  await page.waitForURL(/\/recibo\//);
  await expect(page.getByText(numeroALetras(1_136_707))).toBeVisible();
  await expect(page.getByText(/^RC-\d+$/).first()).toBeVisible();
  const urlRecibo = page.url();
  await salir(page);

  // 3. Gerencia: reversa el pago y el recibo queda ANULADO.
  await ingresar(page, "gerencia@demo.local");
  await page.goto(urlVenta);
  await page.getByRole("button", { name: /^Recibos/ }).click();
  await page.getByRole("row").filter({ hasText: "ABONO (CUOTA 1)" }).getByRole("button", { name: "Reversar" }).click();
  const reverso = page.getByRole("dialog", { name: /Reversar/ });
  await reverso.getByLabel("Motivo").fill("Prueba E2E: pago registrado por error");
  await reverso.getByRole("button", { name: "Confirmar reverso" }).click();
  await expect(reverso).toBeHidden();
  await expect(page.getByRole("row").filter({ hasText: "ABONO (CUOTA 1)" }).getByText("ANULADO")).toBeVisible();
  await page.goto(urlRecibo);
  await expect(page.getByText("ANULADO", { exact: true })).toBeVisible();
  await salir(page);

  // 4. Otro asesor: la venta no existe para él.
  await ingresar(page, "asesor2@demo.local");
  const respuesta = await page.goto(urlVenta);
  expect(respuesta?.status()).toBe(404);
});
