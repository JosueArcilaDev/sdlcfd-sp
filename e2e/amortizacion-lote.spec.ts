import { expect, test, type Page } from "@playwright/test";

async function ingresar(page: Page, email: string) {
  await page.goto("/ingresar");
  await page.getByLabel("Correo").fill(email);
  await page.getByLabel("Contraseña").fill("demo12345");
  await page.getByRole("button", { name: "Ingresar" }).click();
  await page.waitForURL("**/inicio");
}

// Corre antes de flujo-venta.spec.ts, que reemplaza el plano sembrado (G-05 deja de tener figura).
test("cada lote tiene su tabla de amortización: en la ficha y escogiéndolo de la lista", async ({ page }) => {
  await ingresar(page, "asesor@demo.local");

  // Ficha del lote: debajo viene la tabla, ya con el lote y su valor.
  await page.goto("/lotes/G-03/ficha");
  const tabla = page.getByRole("region", { name: "Tabla de amortización del lote" });
  await expect(tabla.getByRole("combobox", { name: "Obligación" })).toHaveValue("G-03");
  await expect(tabla.getByLabel("Valor lote")).toHaveValue("62.000.000");
  await expect(tabla.getByText(/MANZANA G LOTE 3$/)).toBeVisible();

  // Tabla de amortización: la obligación se escoge de la lista y trae el valor y la ubicación del lote.
  await page.goto("/simulador");
  const obligacion = page.getByRole("combobox", { name: "Obligación" });
  await obligacion.selectOption("G-05");
  await expect(page.getByLabel("Valor lote")).toHaveValue("62.000.000");
  await expect(page.getByText(/MANZANA G LOTE 5$/)).toBeVisible();
  await expect(page.getByLabel("Ubicación del lote G-05 en el plano")).toBeVisible();
});
