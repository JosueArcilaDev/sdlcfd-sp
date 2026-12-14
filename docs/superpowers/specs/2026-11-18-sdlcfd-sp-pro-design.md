# SDLCFD SP — Plan Pro: diseño para producción

Fecha: 2026-11-18 · Cliente: Constructora e Inmobiliaria Gemma S.A.S. · Plan contratado: **Pro**

## 1. Intención

Gemma compró el plan Pro de la propuesta (`Propuesta-SDLCFD-SP-Gemma.pdf`). Hay que convertir el prototipo
(Next.js, solo frontend, datos en memoria) en un sistema en producción que haga todo lo del plan Básico más
lo que promete el Pro. La idea del Pro es que **el sistema cobre solo y el equipo se reparta el trabajo**:
recordatorios automáticos que bajen la mora, conciliación del extracto bancario en lugar de digitar pagos,
documentos que le llegan al cliente sin imprimir y roles para que cada persona vea y haga lo suyo.

Éxito = Gemma opera la Urbanización Alejandría (y los proyectos que vengan) sin Excel ni Word, los
cálculos siguen cuadrando al peso con su plantilla, y el equipo solo atiende los casos que de verdad lo
necesitan.

## 2. Metas, no metas y anti-metas

**Metas (alcance del Pro, tal como se vendió)**

| Área | Compromiso |
|---|---|
| Núcleo | Inventario de lotes y mapa por estado; separación; contado, sin interés y crédito directo; tabla de amortización con las fórmulas del Excel; pagos aplicados mora → intereses → capital; abono extra (reduce el plazo); refinanciación; cartera, mora y recaudo; promesa, recibo, ficha y tabla imprimibles |
| Proyectos | Ilimitados, cada uno con su plano y lotes |
| Mapa | Plano desde SVG; **editor del plano**; **importación DXF**; precios y filtros en el mapa |
| Proceso comercial | **Separaciones que vencen solas**; **otrosíes con versiones**; **importación de ventas desde Excel** |
| Cobranza | **Recordatorios automáticos antes y después del vencimiento** por WhatsApp, SMS y correo |
| Recaudo | **Conciliación del extracto bancario de Davivienda** |
| Tasa de mora | **Se actualiza cada mes** con la tasa certificada |
| Documentos | **PDF con consecutivo oficial, enviado por correo y WhatsApp** |
| Contabilidad | **Reportes contables por periodo** (y exportación a Excel) |
| Usuarios | **Roles: gerencia, asesor, cartera, contabilidad** |
| Reportes | **Tendencias, antigüedad de cartera, ventas por asesor** |
| Auditoría | **Bitácora de quién hizo qué y cuándo**; los pagos no se editan, se reversan |
| Arquitectura | **Módulos con API, tareas programadas, almacenamiento de archivos** |
| Infraestructura | **Nube administrada, respaldo cada hora, ambiente de pruebas** |
| Entrega | 3 a 4 meses, migración de las ventas actuales incluida, capacitación por rol + manual, garantía de 6 meses |

**No metas** (son del Profesional; si aparecen, se cotizan aparte):
portal o app del comprador, pago en línea (PSE/tarjeta), firma electrónica, CRM y comisiones, integración
con Siigo/Alegra/World Office, facturación electrónica DIAN, flujo de caja proyectado, 2FA/SSO, alta
disponibilidad con SLA, varias empresas, **recálculo retroactivo de la mora con histórico de tasas**,
plano sobre foto de dron, mapa público.

**Anti-metas** (cosas que harían fracasar el sistema aunque "funcione"):
- Que un cálculo deje de coincidir con la plantilla de Excel de Gemma, aunque sea por un peso.
- Que un pago, un recibo o un consecutivo se pueda modificar o borrar sin dejar rastro.
- Que se salte un consecutivo o que dos documentos queden con el mismo número.
- Mandarle un mensaje de cobro a quien no lo autorizó, a quien ya está al día o a quien ya pagó (por ejemplo, un pago recién conciliado que el recordatorio todavía no ve).
- Que la infraestructura cueste tanto que se coma la mensualidad de $290.000.
- Reescribir las pantallas del prototipo que la PO ya validó.

## 3. Restricciones

- **Costo**: hosting, base de datos, respaldos y dominio tienen que salir de los $290.000/mes. Meta: menos de
  unos 40 USD/mes en infraestructura propia. Los mensajes de WhatsApp/SMS, el correo masivo y el resto de servicios
  de terceros se cobran aparte según consumo.
