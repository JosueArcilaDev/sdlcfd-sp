# Etapas, lote seleccionado en negro y promesa firmada — diseño

Fecha: 2026-12-21 · Origen: novedades de la PO tras la reunión con Gemma (lista "NOVEDADES SISTEMA").

## Por qué

Gemma no quiere ver todos los lotes del proyecto a la vez: vende por etapas y quiere trabajar con una etapa en el mapa y en la lista de lotes. Al hacer clic en el mapa, quiere que el lote seleccionado se vea en negro. En cartera quiere saber qué clientes en mora tienen la promesa firmada de verdad, porque hoy el sistema da por firmada toda venta registrada y no siempre es cierto (solo lo firmado se puede exigir).

## Alcance de este diseño

1. Etapas dentro de un proyecto (un solo plano por proyecto).
2. Lote seleccionado en negro en el mapa.
3. Casilla "Promesa firmada" con fecha en cada venta, visible en los clientes en mora.

Fuera de este diseño (van aparte): matriz de permisos por rol (la llena Gemma), página web pública con QR, correos con dominio propio, módulo de contabilidad.

## Objetivos

- Elegir una etapa en el menú y que mapa, lista de lotes y simulador muestren solo sus lotes.
- Configurar etapas sin tocar lote por lote (asignación por manzana completa).
- Ver en "Clientes en mora" cuántas promesas están firmadas y cuáles no.

## No objetivos

- Un plano SVG por etapa (la PO confirmó: un solo plano por proyecto).
- Etapa en los documentos (promesa, recibo, ficha): no se imprime.
- Condiciones financieras distintas por etapa (tasa, plazo): siguen siendo del proyecto.
- Cambios en la rama `demo-po`: se llevan después, aparte.

## Anti-objetivos

- Que elegir una etapa esconda un cliente en mora o una venta: ventas y cartera nunca se filtran solas por la etapa del menú.
- Que una etapa mal escrita cree una etapa falsa (por eso no es texto libre).

## Enfoques considerados

1. Etapa = lista de manzanas: rápido, pero falla si una manzana queda partida entre etapas.
2. **Etapa como registro propio y `lote.etapaId` (escogido por la PO/usuario).** Funciona con manzanas partidas, se renombra sin tocar lotes, una etapa puede existir sin lotes. Con asignación por manzana cuesta casi lo mismo que el 1.
3. Etapa como texto libre en el lote: errores de escritura crean etapas falsas; no se puede renombrar ni ordenar.

## Diseño

### 1. Etapas

**Datos**
- Tabla nueva `etapa`: `id`, `proyectoId` (FK proyecto), `nombre`, `orden` (entero), `creadoAt`. Único (`proyectoId`, `nombre`).
- `lote.etapaId`: uuid nulo, FK a `etapa`. Nulo = "Sin etapa". La etapa debe ser del mismo proyecto que el lote (se valida en el módulo).
- Migración nueva con drizzle-kit (`0004_…`). Los lotes existentes quedan sin etapa.

**Configuración (Configuración → Proyecto, sección "Etapas"; permiso `config.editar`, solo gerencia)**
- Crear etapa (nombre), renombrar, cambiar el orden (subir/bajar), eliminar.
- Eliminar solo si no tiene lotes; si tiene, el error dice cuántos y pide reasignarlos.
- "Asignar manzana": elegir manzana + etapa → todos los lotes de esa manzana pasan a esa etapa (incluidos los vendidos/separados: la etapa no afecta ventas).
- Cada cambio queda en la bitácora.

**Lotes → Editar**: campo "Etapa" (lista de etapas del proyecto + "Sin etapa"). Lotes → lista: columna "Etapa".

**Selector en el menú**
- Debajo del selector de proyecto: "Etapa: Todas / Etapa 1 / Etapa 2 … / Sin etapa". "Sin etapa" aparece solo si hay lotes sin etapa.
- Se muestra solo si el proyecto tiene al menos una etapa.
- La elección se recuerda en una cookie, como el proyecto. Si la etapa guardada no es del proyecto activo (o fue eliminada), vale "Todas". Al cambiar de proyecto, vuelve a "Todas".

**Qué filtra la etapa elegida**
- Mapa: los lotes de otras etapas no se ven ni se pueden seleccionar, y tampoco sus números. El mapa se acerca (encuadre) a los lotes de la etapa. Leyenda y conteos solo de la etapa. Calles, zonas verdes y etiquetas de manzana del plano se siguen viendo.
- Lista de lotes y simulador: solo lotes de la etapa.
- Ventas, cartera (lista de ventas) y "Clientes en mora" del inicio: NO se filtran por el menú. Ventas tiene una columna "Etapa" y un filtro propio por etapa.
- Estadísticas del inicio: siguen siendo de todo el proyecto.

### 2. Lote seleccionado en negro

En el mapa, el lote seleccionado se rellena en negro (color tinta del sistema). El número del lote sigue en blanco y legible. Pasar el mouse sigue funcionando igual.

### 3. Promesa firmada

**Datos**: `venta.promesaFirmadaEl`: fecha nula. Nula = sin firmar.
- Migración: las ventas existentes quedan firmadas con la fecha de la venta (hoy el sistema ya las trata como firmadas, y las cargadas desde Excel son promesas reales).
- Ventas nuevas: quedan **sin firmar** hasta que alguien marque la casilla.

**Marcar / desmarcar** (en la página de la venta): casilla "Promesa firmada" + fecha (por defecto hoy, editable, no futura). Desmarcar exige confirmación. Permiso nuevo `promesa.firmada`: gerencia y cartera. Queda en la bitácora y en los eventos de la venta.

**Dónde se ve**
- Inicio → "Clientes en mora": recuadro arriba "X con promesa firmada · Y sin firmar"; cada cliente muestra "Firmada" o "Sin firmar".
- Ventas: columna "Promesa" (Firmada dd/mm/aaaa · Sin firmar) y filtro "Sin firmar".
- Encabezado de la venta: hoy dice "promesa firmada el {fecha de la venta}"; pasa a mostrar el estado real.

## Restricciones

- Next.js 15, Drizzle, Neon, módulos de negocio en `src/modules` con permisos en `modules/permisos.ts`; mutaciones por `ejecutar()` en `server/acciones.ts`.
- TDD en los módulos (Vitest) y un e2e por flujo nuevo (Playwright).
- El plano SVG puede venir del CAD: el ocultamiento no puede depender de cómo el mock dibuja los números.

## Decisiones tomadas por mí (revisar)

- Ventas y cartera no se filtran por la etapa del menú (anti-objetivo de esconder morosos).
- Inicio sigue mostrando todo el proyecto.
- Permiso para marcar la promesa: gerencia y cartera (no asesor).
- Ventas existentes migran como firmadas con la fecha de la venta.
- Etapa no se imprime en documentos.
- Nueva venta: el selector de lotes sigue la etapa del menú, igual que la lista de lotes. Una venta con lotes de dos etapas muestra ambas en la columna "Etapa".
- La fecha de firma no puede ser anterior a la fecha de la venta ni futura.

## Lo que queda al constructor

- Cómo ocultar los números de lotes ocultos en un SVG cualquiera (p. ej. ocultar los `<text>` cuyo centro cae dentro de la caja de un lote oculto).
- Cálculo del encuadre (unión de las cajas de los lotes visibles más un margen).
- Dónde se lee la cookie de etapa (servidor en el layout o cliente) y la forma de la acción.
