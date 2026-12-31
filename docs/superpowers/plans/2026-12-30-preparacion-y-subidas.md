# Preparación + subida genérica de archivos — plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Traer a `entrega-1` el informe de intereses y las tarjetas de inicio con detalle de `demo-po`. Además, dejar lista la subida de archivos del usuario a R2, que después usan el voucher (ítem 5) y la promesa firmada (ítem 6).

**Architecture:** El informe y las tarjetas se portan de `demo-po` en su versión final, que ya filtra por etapa. La subida tiene tres pasos:
1. Una Server Action crea la fila `documento` en estado pendiente y devuelve una URL firmada de PUT.
2. El navegador sube el archivo directo a R2. En desarrollo, sin R2, lo sube a una ruta local.
3. Otra acción confirma la subida: comprueba que el objeto existe, guarda su sha256 y la fecha, y escribe en la bitácora.

La descarga reutiliza `GET /api/documentos/[id]`.

**Tech Stack:** Next.js 15, Drizzle + PGlite/Neon, `@aws-sdk/client-s3` + `@aws-sdk/s3-request-presigner`, Vitest, Playwright.

**Spec:** "SDLCFD SP: especificación técnica de los cambios del 30 de diciembre" (PDF del usuario, fuera del repo: `C:\Users\Asus\.claude\uploads\56ee4057-…\d1ce0910-SDLCFD SP especificación técnica de los cambios del 30 de diciembre.pdf`). Secciones que cubre este plan: "Orden de trabajo, 1. Preparación" y "Fase 2 → Subida genérica de archivos".

## Global Constraints

- Rama `entrega-1`. No se toca `main`.
- Dinero en pesos enteros. Fechas de negocio con `hoyBogota()`.
- Toda mutación pasa por un módulo de `src/modules/` con `exigir(actor, accion)` y deja registro en `bitacora` (`conAuditoria`).
- Tipos de archivo permitidos: `application/pdf`, `image/jpeg`, `image/png`. Tamaño máximo: 15 MB (15 × 1024 × 1024 bytes).
- La URL firmada de PUT vale 5 minutos (300 s).
- Clave en R2: `subidos/{ventaId}/{tipo}/{documentoId}.{ext}`, con `ext` = `pdf` | `jpg` | `png`.
- Número de documento de los subidos:
  - voucher: `{recibo}-V{n}` (por ejemplo `R-0123-V1`);
  - promesa firmada: `{codigoVenta}-FIRMADA-{n}` (por ejemplo `PV-0042-FIRMADA-1`);
  - `n` = cuántos subidos de ese tipo y de esa venta o pago hay, más uno.
- Permisos de subida: `soporte_pago` → `pago.registrar`; `promesa_firmada` → `promesa.firmada`. Además, el actor tiene que poder ver la venta (`cargarVenta`).
- Archivos con CRLF/LF mezclados: editar con scripts que respeten el `\r\n` del archivo.

## Review Focus

1. **Confirmar sin haber subido nada, o con otro tamaño.** `confirmarSubida` tiene que fallar con `ErrorNegocio`. El documento queda pendiente (`generadoAt` nulo) y no se puede descargar.
2. **Que otra persona confirme o use la ruta local de una subida ajena.** Solo `subidoPor` puede confirmar o hacer PUT; cualquier otro recibe 404.
3. **Descargar un subido.** Se devuelve con su mime guardado y nunca se manda a generar el PDF. Un documento pendiente da 404.
4. **Asesor sin acceso a la venta.** Recibe `NoEncontrado` al pedir la subida y 404 al descargar.
5. **La ruta PUT local en producción.** Con R2 configurado responde 404, para que no se pueda escribir en disco en Vercel.

---

### Task 1: Informe de intereses en `entrega-1`

