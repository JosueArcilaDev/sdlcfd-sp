import { expect, test, type Page } from "@playwright/test";

async function ingresar(page: Page, email: string) {
  await page.goto("/ingresar");
  await page.getByLabel("Correo").fill(email);
  await page.getByLabel("Contraseña").fill("demo12345");
  await page.getByRole("button", { name: "Ingresar" }).click();
  await page.waitForURL("**/inicio");
}

test("desde Lotes: ficha con su tabla, promesa de los vendidos y nueva promesa de los disponibles", async ({ page }) => {
  await ingresar(page, "asesor@demo.local");
  const menu = page.getByRole("navigation");
  // La tabla de amortización ya no es una entrada del menú: está dentro de Lotes.
  await expect(menu.getByRole("link", { name: "Tabla de amortización" })).toHaveCount(0);
  // La nueva promesa tampoco: se crea desde el lote, ni en el menú ni en Ventas.
  await expect(menu.getByRole("link", { name: "Nueva promesa" })).toHaveCount(0);
  await page.goto("/ventas");
  await expect(page.getByRole("main").getByRole("heading", { name: "Ventas y cartera" })).toBeVisible();
  await expect(page.getByRole("main").getByRole("link", { name: /Nueva promesa/ })).toHaveCount(0);

  await page.goto("/lotes");
  const filas = page.locator("table tbody tr");
  await expect(filas.first()).toBeVisible();

  // Un lote vendido de este asesor: enlace directo a su promesa.
  const vendido = filas.filter({ has: page.getByRole("link", { name: "Promesa", exact: true }) }).first();
  const promesa = vendido.getByRole("link", { name: "Promesa", exact: true });
  await expect(promesa).toHaveAttribute("href", /^\/ventas\/[0-9a-f-]{36}\/promesa$/);

  // Un lote disponible: «Nueva promesa» abre la venta con ese lote ya escogido y el menú marca «Lotes».
  const disponible = filas.filter({ has: page.getByRole("link", { name: "Nueva promesa" }) }).first();
  const codigo = (await disponible.locator("td").first().innerText()).trim();
  await disponible.getByRole("link", { name: "Nueva promesa" }).click();
  await expect(page).toHaveURL(new RegExp(`/ventas/nueva\\?lote=${codigo}$`));
  await expect(menu.getByRole("link", { name: "Lotes", exact: true })).toHaveAttribute("aria-current", "page");
  const [mz, n] = codigo.split("-");
  await expect(page.getByText(`Lote ${Number(n)} Manzana ${mz}`, { exact: true })).toBeVisible();

  // «Tabla» lleva a la tabla de amortización del lote, debajo de su ficha.
  await page.goto("/lotes");
  await filas.filter({ hasText: codigo }).first().getByRole("link", { name: "Tabla", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/lotes/${codigo}/ficha#tabla$`));
  await expect(page.getByRole("region", { name: "Tabla de amortización del lote" })).toBeVisible();

  // La tabla suelta (sin lote) se abre desde el encabezado de Lotes y el menú marca «Lotes».
  await page.goto("/lotes");
  await page.getByRole("main").getByRole("link", { name: "Tabla de amortización" }).click();
  await expect(page).toHaveURL(/\/simulador$/);
  await expect(menu.getByRole("link", { name: "Lotes", exact: true })).toHaveAttribute("aria-current", "page");
});
