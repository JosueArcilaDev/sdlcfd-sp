# Etapas, lote seleccionado en negro y promesa firmada — Plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Etapas por proyecto con selector en el menú que filtra mapa, lotes, simulador y nueva venta; lote seleccionado en negro; casilla "Promesa firmada" con fecha visible en clientes en mora y ventas.

**Architecture:** Tabla `etapa` y `lote.etapa_id` (nulo = sin etapa); módulo `src/modules/etapas.ts` con las mutaciones auditadas; la etapa elegida vive en la cookie `etapa`, se valida en `cargarDatos` y llega a la UI en `Datos.etapaSeleccionada`; el filtrado es en el cliente con `loteEnEtapa`. Promesa firmada = columna `venta.promesa_firmada_el` (fecha nula) con `marcarPromesaFirmada` en `src/modules/ventas.ts`.

**Tech Stack:** Next.js 15 App Router, React 19, Drizzle 0.45 + drizzle-kit 0.31, PGlite en pruebas, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-21-etapas-promesa-firmada-design.md`

## Global Constraints

- Mutaciones: función de módulo `(db, actor, …)` que llama `exigir(actor, permiso)` y envuelve en `conAuditoria(db, actor, { accion, entidad }, …)`; errores de usuario con `ErrorNegocio` / `NoEncontrado` / `SinPermiso` (mensajes en español, se muestran tal cual).
- La UI llama al servidor solo con `AccionUI` → `ejecutar()` en `src/server/acciones.ts`; nunca `router.refresh()` después.
- Migraciones con `npx drizzle-kit generate --name <nombre>`; los SQL a mano (UPDATE de datos) se agregan al final del archivo generado.
- Gestión de etapas y asignación: permiso `config.editar` (solo gerencia). Editar etapa de un lote: `lote.editar`.
- Marcar promesa firmada: permiso nuevo `promesa.firmada` para gerencia y cartera.
- Ventas, cartera, "Clientes en mora" e inicio NO se filtran por la etapa del menú.
- Fecha de firma: no anterior a la fecha de la venta y no futura (≤ hoy Bogotá).
- Ventas existentes migran firmadas con su fecha; ventas nuevas nacen sin firmar.
- Valores de selección: `""` = Todas, `"sin"` = Sin etapa, si no, el uuid de la etapa.
- Antes de cada commit: `npm run typecheck` y `npx vitest run` en verde.

## Review Focus

1. Cookie `etapa` que apunta a una etapa eliminada o de otro proyecto → se trata como "Todas" (test en Task 2).
2. Cambiar de proyecto con una etapa elegida → el nuevo proyecto abre en "Todas" (test en Task 2).
3. `editarLote` con `etapaId` de otro proyecto → `NoEncontrado("Etapa no encontrada")` (test en Task 1).
4. Fecha de firma igual a la fecha de la venta o igual a hoy → se acepta; un día antes / un día después → error (test en Task 6).
5. Texto del plano cuyo centro cae fuera de cualquier lote oculto (calles, manzanas) → sigue visible (test en Task 5).

---

### Task 1: Etapas en la base de datos y módulo de etapas

**Files:**
- Modify: `src/db/schema.ts` (tabla `etapa`, columna `lote.etapaId`)
- Create: `drizzle/0004_etapas.sql` (generado)
- Create: `src/modules/etapas.ts`
- Create: `src/modules/etapas.test.ts`
- Modify: `src/modules/catalogo.ts` (`CambiosLote` + validación de `etapaId`), `src/modules/catalogo.test.ts`

**Interfaces:**
- Produces (schema): `etapa = pgTable("etapa", { id, proyectoId: uuid → proyecto.id notNull, nombre: text notNull, orden: integer notNull, creadoAt })`, único `etapa_proyecto_nombre_uq` (proyectoId, nombre). `lote.etapaId: uuid().references(() => etapa.id)` nulo.
- Produces (`src/modules/etapas.ts`):
  - `crearEtapa(db: Db, actor: Actor, proyectoId: string, nombre: string): Promise<{ id: string }>` — `orden` = máximo + 1 (primera = 1).
  - `renombrarEtapa(db, actor, proyectoId: string, etapaId: string, nombre: string): Promise<void>`
  - `moverEtapa(db, actor, proyectoId: string, etapaId: string, direccion: "subir" | "bajar"): Promise<void>` — intercambia `orden` con la vecina; en el borde no hace nada.
  - `eliminarEtapa(db, actor, proyectoId: string, etapaId: string): Promise<void>`
  - `asignarManzana(db, actor, proyectoId: string, manzana: string, etapaId: string | null): Promise<{ lotes: number }>`
  - Todas: `exigir(actor, "config.editar")`, `conAuditoria` con `entidad: "etapa"` (asignarManzana: `entidad: "lote"`), `nombre` con `trim()` y no vacío ("El nombre es obligatorio").
- Produces (`catalogo.ts`): `CambiosLote` incluye `etapaId?: string | null`.

- [ ] **Step 1: Escribir las pruebas que fallan en `src/modules/etapas.test.ts`**

Usar `crearDbPrueba`, `gerente`, `proyectoMin` y un SVG con `G-01, G-02, H-01` (como `conProyecto()` de `catalogo.test.ts`). Casos:
- `crearEtapa asigna orden consecutivo`: crear "Etapa 1" y "Etapa 2" → `orden` 1 y 2.
- `nombre repetido en el mismo proyecto` → rechaza con `ErrorNegocio` "Ya existe una etapa con ese nombre"; el mismo nombre en otro proyecto sí se permite.
- `asesor y cartera no pueden crear etapas` → `SinPermiso`.
- `moverEtapa intercambia el orden`: "subir" la 2 → órdenes (2,1); "subir" la primera → sin cambios.
- `asignarManzana pone la etapa a todos los lotes de la manzana` → `{ lotes: 2 }` para G, `H-01` sigue con `etapaId` null; con `etapaId: null` los devuelve a sin etapa.
- `asignarManzana de una manzana sin lotes` → `ErrorNegocio` "La manzana Z no tiene lotes".
- `eliminarEtapa con lotes` → `ErrorNegocio` "La etapa tiene 2 lotes; reasígnalos antes de eliminarla"; sin lotes → la borra.
- `etapa de otro proyecto` en renombrar/mover/eliminar/asignar → `NoEncontrado` "Etapa no encontrada".
- `cada mutación deja fila en bitácora` (acción `crearEtapa`, entidad `etapa`).

En `catalogo.test.ts`:
- `editarLote cambia la etapa y la audita` (antes `etapaId: null`, después el id).
- `editarLote con etapa de otro proyecto` → `NoEncontrado` "Etapa no encontrada".

- [ ] **Step 2: Correr y ver que fallan**

Run: `npx vitest run src/modules/etapas.test.ts src/modules/catalogo.test.ts`
Expected: FAIL (no existe `./etapas` / `etapaId`).

- [ ] **Step 3: Esquema y migración**

Agregar `etapa` y `lote.etapaId` en `src/db/schema.ts` (la tabla `etapa` va antes de `lote`). Run: `npx drizzle-kit generate --name etapas` → crea `drizzle/0004_etapas.sql`. Sin SQL a mano.

- [ ] **Step 4: Implementar `src/modules/etapas.ts` y la validación en `editarLote`**

Duplicado de nombre: atrapar `esViolacionUnica(e)` y lanzar el `ErrorNegocio`. En `editarLote`, si `datos.etapaId` es string, comprobar que la etapa existe con ese `proyectoId` antes de actualizar.

- [ ] **Step 5: Correr y ver que pasan**

Run: `npx vitest run` y `npm run typecheck`
Expected: todo PASS.

- [ ] **Step 6: Commit**

```bash
git add src/db/schema.ts drizzle src/modules/etapas.ts src/modules/etapas.test.ts src/modules/catalogo.ts src/modules/catalogo.test.ts
git commit -m "feat(etapas): tabla de etapas, asignación por manzana y etapa del lote"
```

---

### Task 2: Etapas en la lectura, la sesión y las acciones de la UI

**Files:**
- Create: `src/lib/etapas.ts`, `src/lib/etapas.test.ts`
- Modify: `src/lib/types.ts`, `src/modules/lectura.ts`, `src/modules/lectura.test.ts`, `src/server/sesion.ts`, `src/server/acciones.ts`, `src/lib/store.tsx`, `src/app/(app)/layout.tsx`

**Interfaces:**
- Consumes: funciones de Task 1.
- Produces:
  - `src/lib/etapas.ts`: `export const TODAS = ""; export const SIN_ETAPA = "sin"; export function loteEnEtapa(l: { etapaId: string | null }, sel: string): boolean` (`TODAS` → true; `SIN_ETAPA` → `etapaId === null`; si no, igualdad).
  - `types.ts`: `Lote.etapaId: string | null`; `export type Etapa = { id: string; nombre: string; orden: number; lotes: number }`; `Datos.etapas: Etapa[]` (ordenadas por `orden`); `Datos.etapaSeleccionada: string`.
  - `cargarDatos(db, actor, proyectoId, hoy, etapaPedida = TODAS)`: `etapaSeleccionada` = `etapaPedida` si es una etapa del proyecto, `SIN_ETAPA` si se pidió y hay lotes sin etapa, si no `TODAS`.
  - `sesion.ts`: `etapaActual(): Promise<string>` (valor crudo de la cookie `etapa`, o `""`).
  - `AccionUI` nuevas: `{ type: "cambiarEtapa"; etapaId: string }`, `{ type: "crearEtapa"; nombre: string }`, `{ type: "renombrarEtapa"; etapaId: string; nombre: string }`, `{ type: "moverEtapa"; etapaId: string; direccion: "subir" | "bajar" }`, `{ type: "eliminarEtapa"; etapaId: string }`, `{ type: "asignarManzana"; manzana: string; etapaId: string | null }`.
  - `cambiarEtapa` escribe la cookie `etapa` (mismas opciones que `proyecto`) sin validar; `cambiarProyecto` además borra la cookie `etapa`.
  - Store: `useStore()` expone `enEtapa: (l: Lote) => boolean` y `lotesEtapa: Lote[]` (lotes filtrados por `etapaSeleccionada`).

- [ ] **Step 1: Pruebas que fallan**

`src/lib/etapas.test.ts`: `loteEnEtapa` para `TODAS`, `SIN_ETAPA` (null → true, id → false) y un id.
`src/modules/lectura.test.ts` (nuevo `describe("etapas")`):
- `trae las etapas ordenadas con su número de lotes y la etapa de cada lote`.
- `etapa pedida válida → etapaSeleccionada = id`.
- `etapa pedida eliminada o de otro proyecto → TODAS`.
- `SIN_ETAPA pedida sin lotes sin etapa → TODAS`; con lotes sin etapa → `SIN_ETAPA`.

- [ ] **Step 2: Correr y ver que fallan**

Run: `npx vitest run src/lib/etapas.test.ts src/modules/lectura.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implementar tipos, `cargarDatos`, `etapaActual`, acciones y store**