**Files:**
- Create (from `demo-po`): `src/lib/informe-intereses.ts`, `src/lib/informe-intereses.test.ts`, `src/app/(app)/reportes/intereses/page.tsx`
- Modify: `src/components/Shell.tsx` (entrada de menú "Informe de intereses", permiso `ventas.ver_todas`)
- Test: `e2e/informe-intereses.spec.ts` (nuevo)

**Interfaces:**
- Consumes: `resumen`, `capitalPagado` de `src/lib/finance`; `useStore()`.
- Produces: `/reportes/intereses`, que después usan los ítems 7 y 8.

- [ ] **Step 1:** Copiar los tres archivos con `git show demo-po:<ruta> > <ruta>`. Toman la versión final de demo-po, no la del commit 30af1ef.
- [ ] **Step 2:** Run `npx vitest run src/lib/informe-intereses.test.ts`. Expected: PASS. Si falla por algo que solo existe en demo (por ejemplo `venta-prueba.ts`), copiar ese fixture también y anotar el ruling.
- [ ] **Step 3:** Escribir `e2e/informe-intereses.spec.ts`:
  - gerencia entra a `/reportes/intereses` y ve el heading "Informe de intereses" con al menos una fila de venta;
  - el asesor no tiene la entrada en el menú.
- [ ] **Step 4:** Run `npx playwright test e2e/informe-intereses.spec.ts`. Expected: FAIL (no hay entrada de menú).
- [ ] **Step 5:** Agregar la entrada a `NAV` en `Shell.tsx`, copiada de demo-po, con su icono y `permiso: "ventas.ver_todas"`.
- [ ] **Step 6:** Run el spec. Expected: PASS. Run `npx tsc --noEmit`. Expected: limpio.
- [ ] **Step 7:** Commit `feat(reportes): informe de intereses (traído de demo-po)`.

### Task 2: Tarjetas de inicio con detalle

**Files:**
- Create (from `demo-po`): `src/lib/resumen-detalle.ts`, `src/lib/resumen-detalle.test.ts`, `src/app/(app)/inicio/DetalleResumen.tsx`
- Modify: `src/app/(app)/inicio/page.tsx`, `src/components/ui.tsx`, `src/lib/types.ts`, `src/modules/lectura.ts` (solo los cambios del commit 5785517 que falten en entrega-1)
- Test: `e2e/etapas.spec.ts` (agregar la aserción del detalle)

**Interfaces:**
- Consumes: el filtro por etapa de Inicio que ya existe en entrega-1 (`ventas` filtradas por `s.enEtapa`, `s.lotesEtapa`).
- Produces: las tarjetas de Inicio se abren con su detalle.

- [ ] **Step 1:** Run `git show 5785517 -- src/app/(app)/inicio/page.tsx src/components/ui.tsx src/lib/types.ts src/modules/lectura.ts` y anotar qué agrega cada archivo.
- [ ] **Step 2:** Copiar desde `demo-po` (versión final, con etapa) `resumen-detalle.ts`, su test y `DetalleResumen.tsx`. Aplicar a mano en entrega-1 los cambios de `ui.tsx`, `types.ts` y `lectura.ts`.
- [ ] **Step 3:** Run `npx vitest run src/lib/resumen-detalle.test.ts`. Expected: PASS.
- [ ] **Step 4:** Agregar a `e2e/etapas.spec.ts`: en Inicio, un clic en la tarjeta "Lotes disponibles" abre su detalle (un dialog o región con la lista de lotes) y la lista respeta la etapa elegida.
- [ ] **Step 5:** Run el spec. Expected: FAIL (la tarjeta no es interactiva).
- [ ] **Step 6:** Conectar `DetalleResumen` en `inicio/page.tsx` como en demo-po, manteniendo `ventas` y `lotesEtapa` filtrados por etapa y la tarjeta "Últimas promesas firmadas".
- [ ] **Step 7:** Run el spec, `npx tsc --noEmit` y `npx vitest run`. Expected: todo pasa.
- [ ] **Step 8:** Commit `feat(inicio): tarjetas del resumen con su detalle (traídas de demo-po)`.

