# Entrega 1 — Núcleo en producción: plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Que Gemma pueda operar la Urbanización Alejandría en producción con usuarios y roles: todas las pantallas del prototipo sobre Postgres, pagos inmutables con reverso, versiones del plan, consecutivos, PDFs guardados, bitácora, respaldos y staging.

**Architecture:** Next.js 15 monolítico en Vercel. `src/modules/*` es la única capa que toca la BD (Drizzle + Postgres en Neon). Cada función de módulo recibe `(db, actor, input)`. El motor `src/lib/finance` no cambia: el servidor arma `Cuota[]` a partir de las filas del plan vigente y de las aplicaciones de pago, y llama al motor. Las pantallas siguen siendo los componentes cliente del prototipo: el `StoreProvider` recibe un snapshot que arma el servidor, y `dispatch` pasa a llamar una Server Action que después hace `router.refresh()`.

**Tech Stack:** Next.js 15.5 · React 19.1 · TypeScript 5.9 · Tailwind 4 · Drizzle ORM + drizzle-kit · `@neondatabase/serverless` (driver WebSocket, que soporta transacciones) · `@electric-sql/pglite` (Postgres en proceso para pruebas) · Better Auth (+ plugin admin) · Zod · `puppeteer-core` + `@sparticuz/chromium` · `@aws-sdk/client-s3` (R2) · Vitest · Playwright.

**Spec:** `docs/superpowers/specs/2026-11-18-sdlcfd-sp-pro-design.md` (secciones 5, 6, 7, 9 y 10, Entrega 1).

## Global Constraints

- Las 15 pruebas de `src/lib/finance/finance.test.ts` pasan **sin modificarlas** en cada commit, y `src/lib/finance/index.ts` no cambia.
- Dinero en pesos enteros: columnas `bigint` con `mode: "number"`. Tasas en `numeric(9,6)`, leídas como `number`. Fechas de negocio en `date` como string `YYYY-MM-DD`.
- "Hoy" siempre es `hoyBogota()` (zona `America/Bogota`); nunca `new Date().toISOString().slice(0,10)` ni el reloj del servidor.
- Las filas de `pago`, `aplicacion` y `cuota` nunca se actualizan ni se borran (salvo `pago.estado` → `reversado`). Las correcciones se hacen con filas nuevas.
- Toda escritura de un módulo pasa por `conAuditoria(...)`, que escribe la fila de `bitacora` en la misma transacción.
- Los consecutivos se asignan con `siguienteConsecutivo(tx, tipo)` dentro de la transacción del cambio. Si hay rollback, el número no se consume.
- Los permisos se validan en los módulos con `exigir(actor, accion)`, nunca solo en la UI.
- Las dependencias quedan con versión exacta en `package.json` (sin `^`), como ya está el repo.
- Textos de la UI en español de Colombia. Las fórmulas y el formato de los documentos son los del prototipo.
- Nada de secretos en el repo: todas las credenciales son variables de entorno validadas en `src/env.ts`.
- La `tasaMoraMensual` de la Entrega 1 se lee de `proyecto.condiciones`. La tabla mensual de tasas es de la Entrega 2.

## Review Focus

1. **Doble clic en "Registrar pago"**: debe quedar un solo pago y un solo recibo (clave de idempotencia) → Task 8.
2. **Pago mayor que todo lo que se debe**: se rechaza sin escribir nada. Nunca se recorta en silencio, porque el recibo mostraría menos de lo recibido → Task 8.
3. **Vender o separar un lote que otro ya separó o vendió** (dos asesores al mismo tiempo): se rechaza la segunda operación → Tasks 6 y 7.
4. **Un asesor abre por URL la venta de otro asesor**: no la ve (`NoEncontrado`) → Task 10.
5. **Pago registrado a las 9 p. m. en Colombia** (ya es el día siguiente en UTC) o con fecha futura: se usa la fecha de Bogotá y se rechaza cualquier fecha posterior a hoy → Tasks 1 y 8.

---

## Mapa de archivos

```
.github/workflows/ci.yml                 typecheck + test + build
.github/workflows/respaldo.yml           pg_dump nocturno cifrado a R2
drizzle.config.ts · drizzle/*            migraciones generadas
src/env.ts                               variables de entorno (Zod)
src/lib/fecha.ts                         hoyBogota()
src/lib/finance/aplicaciones.ts          armarCuotas() / desglosarAplicacion()  (puro)
src/lib/types.ts                         (modificar) Pago.estado, Datos, Usuario
src/db/schema.ts                         tablas de dominio
src/db/auth-schema.ts                    tablas de Better Auth (generadas)
src/db/index.ts                          db de producción (neon-serverless)
src/db/test.ts                           crearDbPrueba() con PGlite + migraciones
src/db/seed.ts                           empresa, proyecto Alejandría, lotes, gerencia inicial
src/modules/comun.ts                     Actor, Db, errores, conAuditoria, siguienteConsecutivo
src/modules/permisos.ts                  matriz de roles, puede(), exigir()
src/modules/catalogo.ts                  empresa, proyectos, lotes, clientes, separaciones
src/modules/ventas.ts                    crearVenta, refinanciarVenta
src/modules/pagos.ts                     registrarPago, registrarAbonoExtra, reversarPago
src/modules/lectura.ts                   cargarDatos() → snapshot para la UI
src/modules/documentos.ts                registro de documentos, generación y descarga de PDF
src/modules/usuarios.ts                  crear/desactivar usuarios, cambiar rol
src/server/auth.ts                       instancia Better Auth
src/server/sesion.ts                     actorActual(), proyectoActual()
src/server/acciones.ts                   Server Actions ("use server") → módulos
src/server/almacen.ts                    Almacen (R2 | disco local)
src/server/pdf.ts                        renderizarPdf(url)
src/server/token-interno.ts              firmar/verificar token de render
src/middleware.ts                        protege rutas
src/app/(auth)/ingresar/page.tsx         login
src/app/(app)/layout.tsx                 (modificar) carga snapshot → StoreProvider
src/app/(app)/config/*                   empresa, proyecto, usuarios, bitácora
src/app/api/auth/[...all]/route.ts       Better Auth
src/app/api/documentos/[id]/route.ts     descarga del PDF
src/lib/store.tsx                        (modificar) snapshot + dispatch remoto
e2e/flujo-venta.spec.ts                  Playwright
docs/operacion.md                        runbook: Vercel, Neon, R2, respaldos, staging
```