El layout pasa `await etapaActual()` a `cargarDatos`. En `aplicar()` cada nueva acción llama a su función de Task 1 con el `proyectoId` activo.

- [ ] **Step 4: Correr y ver que pasan**

Run: `npx vitest run` y `npm run typecheck`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib src/modules/lectura.ts src/modules/lectura.test.ts src/server src/app/(app)/layout.tsx
git commit -m "feat(etapas): etapa elegida en cookie, datos de etapas y acciones de la UI"
```

---

### Task 3: Configurar etapas y asignarlas a los lotes (UI)

**Files:**
- Create: `src/app/(app)/config/proyecto/Etapas.tsx`
- Modify: `src/app/(app)/config/proyecto/page.tsx`, `src/app/(app)/lotes/[id]/editar/FormLote.tsx`, `src/app/(app)/lotes/[id]/editar/page.tsx`, `src/app/(app)/lotes/page.tsx`
- Test: `e2e/etapas.spec.ts` (se completa en Task 5)

**Interfaces:**
- Consumes: `AccionUI` de etapas, `Datos.etapas`, `Lote.etapaId`.

Contenido:
- `Etapas.tsx` (card "Etapas" en Configuración → Proyecto, visible con `puede("config.editar")`): lista por orden con nombre, "N lotes", botones ↑ ↓ "Renombrar" "Eliminar" (confirmación); campo "Nueva etapa" + "Agregar"; bloque "Asignar manzana": select de manzanas del proyecto, select de etapa (incluye "Sin etapa") y botón "Asignar". Errores con `ErrorForm`; tras asignar, mensaje "N lotes asignados".
- `FormLote`: select "Etapa" (etapas + "Sin etapa"), enviado como `etapaId` en `cambios`.
- Lista de lotes: columna "Etapa" (nombre o "—").

- [ ] **Step 1: Implementar los tres cambios de UI**
- [ ] **Step 2: Verificar a mano con `npm run dev`** como gerencia@demo.local: crear "Etapa 1" y "Etapa 2", asignar manzana G a "Etapa 1", ver la columna en Lotes, cambiar un lote en Editar, intentar eliminar "Etapa 1" y leer el error con el número de lotes.
- [ ] **Step 3: `npm run typecheck` y `npx vitest run`** → PASS.
- [ ] **Step 4: Commit**

```bash
git add "src/app/(app)/config/proyecto" "src/app/(app)/lotes"
git commit -m "feat(etapas): configuración de etapas y etapa en la edición y lista de lotes"
```

---

### Task 4: Selector de etapa en el menú y filtros

**Files:**
- Modify: `src/components/Shell.tsx`, `src/app/(app)/lotes/page.tsx`, `src/app/(app)/simulador/page.tsx`, `src/app/(app)/ventas/nueva/page.tsx`, `src/app/(app)/ventas/page.tsx`

**Interfaces:**
- Consumes: `cambiarEtapa`, `lotesEtapa`, `enEtapa`, `Datos.etapas`, `TODAS`, `SIN_ETAPA`.

Contenido:
- Shell: debajo del proyecto, `<select aria-label="Etapa">` con "Todas", cada etapa y "Sin etapa" (solo si algún lote tiene `etapaId === null`); se muestra solo si `etapas.length > 0`; deshabilitado mientras cambia (igual que el de proyecto).
- Lotes, simulador y nueva venta usan `s.lotesEtapa` en vez de `s.lotes`; el subtítulo de Lotes dice "Etapa X · N lotes" cuando hay etapa elegida.
- Ventas: columna "Etapa" (nombres de las etapas de sus lotes, unidos con " / ", "—" si ninguna) y `<select aria-label="Filtrar por etapa">` propio con "Todas las etapas" + etapas; NO usa `etapaSeleccionada`.

- [ ] **Step 1: Implementar**
- [ ] **Step 2: Verificar a mano**: elegir "Etapa 1" → Lotes y simulador solo muestran G; Ventas sigue mostrando todas; recargar mantiene la etapa; cambiar de proyecto vuelve a "Todas".
- [ ] **Step 3: `npm run typecheck` y `npx vitest run`** → PASS.
- [ ] **Step 4: Commit**

```bash
git add src/components/Shell.tsx "src/app/(app)"
git commit -m "feat(etapas): selector de etapa en el menú; lotes, simulador y nueva venta filtrados; etapa en ventas"
```

---

### Task 5: Mapa por etapa y lote seleccionado en negro

**Files:**
- Create: `src/lib/plano.ts`, `src/lib/plano.test.ts`, `e2e/etapas.spec.ts`
- Modify: `src/components/Plano.tsx`, `src/app/(app)/mapa/page.tsx`, `src/app/globals.css`

**Interfaces:**
- Produces (`src/lib/plano.ts`): `type Caja = { x: number; y: number; width: number; height: number }`; `encuadre(cajas: Caja[], margen: number): Caja | null` (unión de cajas ampliada `margen` por lado; `null` si no hay cajas); `centroDentro(c: Caja, cajas: Caja[]): boolean` (centro de `c` dentro de alguna).
- Produces (`Plano`): prop nueva `enEtapa?: (id: string) => boolean`.

Comportamiento de `Plano` cuando `enEtapa` existe y algún lote queda fuera:
- Lotes fuera → `data-fuera="1"`; CSS `.plano .lote[data-fuera="1"] { visibility: hidden; pointer-events: none; }`.
- `<text>` cuyo `getBBox()` tiene centro dentro de la caja de un lote fuera → `data-fuera="1"` (misma regla CSS para `.plano text[data-fuera="1"]`).
- `viewBox` del `<svg>` = `encuadre(cajas de lotes en etapa, 20)`; guardar el `viewBox` original en `data-vb-original` y restaurarlo cuando todos vuelven a estar en etapa.
- Mapa: pasa `enEtapa`; leyenda y conteos usan `s.lotesEtapa`.
- Negro: `.plano .lote[data-sel="1"] { fill: var(--color-ink); stroke: var(--color-ink); }` (el número `.lbl` ya es blanco).

- [ ] **Step 1: Pruebas que fallan en `src/lib/plano.test.ts`**
- `encuadre([{x:0,y:0,width:10,height:10},{x:20,y:5,width:10,height:10}], 2)` → `{ x: -2, y: -2, width: 34, height: 19 }`.
- `encuadre([], 2)` → `null`.
- `centroDentro` → true con el centro dentro; false para una etiqueta de calle fuera de todas las cajas.

- [ ] **Step 2: `npx vitest run src/lib/plano.test.ts`** → FAIL.
- [ ] **Step 3: Implementar `plano.ts`, `Plano.tsx`, mapa y CSS.**
- [ ] **Step 4: `npx vitest run src/lib/plano.test.ts`** → PASS.
- [ ] **Step 5: E2E `e2e/etapas.spec.ts`** — `test("gerencia crea etapas, asigna una manzana y el mapa solo muestra esa etapa")`: gerencia crea "Etapa 1", asigna manzana G, elige "Etapa 1" en el select "Etapa"; en `/mapa` `#G-07` es visible y un lote de otra manzana tiene `visibility: hidden`; clic en `#G-07` → su `fill` calculado es el color tinta (`rgb(...)` de `--color-ink`); en `/ventas` siguen todas las ventas sembradas; volver a "Todas" muestra todos los lotes.