- **Tiempo**: de 3 a 4 meses, con pagos 40 % / 30 % / 30 %, así que hay tres entregas que la PO revisa.
- **Equipo**: un solo desarrollador con stack JS/TS.
- **Fórmulas**: `src/lib/finance` es la fuente de verdad. Sus pruebas contra el Excel (cuota 1.136.707, 912.312,
  saldos 74.151.390 / 73.263.660) tienen que seguir pasando sin cambios.
- **Legal (Colombia)**: art. 884 C. de Co. (mora); Ley 1581 de 2012 de habeas data, por lo que se necesita
  autorización para tratar datos personales y para recibir mensajes por WhatsApp/SMS; Ley 527 no aplica porque no hay
  firma electrónica en el Pro.
- **Pendientes con la PO antes de cerrar el núcleo**: la regla de refinanciación y la fuente/valor de la tasa de mora.

## 4. Enfoques considerados

| | Enfoque | A favor | En contra |
|---|---|---|---|
| **A (elegido)** | Next.js monolítico sobre servicios administrados: Vercel + Postgres en Neon + Cloudflare R2 + Vercel Cron | Sigue sobre el prototipo; casi no hay infraestructura que operar; ambiente de pruebas por rama; restauración a cualquier minuto incluida | Unos 40 USD/mes, justo en el límite; los procesos largos hay que partirlos en pasos (límite de tiempo por función) |
| B | Next.js + worker en VPS/Railway con Docker, Postgres propio y pg-boss | Más barato; sin límites de tiempo | Respaldos, seguridad y monitoreo quedan a cargo de una sola persona, y es justo lo que promete la mensualidad |
| C | Next.js (pantallas) + API separada en NestJS/Fastify | "Módulos con API" al pie de la letra | Casi duplica el trabajo; no cabe en el plazo |

El usuario eligió **A**. Los "módulos con API" se cumplen con módulos de dominio internos y rutas
`/api/v1/*` (Route Handlers) sobre esos mismos módulos, sin un servicio aparte.

## 5. Arquitectura

```
Navegador ──► Next.js 15 (App Router) en Vercel
                ├─ Pantallas (las del prototipo, ahora Server Components + Server Actions)
                ├─ /api/v1/*        Route Handlers (API de módulos, autenticada)
                ├─ /api/cron/*      tareas programadas (Vercel Cron, firmadas con CRON_SECRET)
                └─ src/modules/*    lógica de dominio (única capa que toca la BD)
                        │
                        ├─► Postgres (Neon) — rama main = producción, rama por preview = pruebas
                        ├─► Cloudflare R2 — PDFs, planos SVG/DXF, extractos, archivos de importación
                        ├─► Resend — correo
                        ├─► WhatsApp Cloud API (Meta) — plantillas aprobadas
                        └─► Proveedor SMS (detrás de una interfaz; Twilio por defecto)
```

**Piezas y por qué** (decisiones mías; se pueden corregir):

| Pieza | Elección | Razón |
|---|---|---|
| App | Next.js 15 + React 19 + Tailwind 4 (lo que ya hay) | Reutiliza el prototipo |
| BD | Postgres en Neon | Restauración a cualquier punto en el tiempo, que cumple el "respaldo cada hora" de sobra; ramas para el ambiente de pruebas |
| ORM / migraciones | Drizzle + drizzle-kit | Liviano, SQL explícito, buen soporte para Neon serverless |
| Autenticación | Better Auth (correo + contraseña, sesiones en BD) | Self-hosted en la misma BD, sin costo por usuario; tiene plugin de roles |
| Archivos | Cloudflare R2 (API S3) | Sin costo por descarga; prácticamente gratis a este volumen |
| Tareas programadas | Vercel Cron → `/api/cron/*` | Sin infraestructura extra; cada tarea es idempotente y procesa por lotes |
| PDF | `puppeteer-core` + `@sparticuz/chromium` renderizando los mismos componentes de `src/components/docs.tsx` | El formato ya validado por la PO no se reescribe |
| Excel | SheetJS (`xlsx`) | Importar ventas y extractos, exportar reportes |
| DXF | `dxf-parser` → polilíneas cerradas → `path` SVG | Importación del plano del CAD |
| Validación | Zod en todas las entradas (Server Actions y API) | |
| Pruebas | Vitest (unitarias y de integración contra Postgres), Playwright (flujos críticos) | |

**Capas.** `src/lib/finance` sigue siendo TypeScript puro y no cambia su contrato. `src/modules/<dominio>`
(proyectos, lotes, clientes, ventas, pagos, documentos, cobranza, conciliacion, reportes, auditoria, config) es
la única capa que toca la BD. Las Server Actions y la API llaman a los módulos; las pantallas nunca consultan
la BD directamente. `src/lib/store.tsx` desaparece: cada acción del reducer pasa a ser una Server Action con la
misma forma de entrada (`NuevaVentaInput`, etc.), y así las pantallas cambian lo mínimo.