`src/mocks/*` queda solo para el seed de desarrollo y staging. `src/config/empresa.ts` deja de usarse en
runtime (Task 12); `src/config/promesa-clausulas.ts` sigue igual.

---

### Task 1: Base del proyecto: CI, entorno y fecha de Bogotá

**Files:**
- Create: `.github/workflows/ci.yml`, `src/env.ts`, `src/lib/fecha.ts`, `src/lib/fecha.test.ts`, `.env.example`
- Modify: `package.json` (scripts `typecheck: "tsc --noEmit"`, `test`, `e2e`, `db:generate`, `db:migrate`, `db:seed`), `vitest.config.ts` (incluir `src/**/*.test.ts`, `pool: "forks"`)

**Interfaces:**
- Produces: `hoyBogota(ahora?: Date): string` (YYYY-MM-DD); `env` (objeto validado con `DATABASE_URL`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`, `TOKEN_INTERNO_SECRET`, `CHROME_PATH?`; las variables de R2 son opcionales cuando `NODE_ENV !== "production"`). `env` se lee de forma diferida (getter) para que las pruebas no exijan variables.

- [ ] **Step 1: Write the failing test** `src/lib/fecha.test.ts`

```ts
it("a las 21:00 en Bogotá (02:00 UTC del día siguiente) sigue siendo el mismo día", () => {
  expect(hoyBogota(new Date("2026-11-19T02:00:00Z"))).toBe("2026-11-18");
});
it("a las 00:30 en Bogotá ya es el día nuevo", () => {
  expect(hoyBogota(new Date("2026-11-19T05:30:00Z"))).toBe("2026-11-19");
});
```

- [ ] **Step 2:** `npx vitest run src/lib/fecha.test.ts`. Expected: FAIL (módulo no existe).
- [ ] **Step 3:** Implementar `hoyBogota` con `Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota" })`, y `src/env.ts` con Zod. CI: `npm ci`, `npm run typecheck`, `npm test`, `npm run build` en Node 22.
- [ ] **Step 4:** `npm run typecheck && npm test`. Expected: 17 pruebas pasan.
- [ ] **Step 5: Commit** `chore: CI, variables de entorno y hoyBogota`

---

### Task 2: Esquema de BD, migraciones y BD de pruebas

**Files:**
- Create: `drizzle.config.ts`, `src/db/schema.ts`, `src/db/index.ts`, `src/db/test.ts`, `src/db/schema.test.ts`, `drizzle/` (generado)

**Interfaces:**
- Produces: `type Db = PgDatabase<PgQueryResultHKT, typeof schema>` (exportado desde `src/db/schema.ts`), `db` (producción, `drizzle-orm/neon-serverless` con `Pool`) y `crearDbPrueba(): Promise<Db>` (PGlite en memoria con todas las migraciones aplicadas).

Tablas (spec §6, solo las de la Entrega 1). Las PK son `uuid` con `defaultRandom()`, y todas las tablas tienen `creado_at timestamptz default now()`:

| Tabla | Columnas clave y restricciones |
|---|---|
| `empresa` | 1 fila: `razon_social, nit, representante_legal, cedula_representante, cedula_representante_expedida, direccion, ciudad_firma, cuenta_recaudo, notaria` |
| `proyecto` | `nombre, nombre_docs, ubicacion, municipio, licencia, matricula_global, cedula_catastral_global, condiciones jsonb` (forma de `CONDICIONES` de `src/config/empresa.ts`), `urbanismo jsonb`, `plano_svg text`, `activo bool` |
| `lote` | `proyecto_id, codigo, manzana, numero, area numeric, frente numeric, fondo numeric, esquinero, precio bigint, linderos jsonb, matricula, nomenclatura, bloqueado`; **unique(proyecto_id, codigo)** |
| `cliente` | campos de `Cliente` en `src/lib/types.ts` + `autorizacion_datos_at timestamptz null`, `acepta_whatsapp/sms/correo bool default false`; unique(documento) |
| `separacion` | `lote_id, cliente_id, asesor_id, fecha, valor, vence, estado` ∈ activa/liberada/convertida; **unique index parcial (lote_id) where estado='activa'** |
| `venta` | `proyecto_id, codigo, cliente_id, asesor_id, fecha, precio, descuento, modelo, gastos_admin, estado` ∈ activa/pagada/anulada, `clave_idempotencia uuid`; unique(codigo), unique(clave_idempotencia) |
| `venta_lote` | `venta_id, lote_id, activa bool`; **unique index parcial (lote_id) where activa** |
| `plan_version` | `venta_id, version int, motivo` ∈ venta/abono_extra/refinanciacion/reverso, `otrosi_numero text null, tasa_mensual, plazo, cuota_fija, fecha_desembolso, monto_base, descripcion, vigente bool, creado_por`; unique(venta_id, version); unique parcial (venta_id) where vigente |
| `cuota` | `plan_version_id, orden int, etiqueta, tipo, n, fecha, interes, capital, abono_extra, valor, saldo`; unique(plan_version_id, etiqueta) |
| `pago` | `venta_id, recibo text, fecha, monto, medio, tipo` ∈ inicial/cuota/abono_extra/gastos_admin/reverso, `origen` ∈ manual/conciliacion/importacion, `estado` ∈ vigente/reversado, `reversa_de uuid null, plan_version_id uuid null` (la versión que creó, si fue abono extra), `clave_idempotencia uuid unique, aplicado_a text, creado_por` |
| `aplicacion` | `pago_id, venta_id, cuota_etiqueta text null, concepto` ∈ mora/interes/capital/abono_extra/gastos_admin, `valor bigint` (negativo en reversos) |
| `consecutivo` | `tipo` PK ∈ recibo/promesa/otrosi, `prefijo, siguiente int, ancho int` |
| `documento` | `tipo` ∈ recibo/promesa/tabla/otrosi, `numero, venta_id, pago_id null, r2_key null, sha256 null, generado_at null, anulado bool` |
| `bitacora` | `usuario_id, accion, entidad, entidad_id, antes jsonb, despues jsonb, at` |

- [ ] **Step 1: Write the failing test** `src/db/schema.test.ts`

```ts
it("no permite dos lotes con el mismo código en un proyecto", async () => {
  const db = await crearDbPrueba();
  const [p] = await db.insert(proyecto).values(proyectoMin).returning();
  await db.insert(lote).values({ ...loteMin, proyectoId: p.id, codigo: "G-07" });
  await expect(db.insert(lote).values({ ...loteMin, proyectoId: p.id, codigo: "G-07" })).rejects.toThrow();
});
it("no permite dos separaciones activas del mismo lote", /* análogo con separacion */);
it("no permite el mismo lote en dos ventas activas", /* análogo con venta_lote.activa */);
```

(`proyectoMin` y `loteMin` son fixtures en `src/db/fixtures.ts`, que también usan las tareas siguientes.)

- [ ] **Step 2:** `npx vitest run src/db`. Expected: FAIL.
- [ ] **Step 3:** Escribir el esquema, ejecutar `npm run db:generate` y hacer `crearDbPrueba` con `drizzle-orm/pglite` + `migrate(db, { migrationsFolder: "drizzle" })`.
- [ ] **Step 4:** `npx vitest run src/db`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(db): esquema de la Entrega 1 y BD de pruebas en PGlite`

---

### Task 3: Puente entre la BD y el motor financiero (puro)

**Files:**
- Create: `src/lib/finance/aplicaciones.ts`, `src/lib/finance/aplicaciones.test.ts`

**Interfaces:**
- Consumes: `Cuota`, `aplicarPago`, `abonoExtra`, `refinanciar`, `tablaAmortizacion` de `src/lib/finance`.
- Produces:
  - `type FilaCuota = Omit<Cuota, "pagado" | "moraPagada">`
  - `type FilaAplicacion = { cuotaEtiqueta: string | null; concepto: "mora" | "interes" | "capital" | "abono_extra" | "gastos_admin"; valor: number }`
  - `armarCuotas(filas: FilaCuota[], aplicaciones: FilaAplicacion[]): Cuota[]`: `pagado` = suma de interes + capital + abono_extra de esa etiqueta; `moraPagada` = suma de mora.
  - `desglosarAplicacion(antes: Cuota[], despues: Cuota[]): FilaAplicacion[]`: por etiqueta, Δmora → `mora`; Δpagado ordinario → `interes` hasta el interés pendiente de `antes` y el resto → `capital`. Se omiten las filas con valor 0.
  - `aFilas(c: Cuota[]): FilaCuota[]`

Las etiquetas identifican la cuota entre versiones ("Inicial 1", "Inicial 1.1", "1", "2"…), porque las iniciales tienen `n = 0`.

- [ ] **Step 1: Write the failing tests**

```ts
const plan = tablaAmortizacion({ monto: 47_000_000, tasaMensual: 0.017, plazo: 72, fechaDesembolso: "2024-10-11" });
it("ida y vuelta: aplicar un pago y re-armar da las mismas cuotas", () => {
  const r = aplicarPago(plan, 2_000_000, "2024-12-11", 0.02);
  const filas = desglosarAplicacion(plan, r.cuotas);
  expect(armarCuotas(aFilas(plan), filas)).toEqual(r.cuotas);
  expect(filas.filter((f) => f.concepto === "interes").reduce((s, f) => s + f.valor, 0)).toBe(r.intereses);
  expect(filas.filter((f) => f.concepto === "capital").reduce((s, f) => s + f.valor, 0)).toBe(r.capital);
});
it("cuota 1 pagada exacta: interés 799.000 y capital 337.707", () => {
  const r = aplicarPago(plan, 1_136_707, "2024-11-11");
  expect(desglosarAplicacion(plan, r.cuotas)).toEqual([
    { cuotaEtiqueta: "1", concepto: "interes", valor: 799_000 },
    { cuotaEtiqueta: "1", concepto: "capital", valor: 337_707 },
  ]);
});
it("aplicaciones negativas (reverso) anulan el pago", () => {
  const r = aplicarPago(plan, 1_500_000, "2024-12-20", 0.02);
  const f = desglosarAplicacion(plan, r.cuotas);
  expect(armarCuotas(aFilas(plan), [...f, ...f.map((x) => ({ ...x, valor: -x.valor }))])).toEqual(plan);
});
it("abono extra: armarCuotas sobre la tabla nueva con la aplicación abono_extra coincide con abonoExtra()", () => {
  const nueva = abonoExtra(plan, 5_000_000, 0.017, 1_136_707);
  const fila = nueva.find((c) => c.abonoExtra > 0)!;
  expect(armarCuotas(aFilas(nueva), [{ cuotaEtiqueta: fila.etiqueta, concepto: "abono_extra", valor: 5_000_000 }])).toEqual(nueva);
});
```

- [ ] **Step 2:** `npx vitest run src/lib/finance/aplicaciones.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implementar. `aFilas` quita `pagado` y `moraPagada`.
- [ ] **Step 4:** `npm test`. Expected: todas pasan, incluidas las 15 originales.
- [ ] **Step 5: Commit** `feat(finance): armar cuotas desde aplicaciones y desglosar pagos`

---

### Task 4: Actor, permisos, bitácora y consecutivos

**Files:**
- Create: `src/modules/comun.ts`, `src/modules/permisos.ts`, `src/modules/comun.test.ts`, `src/modules/permisos.test.ts`

**Interfaces:**
- Produces:
  - `type Rol = "gerencia" | "asesor" | "cartera" | "contabilidad"`; `type Actor = { usuarioId: string; rol: Rol }`; `const SISTEMA: Actor` (render interno, solo lectura).
  - `type Accion = "config.editar" | "usuarios.gestionar" | "lote.editar" | "proyecto.crear" | "cliente.crear" | "separar" | "vender" | "pago.registrar" | "pago.reversar" | "refinanciar" | "bitacora.ver" | "ventas.ver_todas"`.
  - `puede(rol: Rol, accion: Accion): boolean`; `exigir(actor: Actor, accion: Accion): void` (lanza `SinPermiso`).
  - Errores: `class ErrorNegocio extends Error`, `class SinPermiso extends ErrorNegocio`, `class NoEncontrado extends ErrorNegocio`.
  - `conAuditoria<T>(db: Db, actor: Actor, meta: { accion: string; entidad: string }, fn: (tx: Db) => Promise<{ resultado: T; entidadId: string; antes?: unknown; despues?: unknown }>): Promise<T>`: abre la transacción, ejecuta `fn` e inserta en `bitacora`.
  - `siguienteConsecutivo(tx: Db, tipo: "recibo" | "promesa" | "otrosi"): Promise<string>` → `prefijo + número rellenado a ancho` con `UPDATE … SET siguiente = siguiente + 1 RETURNING`.

Matriz (spec §7): gerencia → todo. Asesor → `cliente.crear`, `separar`, `vender`. Cartera → `cliente.crear`, `pago.registrar`, `ventas.ver_todas`. Contabilidad → `ventas.ver_todas`, `bitacora.ver`. "Cartera propone refinanciación" queda fuera de la Entrega 1.

- [ ] **Step 1: Write the failing tests**

```ts
it.each([
  ["asesor", "pago.registrar", false], ["cartera", "pago.registrar", true],
  ["cartera", "pago.reversar", false], ["gerencia", "pago.reversar", true],
  ["contabilidad", "vender", false], ["contabilidad", "bitacora.ver", true],
  ["asesor", "ventas.ver_todas", false],
] as const)("%s %s → %s", (rol, acc, ok) => expect(puede(rol, acc)).toBe(ok));

it("los consecutivos son seguidos y un rollback no consume número", async () => {
  const db = await crearDbPrueba(); await sembrarConsecutivos(db); // recibo: prefijo "RC-", siguiente 2001, ancho 0
  await conAuditoria(db, gerente, { accion: "x", entidad: "x" }, async (tx) => ({ resultado: await siguienteConsecutivo(tx, "recibo"), entidadId: "x" }));
  await expect(conAuditoria(db, gerente, { accion: "x", entidad: "x" }, async (tx) => { await siguienteConsecutivo(tx, "recibo"); throw new Error("falla"); })).rejects.toThrow();
  const r = await conAuditoria(db, gerente, { accion: "x", entidad: "x" }, async (tx) => ({ resultado: await siguienteConsecutivo(tx, "recibo"), entidadId: "x" }));
  expect(r).toBe("RC-2002");
  expect(await db.select().from(bitacora)).toHaveLength(2);
});
```

- [ ] **Step 2:** `npx vitest run src/modules`. Expected: FAIL.
- [ ] **Step 3:** Implementar. `sembrarConsecutivos` va en `src/db/fixtures.ts`.
- [ ] **Step 4:** `npx vitest run src/modules`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(modules): permisos por rol, bitácora transaccional y consecutivos`

---

### Task 5: Catálogo: empresa, proyectos, lotes, clientes

**Files:**
- Create: `src/modules/catalogo.ts`, `src/modules/catalogo.test.ts`

**Interfaces:**
- Consumes: `Db`, `Actor`, `exigir`, `conAuditoria`.
- Produces (todas `(db: Db, actor: Actor, input) => Promise<…>`, con entrada validada por Zod):
  - `editarEmpresa(input: EmpresaInput)`, `editarProyecto(proyectoId, input: ProyectoInput)` (incluye `condiciones`: `tasaMensual`, `plazoMeses`, `gastosAdministrativos`, `arrasPct`, `clausulaPenalPct`, `tasaMoraMensual`, `diasSeparacion`).
  - `crearProyecto(input: ProyectoInput & { planoSvg: string }): Promise<{ id: string; lotesCreados: number }>`: crea un lote por cada `id` de figura (`path|polygon|rect`) que siga el formato `^[A-Z]+-\d+$`, con `manzana`/`numero` sacados del código y precio 0.
  - `reemplazarPlano(proyectoId, svg)`: guarda el SVG y crea los lotes nuevos; los existentes no se tocan.
  - `editarLote(proyectoId, codigo, cambios: Partial<Pick<Lote, "precio"|"area"|"frente"|"fondo"|"esquinero"|"linderos"|"matricula"|"nomenclatura"|"bloqueado">>)`.
  - `crearCliente(input: Omit<Cliente, "id">): Promise<{ id: string }>`: el documento es único y un duplicado lanza `ErrorNegocio("Ya existe un cliente con ese documento")`.

- [ ] **Step 1: Write the failing tests**: `crearProyecto` con un SVG de 3 figuras (`G-01`, `G-02`, `calle`) crea 2 lotes; asesor `editarLote` → `SinPermiso`; `editarLote` precio queda guardado y en bitácora con `antes.precio`/`despues.precio`; `crearCliente` duplicado → error con el mensaje exacto.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implementar. El parseo del SVG es con regex sobre los atributos `id` (sin DOM en el servidor).
- [ ] **Step 4:** Run → PASS.
- [ ] **Step 5: Commit** `feat(catalogo): empresa, proyectos, lotes y clientes`

---

### Task 6: Separaciones

**Files:**
- Modify: `src/modules/catalogo.ts`, `src/modules/catalogo.test.ts`

**Interfaces:**
- Produces: `separarLote(db, actor, { proyectoId, codigo, clienteId, valor, hoy })` (vence = `addDays(hoy, condiciones.diasSeparacion)`); `liberarSeparacion(db, actor, { proyectoId, codigo })`.
- Reglas: no se puede separar un lote `bloqueado`, con separación activa o en una venta activa (`ErrorNegocio("El lote X ya está separado|vendido|bloqueado")`). Un asesor solo libera las separaciones propias; gerencia libera cualquiera.

- [ ] **Step 1: Write the failing tests**: separar dos veces el mismo lote con dos asesores → la segunda lanza "ya está separado" (Review Focus 3); separar uno vendido → "ya está vendido"; el asesor B no libera la del asesor A → `SinPermiso`.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implementar; si se viola el índice parcial, traducir el error de Postgres al mismo `ErrorNegocio`. **Step 4:** Run → PASS.
- [ ] **Step 5: Commit** `feat(catalogo): separaciones con validación de disponibilidad`

---

### Task 7: Crear venta (promesa)

**Files:**
- Create: `src/modules/ventas.ts`, `src/modules/ventas.test.ts`, `src/modules/plan.ts` (helpers compartidos con la Task 8)

**Interfaces:**
- Consumes: `construirPlan` (moverlo de `src/lib/store.tsx` a `src/lib/finance/construir-plan.ts` sin cambiar su firma; `store.tsx` lo re-exporta), `aplicarPago`, `desglosarAplicacion`, `siguienteConsecutivo`.
- Produces:
  - `crearVenta(db, actor, input: NuevaVentaInput & { proyectoId: string; hoy: string; claveIdempotencia: string }): Promise<{ ventaId: string; codigo: string }>`. `NuevaVentaInput` es el de `store.tsx` y se mueve a `src/lib/types.ts`.
  - En `src/modules/plan.ts`: `planVigente(tx, ventaId): Promise<{ version: PlanVersionRow; filas: FilaCuota[] }>`, `cuotasVenta(tx, ventaId): Promise<Cuota[]>` (= `armarCuotas` del plan vigente + aplicaciones), `crearVersion(tx, ventaId, datos, cuotas: Cuota[]): Promise<string>` (marca la anterior `vigente=false`).
- Comportamiento (mismo que `reducer` → `"crearVenta"` del prototipo): código `siguienteConsecutivo("promesa")` (prefijo `PCV-`, ancho 4); plan versión 1 con motivo `venta`; `venta_lote` activa; separación del lote → `convertida`; si `gastosAdmin > 0`, pago `gastos_admin` con recibo y aplicación sin cuota; si la Inicial 1 vence `<= hoy`, pago `inicial` aplicado con `aplicarPago` + `desglosarAplicacion`; `documento` de tipo promesa y uno de tipo recibo por cada pago. El asesor de la venta es `actor.usuarioId`.

- [ ] **Step 1: Write the failing tests**

```ts
it("venta a crédito: 62M, inicial 15M, 1,7 %, 72 meses → cuota 1.136.707 y 72 cuotas", async () => {
  const { ventaId, codigo } = await crearVenta(db, asesor, { ...ventaR16, hoy: "2024-10-11", claveIdempotencia: uuid() });
  expect(codigo).toBe("PCV-0001");
  const c = await cuotasVenta(db, ventaId);
  expect(c.filter((x) => x.tipo === "cuota")).toHaveLength(72);
  expect(c.find((x) => x.etiqueta === "1")!.valor).toBe(1_136_707);
  expect(c.find((x) => x.etiqueta === "Inicial 1")!.pagado).toBe(15_000_000);
});
it("rechaza vender un lote que otro cliente tiene separado", /* Review Focus 3 */);
it("rechaza vender un lote ya vendido", /* Review Focus 3 */);
it("la misma claveIdempotencia no crea dos ventas", /* devuelve la venta existente */);
it("un rol contabilidad no puede vender → SinPermiso");
```

- [ ] **Step 2:** Run → FAIL. **Step 3:** Implementar. Idempotencia: si ya existe una venta con esa `clave_idempotencia`, se devuelve esa venta. **Step 4:** Run → PASS.
- [ ] **Step 5: Commit** `feat(ventas): crear promesa con plan versionado, iniciales y recibos`

---

### Task 8: Pagos: registrar, abono extra y reverso

**Files:**
- Create: `src/modules/pagos.ts`, `src/modules/pagos.test.ts`

**Interfaces:**
- Consumes: `cuotasVenta`, `planVigente`, `crearVersion`, `aplicarPago`, `abonoExtra`, `desglosarAplicacion`, `resumen`.
- Produces:
  - `registrarPago(db, actor, { ventaId, monto, fecha, medio, hoy, claveIdempotencia }): Promise<{ pagoId: string; recibo: string }>`. Usa la tasa de mora de `proyecto.condiciones` y la `fecha` del pago como "hoy" del motor. `tipo` y `aplicadoA` se calculan como en el reducer del prototipo.
  - `registrarAbonoExtra(db, actor, { ventaId, monto, fecha, medio, hoy, claveIdempotencia })`: crea una versión del plan con motivo `abono_extra` (descripción con el mismo texto del prototipo), un pago `abono_extra` con `plan_version_id` y una aplicación `abono_extra` en la etiqueta de la fila afectada.
  - `reversarPago(db, actor, { pagoId, motivo })`: pago `reverso` con `reversa_de`, aplicaciones negativas iguales a las originales, original → `reversado`, `documento` del recibo → `anulado=true`. Si es un abono extra, solo se permite cuando su `plan_version_id` sigue vigente, y en ese caso se crea una versión motivo `reverso` con las cuotas de la versión anterior. Si no, `ErrorNegocio("Este abono extra ya tiene cambios posteriores al plan; corríjalo con una refinanciación")`.
- Reglas: `fecha > hoy` → `ErrorNegocio("La fecha del pago no puede ser futura")`; `monto <= 0` → error; si `aplicarPago` deja `sobrante > 0` → `ErrorNegocio("El pago supera lo que se debe ($X). Registre el excedente como abono extra.")` sin escribir nada; una `claveIdempotencia` repetida devuelve el pago existente; no se puede reversar un pago ya reversado ni un reverso.

- [ ] **Step 1: Write the failing tests**

```ts
it("pago con mora: aplica mora → intereses → capital y emite RC consecutivo", /* venta con cuota 1 vencida hace 30 días, tasaMora 0.02 */);
it("doble clic: misma clave → un solo pago y un solo recibo", async () => { // Review Focus 1
  const k = uuid();
  const a = await registrarPago(db, cartera, { ...p, claveIdempotencia: k });
  const b = await registrarPago(db, cartera, { ...p, claveIdempotencia: k });
  expect(b).toEqual(a);
  expect(await db.select().from(pago).where(eq(pago.ventaId, ventaId))).toHaveLength(pagosAntes + 1);
});
it("pago mayor que el saldo total → error y no escribe nada", /* Review Focus 2: contar pagos y consecutivo antes/después */);
it("fecha futura → error", /* Review Focus 5 */);
it("reversar deja el resumen igual que antes del pago aunque haya un pago posterior", async () => {
  // resumen antes de A; registrar A, luego B; reversar A; resumen == resumen(antes con solo B aplicado sobre las mismas cuotas)
  // verifica: totalPagado = B.monto; recibo de A marcado anulado
});
it("abono extra 5.000.000 acorta el plazo y mantiene la cuota", /* plan.length baja; cuota de la fila siguiente = cuotaFija */);
it("reversar abono extra vigente restaura el plan anterior; con versión posterior → error");
it("asesor no puede registrar pagos; cartera no puede reversar");
```

- [ ] **Step 2:** Run → FAIL. **Step 3:** Implementar. **Step 4:** Run → PASS.
- [ ] **Step 5: Commit** `feat(pagos): pagos idempotentes, abono extra versionado y reverso`

---

### Task 9: Refinanciación (otrosí)

**Files:**
- Modify: `src/modules/ventas.ts`, `src/modules/ventas.test.ts`

**Interfaces:**
- Produces: `refinanciarVenta(db, actor, { ventaId, input: RefinanciacionInput }): Promise<{ otrosi: string }>`. Llama a `refinanciar()` del motor sobre `cuotasVenta` y crea una versión motivo `refinanciacion` con `otrosi_numero = siguienteConsecutivo("otrosi")` (prefijo `OT-`, ancho 3) y la descripción del prototipo. Actualiza `tasa_mensual`, `cuota_fija` y `plazo` de la versión, y crea un `documento` de tipo otrosi.

- [ ] **Step 1: Write the failing tests**: refinanciar con 2 cuotas vencidas, 0,015 y 48 meses, capitalizando → la base es igual a `refinanciar(...).base` del motor, las cuotas cerradas no cambian y el número es `OT-001`; las versiones 1 y 2 existen y solo la 2 está vigente; cartera → `SinPermiso`.
- [ ] **Step 2–4:** FAIL → implementar → PASS.
- [ ] **Step 5: Commit** `feat(ventas): refinanciación por otrosí con versión del plan`

---

### Task 10: Snapshot de lectura para la UI

**Files:**
- Create: `src/modules/lectura.ts`, `src/modules/lectura.test.ts`
- Modify: `src/lib/types.ts`

**Interfaces:**
- Produces:
  - En `types.ts`: `Pago` gana `estado: "vigente" | "reversado"`, `reversaDe?: string` y `documentoId?: string`; nuevo `type Usuario = { id: string; nombre: string; rol: Rol }`; nuevo `type Datos = { hoy: string; usuario: Usuario; empresa: Empresa; proyecto: Proyecto; proyectos: { id: string; nombre: string }[]; condiciones: Condiciones; urbanismo: Urbanismo; planoSvg: string; lotes: Lote[]; clientes: Cliente[]; ventas: Venta[]; separaciones: Separacion[] }`. `Empresa`, `Proyecto`, `Condiciones` y `Urbanismo` tienen la forma de los objetos de `src/config/empresa.ts`.
  - `cargarDatos(db, actor, proyectoId, hoy): Promise<Datos>`. `Lote.id` = código (las rutas `/lotes/G-07/ficha` no cambian), `Venta.id` = uuid, `iniciales`/`plan` desde `cuotasVenta`, `eventos` desde las versiones (la versión N-1 es el `planAnterior` de la N) y `pagos` incluye reversos. Un asesor solo recibe sus ventas y los clientes de ellas o los que creó.
  - `cargarVenta(db, actor, ventaId): Promise<Venta>`: lanza `NoEncontrado` si la venta no existe o el asesor no es el dueño.

- [ ] **Step 1: Write the failing tests**: con 2 ventas de asesores distintos, `cargarDatos` del asesor A trae 1 venta y gerencia trae 2; `cargarVenta(asesorA, ventaDeB)` → `NoEncontrado` (Review Focus 4); `resumen(cuotasDe(venta))` del snapshot es igual a `resumen(await cuotasVenta(...))`; después de un abono extra, `eventos` tiene 2 entradas y la segunda tiene `planAnterior` con 72 cuotas.
- [ ] **Step 2–4:** FAIL → implementar → PASS.
- [ ] **Step 5: Commit** `feat(lectura): snapshot por proyecto y rol para la UI`

---

### Task 11: Autenticación, sesión y administración de usuarios

**Files:**
- Create: `src/server/auth.ts`, `src/db/auth-schema.ts`, `src/app/api/auth/[...all]/route.ts`, `src/server/sesion.ts`, `src/middleware.ts`, `src/app/(auth)/ingresar/page.tsx`, `src/modules/usuarios.ts`, `src/modules/usuarios.test.ts`, `src/app/(app)/config/usuarios/page.tsx`

**Interfaces:**
- Produces:
  - `auth`: Better Auth con `drizzleAdapter(db, { provider: "pg" })`, `emailAndPassword: { enabled: true, disableSignUp: true }` y el plugin `admin` (roles `gerencia|asesor|cartera|contabilidad`, `adminRoles: ["gerencia"]`, `defaultRole: "asesor"`). Sesión de 12 h.
  - `actorActual(): Promise<Actor>` (redirige a `/ingresar` si no hay sesión o el usuario está bloqueado) y `proyectoActual(actor): Promise<string>` (cookie `proyecto` o el primer proyecto activo).
  - `crearUsuario(db, actor, { nombre, email, rol, clave })`, `cambiarRol(...)`, `desactivarUsuario(...)`: exigen `usuarios.gestionar`, quedan en bitácora y la gerencia no puede desactivarse a sí misma.
  - `middleware`: todo lo que no sea `/ingresar`, `/api/auth/*` o `/_next/*` sin cookie de sesión → `/ingresar`. Además se acepta `?t=<token interno>` (Task 14).
- Pantalla de ingreso con el estilo del prototipo (logo de Gemma, `inputCls`, `Button`).

- [ ] **Step 1: Write the failing tests** (`usuarios.test.ts`, contra PGlite): asesor `crearUsuario` → `SinPermiso`; gerencia `desactivarUsuario(sí misma)` → `ErrorNegocio`; `crearUsuario` deja una fila en bitácora sin la clave en `despues`.
- [ ] **Step 2–4:** FAIL → implementar → PASS. Generar `auth-schema.ts` con `npx @better-auth/cli generate` y crear la migración.
- [ ] **Step 5: Commit** `feat(auth): ingreso, roles y administración de usuarios`

---

### Task 12: Pantallas sobre la BD

**Files:**
- Modify: `src/lib/store.tsx`, `src/app/layout.tsx`, `src/app/(app)/layout.tsx`, `src/app/page.tsx` (→ `redirect("/inicio")`), `src/components/Shell.tsx` (selector de proyecto, nombre/rol del usuario, salir, enlaces a Config según el rol), `src/components/docs.tsx`, `src/components/NuevoClienteModal.tsx`, todas las páginas de `src/app/(app)/**` que importan `HOY`, `CONDICIONES`, `PROYECTO`, `EMPRESA`, `URBANISMO` o `planoSvg`, y `src/app/(app)/ventas/[id]/page.tsx` (botón Reversar y estado ANULADO), `src/app/(app)/ventas/[id]/recibo/[pagoId]/page.tsx` (marca ANULADO)
- Create: `src/server/acciones.ts`
- Delete: `src/config/empresa.ts` (`DEMO_PUBLICA` y `ocultarSensibles` se van), la landing de `src/app/page.tsx`

**Interfaces:**
- Consumes: `cargarDatos`, todos los módulos de las Tasks 5–9, `actorActual`, `proyectoActual`, `hoyBogota`.
- Produces:
  - `src/server/acciones.ts` ("use server"): `ejecutar(accion: AccionUI): Promise<{ ok: true; id?: string } | { ok: false; error: string }>`, donde `AccionUI` (exportada desde `src/lib/store.tsx`; no confundir con `Accion` de permisos) es la unión del reducer actual más `{ type: "reversar"; pagoId; motivo }` y `{ type: "cambiarProyecto"; proyectoId }`. Cada acción del cliente lleva `claveIdempotencia` (`crypto.randomUUID()` generado al abrir el formulario). `ErrorNegocio` → `{ ok:false, error: mensaje }`; cualquier otro error → `"No se pudo completar la operación"` y se registra en el log.
  - `StoreProvider({ datos }: { datos: Datos })`: `useStore()` mantiene la misma API más `hoy`, `empresa`, `proyecto`, `condiciones`, `urbanismo`, `planoSvg`, `usuario`, `puede(accion)`, y `dispatch(a)` pasa a ser `async`: llama `ejecutar`, `router.refresh()` y devuelve el resultado para que el formulario muestre el error. Mientras corre, los botones de enviar quedan deshabilitados.
  - `(app)/layout.tsx` (Server Component): `actorActual` → `cargarDatos` → `<StoreProvider datos>`.
  - Las rutas `/ventas/[id]/*` de una venta ajena o inexistente → `notFound()`.

- [ ] **Step 1:** Escribir `e2e/flujo-venta.spec.ts` (Playwright, contra `npm run dev` con la BD de desarrollo sembrada): ingresar como asesor → separar G-07 → nueva venta 62M/15M/1,7 %/72 → ver la tabla con cuota `$1.136.707` → salir; ingresar como cartera → registrar un pago de `$1.136.707` → el recibo muestra el valor en letras (`numeroALetras(1_136_707)`) y un número `RC-` → ingresar como gerencia → reversar → el recibo muestra "ANULADO"; ingresar como asesor B → la URL de esa venta da 404.
- [ ] **Step 2:** `npm run e2e`. Expected: FAIL.
- [ ] **Step 3:** Hacer la migración pantalla por pantalla. Cambiar `HOY` → `s.hoy`, `CONDICIONES` → `s.condiciones`, `PROYECTO` → `s.proyecto`, `EMPRESA` → `s.empresa`, `URBANISMO` → `s.urbanismo`, `planoSvg()` → `s.planoSvg`. "Cargar plano SVG" en `/mapa` pasa a llamar `reemplazarPlano` (solo gerencia). Los botones que el rol no permite se ocultan con `s.puede(...)`.
- [ ] **Step 4:** `npm run typecheck && npm test && npm run build && npm run e2e`. Expected: todo pasa.
- [ ] **Step 5: Commit** `feat(ui): pantallas del prototipo sobre la BD con roles y proyectos`

---

### Task 13: Configuración y bitácora

**Files:**
- Create: `src/app/(app)/config/empresa/page.tsx`, `src/app/(app)/config/proyecto/page.tsx` (datos del proyecto, condiciones y tasa de mora, crear proyecto con SVG), `src/app/(app)/config/bitacora/page.tsx`, `src/app/(app)/lotes/[id]/editar/page.tsx`
- Modify: `src/server/acciones.ts` (acciones `editarEmpresa`, `editarProyecto`, `crearProyecto`, `editarLote`), `src/modules/lectura.ts` (`cargarBitacora(db, actor, { desde, hasta, usuarioId?, entidad?, pagina })` paginada de a 50, exige `bitacora.ver`), `e2e/flujo-venta.spec.ts`

- [ ] **Step 1:** Agregar al e2e: gerencia cambia la tasa de mora de 2 % a 2,1 % → la bitácora muestra "editarProyecto" con antes 0.02 y después 0.021; asesor abre `/config/bitacora` → 404.
- [ ] **Step 2–4:** FAIL → implementar (formularios con el estilo de `ui.tsx`) → PASS (`npm run e2e`).
- [ ] **Step 5: Commit** `feat(config): empresa, proyectos, edición de lotes y bitácora`

---

### Task 14: PDFs con consecutivo guardados

**Files:**
- Create: `src/server/almacen.ts`, `src/server/almacen.test.ts`, `src/server/token-interno.ts`, `src/server/token-interno.test.ts`, `src/server/pdf.ts`, `src/modules/documentos.ts`, `src/app/api/documentos/[id]/route.ts`
- Modify: `src/server/acciones.ts` (después de crear venta/pago/otrosí: `after(() => generarPdf(...))`), las páginas de documentos (botón "Descargar PDF" junto a "Imprimir"), `src/middleware.ts`, `next.config.mjs` (`serverExternalPackages: ["@sparticuz/chromium", "puppeteer-core"]`)

**Interfaces:**
- Produces:
  - `interface Almacen { put(key: string, data: Uint8Array, tipo: string): Promise<void>; get(key: string): Promise<Uint8Array | null> }`; `almacen()` → R2 (`S3Client` con endpoint `https://<account>.r2.cloudflarestorage.com`) si está `R2_BUCKET`, o disco `.almacen/` en desarrollo (agregarlo a `.gitignore`).
  - `firmarToken(ruta: string, ttlSeg = 60): string` / `verificarToken(token: string, ruta: string): boolean` con HMAC-SHA256 y `TOKEN_INTERNO_SECRET`. Con un token válido, el middleware y `actorActual` dan `SISTEMA` (solo lectura) para esa ruta.
  - `renderizarPdf(url: string): Promise<Uint8Array>`: en Vercel usa `@sparticuz/chromium`, en local `CHROME_PATH`. Formato carta, `printBackground: true`, espera `networkidle0`.
  - `generarPdf(db, documentoId): Promise<void>`: si ya tiene `r2_key` no hace nada. Si no, renderiza la ruta del documento con el token, guarda en `documentos/<tipo>/<numero>.pdf` y registra `sha256` y `generado_at`.
  - `GET /api/documentos/[id]`: verifica que el actor pueda ver la venta, llama `generarPdf` si falta y devuelve el PDF guardado (`Content-Disposition: inline; filename="<numero>.pdf"`).

- [ ] **Step 1: Write the failing tests**: almacén en disco put/get ida y vuelta; `verificarToken` rechaza otra ruta, un token vencido (con reloj simulado) y una firma alterada.
- [ ] **Step 2–4:** FAIL → implementar → PASS. Verificación manual: registrar un pago en dev, abrir `/api/documentos/<id>` dos veces y comprobar que el `sha256` del archivo descargado no cambia.
- [ ] **Step 5: Commit** `feat(documentos): PDFs con consecutivo guardados en R2`

---

### Task 15: Seed, respaldos, despliegue y staging

**Files:**
- Create: `src/db/seed.ts`, `.github/workflows/respaldo.yml`, `docs/operacion.md`
- Modify: `README.md` (cómo correr con BD, variables y comandos)

**Interfaces:**
- `npm run db:seed -- --modo=produccion --gerente=<email>` crea la empresa (datos que hoy están en `src/config/empresa.ts`), el proyecto Alejandría (plano de `src/mocks/plano.ts`, condiciones de `CONDICIONES`), los consecutivos (recibo `RC-` desde el número que indique Gemma, por defecto 1; promesa `PCV-` ancho 4; otrosí `OT-` ancho 3) y un usuario gerencia con clave temporal impresa una vez. `--modo=demo` agrega los lotes, clientes y ventas de `src/mocks/data.ts` pasando por los módulos, y un usuario por rol. Es idempotente: si la empresa ya existe, no hace nada.
- `respaldo.yml`: cron `0 7 * * *` (02:00 Bogotá). Hace `pg_dump` con `postgresql-client-17` sobre `DATABASE_URL_DIRECT`, lo cifra con `gpg --symmetric` usando `RESPALDO_CLAVE` y lo sube a R2 `respaldos/AAAA-MM-DD.sql.gpg` con `aws s3 cp --endpoint-url`. Una regla de ciclo de vida del bucket borra a los 30 días (documentado en `docs/operacion.md`).
- `docs/operacion.md`: crear el proyecto en Vercel, conectar la integración de Neon (preview → rama por PR), el ambiente `staging` (rama Neon `staging`, sembrada con `--modo=demo`), las variables por ambiente, el bucket R2 con su regla de 30 días, la restauración (PITR de Neon y desde el dump) y un checklist de salida a producción.

- [ ] **Step 1:** Ejecutar `npm run db:migrate && npm run db:seed -- --modo=demo` contra una BD local o una rama de Neon. Expected: termina sin errores, y repetirlo no duplica nada (contar filas de `empresa` = 1).
- [ ] **Step 2:** `npm run e2e` contra esa BD. Expected: PASS.
- [ ] **Step 3:** Disparar `respaldo.yml` a mano (`workflow_dispatch`) en el repo remoto. Expected: el objeto aparece en R2. Restaurarlo en una rama de Neon nueva con `gpg -d | psql` → mismo conteo de `venta` y `pago`.
- [ ] **Step 4:** Desplegar en staging según `docs/operacion.md` y repetir el flujo del e2e a mano en la URL de staging.
- [ ] **Step 5: Commit** `chore: seed, respaldos nocturnos y runbook de operación`

---

## Fuera de esta entrega (spec §10)

Tasa de mora mensual en tabla, separaciones automáticas, recordatorios, envío de PDFs al cliente y conciliación (Entrega 2). Importación desde Excel, editor de plano y DXF, reportes completos y API v1 (Entrega 3).