Run: `npm run e2e -- e2e/etapas.spec.ts`
Expected: PASS.

- [ ] **Step 6: `npm run typecheck`, `npx vitest run`, `npm run e2e`** → todo PASS.
- [ ] **Step 7: Commit**

```bash
git add src/lib/plano.ts src/lib/plano.test.ts src/components/Plano.tsx "src/app/(app)/mapa/page.tsx" src/app/globals.css e2e/etapas.spec.ts
git commit -m "feat(mapa): el mapa muestra y encuadra solo la etapa elegida; lote seleccionado en negro"
```

---

### Task 6: Promesa firmada — datos, permiso y módulo

**Files:**
- Modify: `src/db/schema.ts`, `src/modules/permisos.ts`, `src/modules/permisos.test.ts`, `src/modules/ventas.ts`, `src/modules/ventas.test.ts`, `src/modules/lectura.ts`, `src/modules/lectura.test.ts`, `src/lib/types.ts`, `src/lib/store.tsx`, `src/server/acciones.ts`, `src/db/seed.ts`
- Create: `drizzle/0005_promesa_firmada.sql` (generado + UPDATE)

**Interfaces:**
- Produces:
  - `venta.promesaFirmadaEl: fecha("promesa_firmada_el")` nulo.
  - `Accion` += `"promesa.firmada"`; `MATRIZ.cartera` lo incluye; asesor y contabilidad no.
  - `marcarPromesaFirmada(db: Db, actor: Actor, input: { ventaId: string; firmada: boolean; fecha?: string; hoy: string }): Promise<void>` en `ventas.ts`; `conAuditoria` con `{ accion: "marcarPromesaFirmada", entidad: "venta" }`, antes/después `{ promesaFirmadaEl }`.
  - `Venta.promesaFirmadaEl: string | null`; `EventoVenta.tipo` += `"promesa_firmada"`; si hay fecha, `eventos` incluye `{ fecha, tipo: "promesa_firmada", descripcion: "Promesa firmada" }` y la lista se ordena por `fecha` (orden estable).
  - `AccionUI` += `{ type: "marcarPromesaFirmada"; ventaId: string; firmada: boolean; fecha?: string }` (el servidor pone `hoy`).