**Fechas.** Todo "hoy" se calcula en `America/Bogota`, no con el reloj del servidor (que está en UTC), así
que los vencimientos, la mora y las tareas programadas usan siempre la fecha de Colombia.

## 6. Modelo de datos

Dinero en pesos enteros (`bigint`), tasas en `numeric(9,6)`, fechas de negocio en `date`.

```
empresa (1 fila: razón social, NIT, representante, cuenta de recaudo, notaría…)   ← hoy src/config/empresa.ts
proyecto (nombre, ubicación, licencia, matrícula global, condiciones por defecto, plano_svg_key)
lote (proyecto_id, codigo "G-07", manzana, número, área, frente, fondo, esquinero, precio, linderos jsonb,
      matrícula, nomenclatura, bloqueado)           — único (proyecto_id, codigo)
cliente (datos de la promesa + autorizacion_datos_at, acepta_whatsapp, acepta_sms, acepta_correo)
usuario / sesion / cuenta (Better Auth) + usuario.rol ∈ {gerencia, asesor, cartera, contabilidad}
separacion (lote_id, cliente_id, asesor_id, fecha, valor, vence, estado ∈ {activa, vencida, liberada, convertida})
venta (proyecto_id, codigo PCV-0001, cliente_id, asesor_id, fecha, precio, descuento, modelo, gastos_admin,
       estado ∈ {activa, pagada, anulada})
venta_lote (venta_id, lote_id)                       — un lote solo puede estar en una venta activa
plan_version (venta_id, version, motivo ∈ {venta, abono_extra, refinanciacion, importacion}, otrosi_numero,
              tasa_mensual, plazo, cuota_fija, fecha_desembolso, monto_base, creado_por, creado_at, vigente)
cuota (plan_version_id, n, etiqueta, tipo, fecha, interes, capital, abono_extra, valor, saldo)
pago (venta_id, recibo_numero, fecha, monto, medio, tipo, origen ∈ {manual, conciliacion, importacion},
      estado ∈ {vigente, reversado}, reversa_de, creado_por)
aplicacion (pago_id, cuota_id, concepto ∈ {mora, interes, capital, abono_extra, gastos_admin}, valor)
tasa_mora (periodo YYYY-MM, tasa_ibc_ea, tasa_mora_mensual, fuente, registrada_por)
consecutivo (tipo ∈ {recibo, promesa, otrosi}, proyecto_id null, siguiente)
documento (tipo, numero, venta_id, pago_id, r2_key, sha256, generado_por, generado_at, enviado_a jsonb)
mensaje (cliente_id, venta_id, canal, plantilla, regla, estado, proveedor_id, error, enviado_at)
extracto (archivo r2_key, banco, periodo, cargado_por) + extracto_linea (fecha, valor, referencia, descripcion,
          estado ∈ {sin_conciliar, sugerida, conciliada, descartada}, pago_id)
importacion (tipo, archivo, estado, resumen jsonb, errores jsonb)
bitacora (usuario_id, accion, entidad, entidad_id, antes jsonb, despues jsonb, ip, at)
```

**Reglas clave:**

- **Las cuotas no se editan.** Una venta, un abono extra o una refinanciación crean una nueva `plan_version`
  (copiando las cuotas cerradas y rehaciendo el resto con `abonoExtra` / `refinanciar` del motor). Así se
  cumple "otrosíes con versiones" y se conserva el `planAnterior` que hoy guarda el prototipo en `eventos`.
- **El estado de cada cuota se calcula, no se guarda.** `pagado` y `moraPagada` del tipo `Cuota` se obtienen
  sumando las `aplicacion` vigentes. El servidor arma un `Cuota[]` y se lo pasa al motor sin cambios.
- **Los pagos solo se reversan.** Reversar crea un `pago` con estado de reverso y `aplicacion` negativas
  iguales a las originales, y el recibo original queda marcado "ANULADO". Los pagos posteriores conservan su
  aplicación. *(Decisión mía: es lo más simple de auditar; recalcular en cascada cambiaría recibos ya
  entregados.)*
- **Consecutivos sin huecos.** Se asignan con `UPDATE consecutivo … RETURNING` dentro de la misma transacción
  que el pago o la venta. Si la transacción falla no se consume el número. Un documento anulado conserva su número.
- **Bitácora en la misma transacción** que el cambio, desde un helper único de los módulos (`conAuditoria`).