### Task 3: Migración `0006_documentos_subidos`

**Files:**
- Modify: `src/db/schema.ts` (tabla `documento`)
- Create: `drizzle/0006_documentos_subidos.sql` (+ meta, con `npm run db:generate`)
- Test: `src/db/schema.test.ts`

**Interfaces:**
- Produces:
  - `documento.tipo`: `"recibo" | "promesa" | "tabla" | "otrosi" | "soporte_pago" | "promesa_firmada"`;
  - columnas nuevas: `origen: "generado" | "subido"` (not null, default `'generado'`), `nombreArchivo text`, `mime text`, `tamano integer`, `subidoPor text`.

- [ ] **Step 1:** Test en `schema.test.ts`: insertar un documento `tipo: "promesa_firmada", origen: "subido", mime: "application/pdf", tamano: 1000, subidoPor: "u1"` funciona. `tipo: "otro"` falla con el check. Un documento sin `origen` queda en `"generado"`.
- [ ] **Step 2:** Run `npx vitest run src/db/schema.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Cambiar el esquema; ampliar el check `documento_tipo_ck` y agregar `documento_origen_ck` (`origen in ('generado','subido')`). Run `npm run db:generate -- --name documentos_subidos`.
- [ ] **Step 4:** Run el test. Expected: PASS. Run `npx vitest run`. Expected: todo pasa.
- [ ] **Step 5:** Commit `feat(db): documentos subidos por el usuario (migración 0006)`.

### Task 4: Módulo de subidas

**Files:**
- Create: `src/modules/subidas.ts`, `src/modules/subidas.test.ts`
- Modify: `src/server/almacen.ts` (+ `almacen.test.ts`), `src/modules/permisos.ts` (sin cambios de matriz; solo se reusan las acciones)

**Interfaces:**
- Consumes: la tabla `documento` de la Task 3; `cargarVenta`; `conAuditoria`.
- Produces:
  - `Almacen` gana:
    - `urlSubida(key: string, mime: string, segundos: number): Promise<string | null>`. Devuelve `null` en disco.
    - `tamano(key: string): Promise<number | null>`.
  - `pedirSubida(db, actor, almacen, input: { ventaId: string; tipo: "soporte_pago" | "promesa_firmada"; pagoId?: string; nombre: string; mime: string; tamano: number }): Promise<{ documentoId: string; url: string }>`. Si `urlSubida` da `null`, `url` es `/api/subidas/{documentoId}`.
  - `confirmarSubida(db, actor, almacen, documentoId: string): Promise<void>`
  - `guardarSubidaLocal(db, actor, almacen, documentoId: string, bytes: Uint8Array): Promise<void>`. Es para la ruta de desarrollo.
  - Constantes `MIMES_SUBIDA`, `TAMANO_MAX_SUBIDA`.

- [ ] **Step 1:** Tests en `subidas.test.ts`, con PGlite + `montarVentaR16` + un almacén en memoria que implementa `urlSubida` (devuelve `"https://r2.test/" + key`) y `tamano`:
  - `pedirSubida` de `promesa_firmada` por cartera crea un documento con `origen "subido"`, `numero "{codigo}-FIRMADA-1"`, `r2Key "subidos/{ventaId}/promesa_firmada/{id}.pdf"` y `generadoAt` nulo, y devuelve la URL firmada;
  - una segunda subida da `-FIRMADA-2`;
  - `soporte_pago` exige un `pagoId` de esa misma venta: sin él, o con un pago de otra venta → `ErrorNegocio`. El número es `{recibo}-V1`;
  - mime `text/plain` → `ErrorNegocio`; tamaño 15 MB + 1 → `ErrorNegocio`;
  - el asesor pidiendo `promesa_firmada` → `SinPermiso`; el asesor de otra venta → `NoEncontrado`;
  - `confirmarSubida` sin objeto en el almacén → `ErrorNegocio("El archivo no llegó")`; con tamaño distinto al declarado → `ErrorNegocio`;
  - `confirmarSubida` correcta llena `sha256` (64 hex) y `generadoAt`, y deja una fila en `bitacora` con `accion "subirDocumento"`. En `promesa_firmada`, la anterior confirmada queda `anulado: true`;
  - `confirmarSubida` por otro usuario → `NoEncontrado`.
- [ ] **Step 2:** Run `npx vitest run src/modules/subidas.test.ts`. Expected: FAIL (módulo inexistente).
- [ ] **Step 3:** Implementar `subidas.ts`. En `almacen.ts`:
  - R2: `urlSubida` con `getSignedUrl(s3, new PutObjectCommand({ Bucket, Key, ContentType }), { expiresIn })`; `tamano` con `HeadObjectCommand` (NotFound → null). Instalar `@aws-sdk/s3-request-presigner` en la misma versión que `client-s3`.
  - Disco: `urlSubida` → `null`; `tamano` con `stat`.
  - Agregar a `almacen.test.ts` el test de disco de `tamano`.
- [ ] **Step 4:** Run los tests. Expected: PASS. Run `npx vitest run` y `npx tsc --noEmit`. Expected: limpio.
- [ ] **Step 5:** Commit `feat(documentos): subida de archivos del usuario a R2 con URL firmada`.

### Task 5: Acciones, ruta local y descarga de subidos

**Files:**
- Modify: `src/server/acciones.ts` (exportar `pedirSubidaAccion`, `confirmarSubidaAccion`), `src/app/api/documentos/[id]/route.ts`
- Create: `src/app/api/subidas/[id]/route.ts` (PUT), `src/lib/subir.ts` (cliente), `e2e/subidas.spec.ts`

**Interfaces:**
- Consumes: Task 4.
- Produces: `subirArchivo(archivo: File, destino: { ventaId: string; tipo: "soporte_pago" | "promesa_firmada"; pagoId?: string }): Promise<{ ok: true; documentoId: string } | { ok: false; error: string }>`, que usarán los ítems 5 y 6.

- [ ] **Step 1:** En `e2e/subidas.spec.ts`, como cartera:
  - en una venta sembrada, desde la página, ejecutar `subirArchivo` con un PDF pequeño. Se invoca por un botón de prueba o con `page.evaluate` sobre un `window.__subir` expuesto solo en desarrollo; preferir `page.request` contra las acciones si es posible;
  - después, `GET /api/documentos/{id}` responde 200 con `content-type: application/pdf` y los mismos bytes;
  - como asesor ajeno, el mismo GET → 404.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implementar:
  - las dos Server Actions: actor de la sesión, `almacen()`, devuelven `ResultadoAccion`-like con los errores de negocio como texto;
  - la ruta PUT: 404 si el almacén no es disco; si lo es, `guardarSubidaLocal` con el cuerpo, límite de 15 MB;
  - `subirArchivo`: pedir → `fetch(url, { method: "PUT", body: archivo, headers: { "Content-Type": mime } })` → confirmar;
  - la descarga: si `origen === "subido"`, devolver `almacen().get(r2Key)` con `mime` y `filename = nombreArchivo`; si `generadoAt` es nulo → 404. Nunca llamar a `obtenerPdf` para un subido.
- [ ] **Step 4:** Run el spec, `npx vitest run`, `npx tsc --noEmit` y `npx playwright test`. Expected: todo pasa.
- [ ] **Step 5:** Commit `feat(documentos): acciones de subida, ruta local y descarga de archivos subidos`.

## Cierre

- `npx tsc --noEmit`, `npx vitest run` y `npx playwright test`, todo en verde.
- Nota para producción, que no es código: el bucket R2 necesita una regla CORS que permita `PUT` desde el dominio de la app (y desde `localhost` para probar). Se deja escrita en el mensaje final.