- [ ] **Step 1: Pruebas que fallan**
`ventas.test.ts`:
- `una venta nueva nace sin firmar` (`promesaFirmadaEl` null).
- `cartera marca la promesa con la fecha de la venta y con hoy` → acepta ambas.
- `fecha un día antes de la venta` → `ErrorNegocio` "La fecha de firma no puede ser anterior a la venta"; `un día después de hoy` → "La fecha de firma no puede ser futura"; `firmada sin fecha` → "La fecha de firma es obligatoria".
- `desmarcar deja la fecha en null y audita antes/después`.
- `asesor no puede marcar` → `SinPermiso`; `venta anulada` → `ErrorNegocio` "La venta está anulada".
`permisos.test.ts`: cartera y gerencia pueden `promesa.firmada`; asesor y contabilidad no.
`lectura.test.ts`: `promesaFirmadaEl` llega a la UI y genera el evento "Promesa firmada".

- [ ] **Step 2: `npx vitest run src/modules`** → FAIL.
- [ ] **Step 3: Esquema y migración**: agregar la columna; `npx drizzle-kit generate --name promesa_firmada`; agregar al final de `drizzle/0005_promesa_firmada.sql`:

```sql
--> statement-breakpoint
UPDATE "venta" SET "promesa_firmada_el" = "fecha";
```