## 7. Roles

| | Gerencia | Asesor | Cartera | Contabilidad |
|---|---|---|---|---|
| Config. empresa, proyectos, usuarios, tasas | ✔ | | tasa de mora | |
| Lotes, precios, editor de plano | ✔ | ver | ver | ver |
| Separar / vender | ✔ | ✔ (sus clientes) | | |
| Ver ventas y clientes | todas | las suyas | todas | todas |
| Registrar pago, abono extra | ✔ | | ✔ | |
| Reversar pago | ✔ | | | |
| Refinanciar (otrosí) | ✔ | | propone | |
| Conciliar extracto | ✔ | | ✔ | ver |
| Recordatorios y plantillas | ✔ | | ✔ | |
| Reportes | todos | sus ventas | cartera/recaudo | todos + contables |
| Bitácora | ✔ | | | ✔ |
| Importaciones | ✔ | | | |

*(Propuesta mía; la confirma la PO.)* Los permisos se validan en los módulos, no en las pantallas.

## 8. Funciones del Pro

**Separaciones que vencen solas.** Una tarea programada diaria (06:00 Bogotá) pasa a `vencida` las
separaciones cuyo `vence < hoy`, libera el lote y avisa al asesor. Un día antes le envía un recordatorio al asesor.

**Tasa de mora mensual.** Cada mes cartera o gerencia registra la tasa de interés bancario corriente
certificada por la Superfinanciera. El sistema calcula la mora (1,5 × IBC, pasada de EA a mensual) y la guarda
en `tasa_mora`. El día 1 se alerta si falta la del mes. El cálculo de mora usa **la tasa vigente en la fecha de
cálculo** (como hoy el motor). El histórico por periodo con recálculo retroactivo es del Profesional.
*(Decisión mía: registro manual con alerta. Traerla automáticamente de la Superfinanciera es frágil y no hace
falta para cumplir.)*

**Recordatorios automáticos.** Una tarea diaria (08:00) evalúa reglas configurables por proyecto. Por defecto:
3 días antes del vencimiento, el día del vencimiento, y 1, 7 y 15 días después. Solo se escribe a clientes con
autorización para ese canal y saldo pendiente en esa cuota, y una sola vez por (cuota, regla, canal), con
`mensaje` como registro idempotente. Antes de enviar se vuelve a calcular el saldo con los pagos de ese
momento. WhatsApp usa plantillas aprobadas por Meta; SMS y correo usan texto propio. Cartera ve la bandeja de
enviados y errores.

**Conciliación del extracto Davivienda.** Cartera sube el extracto (formato pendiente; ver §11). Se interpreta
a `extracto_linea`, se descartan las salidas y las líneas ya vistas (deduplicadas por fecha + valor +
referencia), y se sugiere una venta por línea según: referencia o cédula en la descripción → valor igual a la
cuota exigible o al total para ponerse al día → valor y fecha cercanos a una cuota. Cartera confirma, corrige o
descarta; al confirmar se crea el `pago` (origen `conciliacion`) con la fecha de la consignación, y se aplica y
genera el recibo igual que un pago manual.

**PDF con consecutivo enviado al cliente.** Al registrar un pago se genera el PDF del recibo (y al firmar una
venta, la promesa y la tabla), se guarda en R2 con su hash y se envía por correo y, si el cliente lo autorizó,
por WhatsApp (documento por plantilla). Si se vuelve a descargar, se entrega el mismo archivo, no uno regenerado.

**Editor del plano e importación DXF.** Se sube un DXF y se extraen las polilíneas cerradas de las capas que
elija el usuario, que se convierten a `path` SVG normalizados. En el editor, gerencia hace clic en cada figura
y le asigna el código de lote (o crea el lote), y también puede editar precio, área, medidas y linderos. El
SVG resultante es el plano del proyecto, con el mismo contrato que hoy usa `Plano.tsx` (`id` = código del
lote). En el mapa se agregan filtros por estado, manzana y rango de precio, y el precio aparece en el detalle.

**Importación de ventas desde Excel.** Es el mismo mecanismo para la migración inicial y para cargas
posteriores. Plantilla de importación propia: hojas Clientes, Ventas, Iniciales y Pagos. Pasos: validación →
vista previa con errores por fila → confirmación. El plan se reconstruye con el motor y se compara con el saldo
que reporta el archivo; si no cuadra, la fila queda en revisión. Los pagos importados llevan origen
`importacion` y su número de recibo original.

