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
  // Ubicación del lote junto al resumen, como en la ficha técnica.
  await expect(page.getByLabel("Ubicación del lote G-07 en el plano")).toBeVisible();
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
  // La promesa del proyecto sembrado imprime su tradición (cláusula SEGUNDA) y no el marcador de pendiente.
  await page.goto(`${urlVenta}/promesa`);
  await expect(page.getByText("CUATROCIENTOS NOVENTA Y TRES (493)").first()).toBeVisible();
  await expect(page.getByText("[PENDIENTE: tradición")).toHaveCount(0);
  await salir(page);

  // 4. Otro asesor: la venta no existe para él.
  await ingresar(page, "asesor2@demo.local");
  const respuesta = await page.goto(urlVenta);
  expect(respuesta?.status()).toBe(404);
});

test("la ficha del lote no depende de la geometría de ejemplo: plano nuevo y lotes sin figura", async ({ page }) => {
  const errores: string[] = [];
  page.on("pageerror", (e) => errores.push(e.message));
  const NOMBRE_DOCS = "URBANIZACIÓN ALEJANDRÍA"; // proyecto.nombreDocs sembrado

  await ingresar(page, "gerencia@demo.local");
  // Con el plano sembrado, G-07 tiene figura: se muestra su ubicación.
  await page.goto("/lotes/G-07/ficha");
  await expect(page.getByRole("heading", { name: "Ficha técnica · Lote 7 Manzana G" })).toBeVisible();
  await expect(page.getByLabel("Ubicación del lote G-07 en el plano")).toBeVisible();
  await expect(page.getByText(NOMBRE_DOCS).first()).toBeVisible();
  // Como la diapositiva de la constructora: municipio en el encabezado, medidas y beneficios lado a lado.
  await expect(page.getByText("BUGALAGRANDE VALLE DEL CAUCA")).toBeVisible();
  await expect(page.getByText("BENEFICIOS", { exact: true })).toBeVisible();
  await expect(page.getByText("Andenes pavimentados")).toBeVisible();

  // Gerencia reemplaza el plano por uno con un solo lote nuevo (Z-01): se crea sin medidas ni linderos.
  await page.goto("/mapa");
  await page.locator('input[type="file"]').setInputFiles({
    name: "plano-nuevo.svg",
    mimeType: "image/svg+xml",
    buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect id="Z-01" x="10" y="10" width="30" height="60"/></svg>'),
  });
  await expect(page.getByText("Plano reemplazado con")).toBeVisible();

  // Lote creado por el plano nuevo (fuera de la geometría de ejemplo).
  await page.goto("/lotes/Z-01/ficha");
  await expect(page.getByRole("heading", { name: "Ficha técnica · Lote 1 Manzana Z" })).toBeVisible();
  await expect(page.getByText(NOMBRE_DOCS).first()).toBeVisible();
  await expect(page.getByLabel("Ubicación del lote Z-01 en el plano")).toBeVisible();

  // Lote cuyo código ya no está en el plano: se omite el recorte, la ficha sigue.
  await page.goto("/lotes/G-07/ficha");
  await expect(page.getByRole("heading", { name: "Ficha técnica · Lote 7 Manzana G" })).toBeVisible();
  await expect(page.getByText(NOMBRE_DOCS).first()).toBeVisible();
  await expect(page.getByLabel("Ubicación del lote G-07 en el plano")).toHaveCount(0);

  expect(errores).toEqual([]);
});

test("gerencia cambia la tasa de mora y un lote; la bitácora lo muestra y el asesor no la ve", async ({ page }) => {
  await ingresar(page, "gerencia@demo.local");

  // Tasa de mora 2 % -> 2,1 % (se guarda como fracción 0.021).
  await page.goto("/config/proyecto");
  const tasa = page.getByLabel("Tasa de mora mensual %").first(); // el formulario de edición va antes que el de crear proyecto
  await expect(tasa).toHaveValue("2");
  await tasa.fill("2,1");
  await page.getByRole("button", { name: "Guardar proyecto" }).click();
  await expect(page.getByText("Proyecto guardado")).toBeVisible();

  // Edición de un lote: el precio nuevo aparece en la lista.
  await page.goto("/lotes/G-08/editar");
  await page.getByLabel("Precio").fill("70.000.000");
  await page.getByRole("button", { name: "Guardar lote" }).click();
  await expect(page.getByText("Lote guardado")).toBeVisible();
  await page.goto("/lotes");
  await expect(page.getByRole("row").filter({ hasText: "G-08" }).getByText(/\$\s?70\.000\.000/)).toBeVisible();

  // Bitácora: editarProyecto con antes 0.02 y después 0.021.
  await page.goto("/config/bitacora");
  const fila = page.getByRole("row").filter({ hasText: "editarProyecto" }).first();
  await expect(fila).toBeVisible();
  await expect(fila.getByText("condiciones.tasaMoraMensual")).toBeVisible();
  await expect(fila.getByText("0.02", { exact: true })).toBeVisible();
  await expect(fila.getByText("0.021", { exact: true })).toBeVisible();
  await expect(page.getByRole("row").filter({ hasText: "editarLote" }).first()).toBeVisible();
  await salir(page);

  // El asesor no ve la configuración ni la bitácora.
  await ingresar(page, "asesor@demo.local");
  for (const ruta of ["/config/bitacora", "/config/proyecto", "/config/empresa", "/lotes/G-08/editar"]) {
    const respuesta = await page.goto(ruta);
    expect(respuesta?.status(), ruta).toBe(404);
  }
});

test("gerencia crea un proyecto con un plano SVG y se sanea el contenido activo", async ({ page }) => {
  await ingresar(page, "gerencia@demo.local");
  await page.goto("/config/proyecto");
  const crear = page.locator("section").filter({ hasText: "Crear proyecto nuevo" });
  await crear.getByLabel("Nombre", { exact: true }).fill("Urbanización Los Pinos");
  await crear.getByLabel("Nombre en los documentos").fill("URBANIZACIÓN LOS PINOS");
  await crear.getByLabel("Ubicación").fill("vereda El Pino");
  await crear.getByLabel("Municipio").fill("Tuluá, Valle del Cauca");
  await crear.getByLabel("Licencia de urbanismo").fill("Resolución No. 55 del 3 de mayo de 2022");
  await crear.getByLabel("Matrícula inmobiliaria global").fill("384-1");
  await crear.getByLabel("Cédula catastral global").fill("00-01");
  await crear.locator('input[type="file"]').setInputFiles({
    name: "pinos.svg",
    mimeType: "image/svg+xml",
    buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" onload="window.__xss=1"><script>window.__xss=2</script><rect id="K-01" x="1" y="1" width="9" height="9" onclick="window.__xss=3"/></svg>'),
  });
  await crear.getByRole("button", { name: "Crear proyecto" }).click();
  await expect(page.getByText("Proyecto creado")).toBeVisible();

  // El proyecto nuevo queda activo: su lote existe y el plano no conserva scripts ni manejadores.
  await page.goto("/mapa");
  await expect(page.getByRole("heading", { name: /Los Pinos/ })).toBeVisible();
  const plano = page.locator(".plano");
  await expect(plano.locator("#K-01")).toHaveCount(1);
  expect(await plano.innerHTML()).not.toMatch(/script|onload|onclick/i);
  expect(await page.evaluate(() => (window as unknown as { __xss?: number }).__xss)).toBeUndefined();
});