- [ ] **Step 4: Implementar módulo, permiso, lectura, acción y store.** En `seed.ts`, tras cada `crearVenta`, dejar la venta firmada con su fecha (update directo de `promesaFirmadaEl = fecha`), para que la demo quede como la migración.
- [ ] **Step 5: `npx vitest run` y `npm run typecheck`** → PASS.
- [ ] **Step 6: Commit**

```bash
git add src/db drizzle src/modules src/lib src/server
git commit -m "feat(ventas): promesa firmada con fecha, permiso para gerencia y cartera"
```

---

### Task 7: Promesa firmada — UI y E2E

**Files:**
- Modify: `src/app/(app)/ventas/[id]/page.tsx`, `src/app/(app)/inicio/page.tsx`, `src/app/(app)/ventas/page.tsx`
- Create: `e2e/promesa-firmada.spec.ts`

**Interfaces:**
- Consumes: `Venta.promesaFirmadaEl`, acción `marcarPromesaFirmada`, `puede("promesa.firmada")`.

Contenido (textos exactos):
- Venta: el subtítulo cambia "promesa firmada el {fecha}" por "venta del {fecha de la venta}"; bajo el encabezado, bloque "Promesa firmada": si `puede("promesa.firmada")`, casilla con etiqueta "Promesa firmada" y campo "Fecha de firma" (por defecto hoy) + "Guardar"; desmarcar pide confirmación "¿Marcar la promesa como sin firmar?". Sin permiso: solo texto "Firmada el dd/mm/aaaa" o "Sin firmar".
- Inicio → "Clientes en mora": arriba de la lista, recuadro "{X} con promesa firmada · {Y} sin firmar"; cada fila muestra "Firmada" (verde) o "Sin firmar" (rojo).
- Ventas: columna "Promesa" ("Firmada dd/mm/aaaa" / "Sin firmar") y filtro "Sin firmar" junto a Todas / Al día / En mora / Pagadas.

- [ ] **Step 1: Implementar.**
- [ ] **Step 2: E2E `e2e/promesa-firmada.spec.ts`** — `test("cartera marca la promesa firmada de una venta nueva y se ve en ventas")`: asesor registra una venta (como en `flujo-venta.spec.ts`) → la venta muestra "Sin firmar" y el filtro "Sin firmar" de Ventas la lista; sale; cartera abre la venta, marca "Promesa firmada" con la fecha por defecto y guarda → "Firmada el …"; el filtro "Sin firmar" ya no la lista; el asesor no ve la casilla.

Run: `npm run e2e -- e2e/promesa-firmada.spec.ts`
Expected: PASS.

- [ ] **Step 3: `npm run typecheck`, `npx vitest run`, `npm run e2e`, `npm run build`** → todo PASS.
- [ ] **Step 4: Commit**

```bash
git add "src/app/(app)" e2e/promesa-firmada.spec.ts
git commit -m "feat(cartera): promesa firmada en la venta, en clientes en mora y en ventas"
```
