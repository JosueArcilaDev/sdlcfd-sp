import { expect, test, type Page } from "@playwright/test";

async function ingresar(page: Page, email: string) {
  await page.goto("/ingresar");
  await page.getByLabel("Correo").fill(email);
  await page.getByLabel("Contraseña").fill("demo12345");
  await page.getByRole("button", { name: "Ingresar" }).click();
  await page.waitForURL("**/inicio");
}


test("cartera registra un pago mixto (en la demo sin voucher) y se ve el desglose en recibos y en la tabla", async ({ page }) => {
  await ingresar(page, "cartera@demo.local");
  await page.goto("/ventas");
  await page.getByRole("button", { name: "Al día", exact: true }).click();
  await page.locator("table tbody tr").first().getByRole("link").first().click();
  await page.waitForURL(/\/ventas\/[0-9a-f-]{36}/);

  await page.getByRole("button", { name: "Registrar pago" }).click();
  const modal = page.getByRole("dialog", { name: "Registrar pago" });
  await modal.getByLabel("Valor recibido").fill("1.000.000");
  await modal.getByLabel("Medio de pago").selectOption("mixto");
  await modal.getByLabel("Efectivo", { exact: true }).fill("400.000");
  await modal.getByLabel("Por transferencia").fill("500.000");
  await expect(modal.getByText(/Las partes suman/)).toBeVisible();
  await modal.getByLabel("Por transferencia").fill("600.000");
  const registrar = modal.getByRole("button", { name: /^Registrar/ });
  // En la demo no se suben archivos: el voucher no se pide y se explica.
  await expect(modal.getByText(/no está disponible en la demo/)).toBeVisible();
  await expect(registrar).toBeEnabled();
  await registrar.click();
  await expect(modal).toBeHidden();

  // Recibos: el desglose del pago.
  await page.getByRole("button", { name: /^Recibos/ }).click();
  const fila = page.locator("tbody tr").filter({ hasText: /Efectivo\s\$\s400\.000 · Transferencia\s\$\s600\.000/ });
  await expect(fila).toHaveCount(1);

  // Tabla de cuotas: columna "Medio de pago" con el mixto.
  await page.getByRole("button", { name: "Plan de pagos" }).click();
  await expect(page.getByRole("columnheader", { name: "Medio de pago" })).toBeVisible();
  await expect(page.locator("tbody").getByText(/Efectivo\s\$\s400\.000 · Transferencia\s\$\s600\.000/).first()).toBeVisible();
});

test("los pagos sin voucher y la promesa sin escaneo se avisan; en la demo la subida dice que no está disponible", async ({ page }) => {
  await ingresar(page, "cartera@demo.local");
  await page.goto("/ventas");
  // La lista marca las ventas con pagos sin voucher.
  const conFalta = page.locator("table tbody tr").filter({ hasText: "Falta voucher" }).first();
  await expect(conFalta).toBeVisible();
  await conFalta.getByRole("link").first().click();
  await page.waitForURL(/\/ventas\/[0-9a-f-]{36}/);

  const aviso = page.getByRole("alert").filter({ hasText: "Pendientes de esta venta" });
  await expect(aviso).toContainText(/sin voucher/);
  await expect(aviso).toContainText("Falta la promesa firmada escaneada");

  // En la demo los botones de subida están deshabilitados y lo dicen.
  await page.getByRole("button", { name: /^Recibos/ }).click();
  const fila = page.locator("tbody tr").filter({ hasText: "Falta voucher" }).first();
  const recibo = (await fila.locator("td").first().textContent())!.trim();
  await expect(fila.getByLabel(`Subir voucher del recibo ${recibo}`)).toBeDisabled();
  await expect(fila.getByText("no disponible en la demo")).toBeVisible();
  await expect(page.getByLabel("Subir promesa firmada")).toBeDisabled();
});

test("un asesor no ve los botones de subida", async ({ page }) => {
  await ingresar(page, "asesor@demo.local");
  await page.goto("/ventas");
  await page.locator("table tbody tr").first().getByRole("link").first().click();
  await page.waitForURL(/\/ventas\/[0-9a-f-]{36}/);
  await expect(page.getByLabel("Subir promesa firmada")).toHaveCount(0);
  await page.getByRole("button", { name: /^Recibos/ }).click();
  await expect(page.getByLabel(/Subir voucher/)).toHaveCount(0);
});

test("la promesa para firmar no trae la línea interna ni un segundo comprador vacío", async ({ page }) => {
  await ingresar(page, "cartera@demo.local");
  await page.goto("/ventas");
  await page.locator("table tbody tr").first().getByRole("link").first().click();
  await page.waitForURL(/\/ventas\/[0-9a-f-]{36}/);
  await page.goto(`${page.url().split("?")[0]}/promesa`);
  await expect(page.getByText("EL(LA,LOS) PROMETIENTE(S) COMPRADOR(A,ES)", { exact: true })).toBeVisible();
  await expect(page.getByText(/Arras de retracto \(10 %\)/)).toHaveCount(0);
  await expect(page.getByText(/CEDULA No\. _+/)).toHaveCount(0);
});
