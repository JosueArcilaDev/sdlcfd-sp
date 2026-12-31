import { expect, test, type Page } from "@playwright/test";

const CLAVE = "demo12345";

async function ingresar(page: Page, email: string) {
  await page.goto("/ingresar");
  await page.getByLabel("Correo").fill(email);
  await page.getByLabel("Contraseña").fill(CLAVE);
  await page.getByRole("button", { name: "Ingresar" }).click();
  await page.waitForURL("**/inicio");
}

const estilo = (page: Page, id: string, prop: "visibility" | "fill" | "filter") =>
  page.locator(`.plano [id="${id}"]`).evaluate((el, p) => getComputedStyle(el).getPropertyValue(p), prop);

test("gerencia crea etapas, asigna una manzana y el mapa solo muestra esa etapa", async ({ page }) => {
  await ingresar(page, "gerencia@demo.local");
  await page.goto("/ventas");
  const filasVentas = await page.locator("tbody tr").count();

  // Configuración: crear dos etapas y pasar la manzana G a la primera.
  await page.goto("/config/proyecto");
  for (const nombre of ["Etapa 1", "Etapa 2"]) {
    await page.getByLabel("Nueva etapa").fill(nombre);
    await page.getByRole("button", { name: "Agregar" }).click();
    await expect(page.getByRole("listitem").filter({ hasText: nombre })).toBeVisible();
  }
  await page.getByRole("combobox", { name: "Manzana", exact: true }).selectOption("G");
  await page.getByLabel("Pasar a la etapa").selectOption({ label: "Etapa 1" });
  await page.getByRole("button", { name: "Asignar" }).click();
  await expect(page.getByText("26 lotes asignados")).toBeVisible();

  // Menú: elegir Etapa 1.
  await page.getByRole("combobox", { name: "Etapa", exact: true }).selectOption({ label: "Etapa 1" });
  await expect(page.getByRole("combobox", { name: "Etapa", exact: true })).toHaveValue(/[0-9a-f-]{36}/);

  // Mapa: G visible, O oculto; el lote seleccionado conserva su color y los demás quedan oscuros,
  // aunque el cursor salga del lote.
  await page.goto("/mapa");
  await expect.poll(() => estilo(page, "O-01", "visibility")).toBe("hidden");
  expect(await estilo(page, "G-07", "visibility")).toBe("visible");
  const colorG07 = await estilo(page, "G-07", "fill");
  await page.locator('.plano [id="G-07"]').click();
  await page.mouse.move(0, 0);
  await expect.poll(() => estilo(page, "G-08", "filter")).toContain("grayscale");
  expect(await estilo(page, "G-07", "filter")).not.toContain("grayscale");
  expect(await estilo(page, "G-07", "fill")).toBe(colorG07);

  // Etapa sin lotes: el mapa avisa en vez de quedar en blanco.
  await page.getByRole("combobox", { name: "Etapa", exact: true }).selectOption({ label: "Etapa 2" });
  await expect(page.getByText("Esta etapa todavía no tiene lotes")).toBeVisible();
  await expect(page.locator(".plano")).toHaveCount(0);
  await page.getByRole("combobox", { name: "Etapa", exact: true }).selectOption({ label: "Etapa 1" });
  await expect(page.locator(".plano")).toHaveCount(1);

  // Inicio: el mapa y los indicadores son de la etapa (G tiene 26 lotes).
  await page.goto("/inicio");
  await expect(page.getByText(/^\d+ \/ 26$/)).toBeVisible();
  await expect.poll(() => estilo(page, "O-01", "visibility")).toBe("hidden");
  expect(await estilo(page, "G-07", "visibility")).toBe("visible");
  // La tarjeta abre su detalle, también de la etapa: lotes de G y ninguno de O.
  await page.getByRole("button", { name: /Lotes disponibles/ }).click();
  const detalle = page.getByRole("region", { name: "Lotes" });
  await expect(detalle.getByRole("link", { name: "G-07" })).toBeVisible();
  await expect(detalle.getByRole("link", { name: "O-01" })).toHaveCount(0);

  // Lotes: solo la etapa; Ventas: todas.
  await page.goto("/lotes");
  await expect(page.getByText(/Etapa 1 · 26 lotes/)).toBeVisible();

  // Informe por etapa (de la etapa elegida): manzana G con sus lotes disponibles; la Etapa 2 no sale.
  await page.getByRole("link", { name: "Informe por etapa" }).click();
  await expect(page.getByRole("heading", { name: "Informe de lotes por etapa" })).toBeVisible();
  const informe = page.locator(".doc");
  await expect(informe.getByText("ETAPA 1", { exact: true })).toBeVisible();
  await expect(informe.getByRole("row").filter({ hasText: /^G/ }).first()).toBeVisible();
  await expect(informe.getByText("ETAPA 2", { exact: true })).toHaveCount(0);
  await page.goto("/lotes");
  await page.goto("/ventas");
  await expect(page.locator("tbody tr")).toHaveCount(filasVentas);

  // Volver a Todas y dejar la demo como estaba.
  await page.getByRole("combobox", { name: "Etapa", exact: true }).selectOption({ label: "Todas" });
  await expect(page.getByRole("combobox", { name: "Etapa", exact: true })).toHaveValue("");
  await expect(page.getByRole("combobox", { name: "Etapa", exact: true })).toBeEnabled();
  await page.goto("/mapa");
  await expect.poll(() => estilo(page, "O-01", "visibility")).toBe("visible");
  await page.goto("/config/proyecto");
  await page.getByRole("combobox", { name: "Manzana", exact: true }).selectOption("G");
  await page.getByLabel("Pasar a la etapa").selectOption({ label: "Sin etapa" });
  await page.getByRole("button", { name: "Asignar" }).click();
  await expect(page.getByText("26 lotes asignados")).toBeVisible();
  page.on("dialog", (d) => d.accept());
  for (let i = 0; i < 2; i++) {
    await page.getByRole("button", { name: "Eliminar" }).first().click();
  }
  await expect(page.getByText("Este proyecto no tiene etapas.")).toBeVisible();
});