**Reportes.** Cartera por edades (al día, 1–30, 31–60, 61–90, >90 días), recaudo por periodo y medio de pago,
tendencias mensuales (ventas, recaudo, mora), ventas por asesor, inventario por estado y reporte contable por
periodo (recaudo separado en capital, intereses corrientes, mora y gastos administrativos, a partir de
`aplicacion`). Todos se exportan a Excel.

**API de módulos.** `/api/v1/*` con sesión o token de servicio por usuario de gerencia: lotes, ventas,
cuotas, pagos (solo lectura más registrar pago) y reportes. Sirve para integraciones futuras y para las pruebas e2e.

## 9. Ambientes, respaldos y operación

- **Producción**: Vercel (proyecto en plan Pro, por los límites de cron y de duración de funciones) + rama `main`
  de Neon + bucket R2 de producción. El dominio se define con Gemma.
- **Pruebas**: cada rama o PR genera un preview en Vercel con su propia rama de Neon (integración Vercel–Neon).
  Hay un ambiente `staging` fijo con datos anonimizados para que la PO revise las entregas.
- **Respaldos**: restauración a cualquier punto de Neon (mínimo 7 días) más un `pg_dump` nocturno cifrado a R2
  con retención de 30 días, como segunda copia fuera de Neon.
- **Monitoreo**: logs de Vercel y alertas por correo cuando falla una tarea programada o un envío masivo. Sentry
  en plan gratuito.
- **Secretos** solo en variables de entorno de Vercel; nunca en el repositorio.
- **Costo estimado** (verificar al contratar): Vercel Pro ≈ 20 USD, Neon ≈ 19 USD, R2 y Resend en el plan
  gratuito o casi. Total ≈ 40 USD/mes, más el consumo de mensajería, que se cobra aparte.

## 10. Entregas (para los pagos 40/30/30)

1. **Entrega 1 — núcleo en producción (sem. 1–6).** Repositorio + CI, BD y migraciones, autenticación y roles,
   proyectos múltiples, todas las pantallas del prototipo sobre la BD, pagos inmutables con reverso, versiones
   del plan, consecutivos, PDFs guardados, bitácora, respaldos, staging. Al cerrar, Gemma ya puede operar con
   pagos registrados a mano.
2. **Entrega 2 — el sistema cobra solo (sem. 7–11).** Tasa de mora mensual, separaciones automáticas,
   recordatorios WhatsApp/SMS/correo, envío de PDFs, conciliación Davivienda.
3. **Entrega 3 — datos y control (sem. 12–16).** Importación desde Excel y migración de las ventas vigentes,
   editor del plano e importación DXF, reportes completos, API v1, capacitación por rol y manual.

## 11. Pendientes que dependen de Gemma

- Regla de refinanciación (hoy es un otrosí con nuevo plazo y tasa sobre el saldo, con opción de capitalizar intereses vencidos).
- Tasa de mora vigente y quién la registra cada mes.
- Una muestra real del extracto de Davivienda, en el formato en que lo descargan.
- Cómo están hoy las ventas vigentes (¿un Excel por venta con la plantilla?), para diseñar la migración.
- Número de WhatsApp Business y cuenta de Meta a nombre de Gemma (la aprobación de plantillas toma días).
- Textos de autorización de datos (Ley 1581) para clientes nuevos y existentes.
- Dominio.

### 11.1 Decisiones con la PO — 2026-12-14

- Gemma aprobó el sistema ("muy completo"). Siguen **ajustes pequeños** que la PO irá indicando; **después** el
  sistema se convierte en **PWA**.
- **PWA — dispositivos:** todos (celulares, tablets/iPad y computadores). El diseño tiene que ser adaptable en todas
  las pantallas.
- **PWA — conexión:** siempre con internet. **No** se requiere modo sin conexión: el service worker solo cachea los
  recursos estáticos para la instalación y la carga rápida, nunca los datos (evita mostrar saldos o disponibilidad
  desactualizados).
- **PWA — notificaciones push:** sí. En iPhone/iPad solo funcionan con la app instalada en la pantalla de inicio
  (iOS 16.4 o superior); hay que guiar al usuario para instalarla. Qué eventos notifican y a qué rol: por definir.
- **Cuentas de producción** (Vercel, Neon, Cloudflare, dominio) a nombre de quién: por confirmar.

## 12. Lo que queda a criterio del desarrollador

Estructura interna de carpetas y nombres; diseño visual de las pantallas nuevas (editor de plano, conciliación,
bandeja de mensajes, reportes) siguiendo el estilo del prototipo; proveedor SMS concreto detrás de la
interfaz; la heurística exacta de sugerencias de conciliación (siempre con confirmación humana); el esquema
de paginación de la API.
