# SDLCFD SP — Constructora e Inmobiliaria Gemma

Software de lotificación con financiación directa: Next.js (App Router) sobre PostgreSQL (PGlite en desarrollo, Neon en producción), con ingreso por usuario y roles.

## Correr

```bash
npm install
npm run db:migrate                 # crea/actualiza la BD local (./.pglite)
npm run db:seed -- --modo=demo     # empresa, proyecto Alejandría, lotes, clientes, ventas y un usuario por rol
npm run dev                        # http://localhost:3000
npm test                           # pruebas unitarias (motor financiero y módulos)
npm run e2e                        # flujo completo en navegador (Playwright, BD propia ./.pglite-e2e)
```

Variables mínimas en `.env.local`: `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL=http://localhost:3000`, `TOKEN_INTERNO_SECRET` (ver `.env.example`).
Usuarios de la demo (clave `demo12345`): `gerencia@demo.local`, `asesor@demo.local`, `asesor2@demo.local`, `cartera@demo.local`, `contabilidad@demo.local`.

## Pantallas

| Ruta | Qué muestra |
|---|---|
| `/inicio` | Resumen: lotes, cartera, mora, recaudo y mapa |
| `/mapa` | Plano de la Urbanización Alejandría (manzanas G, O, P, Q, R) coloreado por estado; linderos; vender, separar; cargar SVG del CAD (gerencia) |
| `/ventas/nueva` | Promesa: comprador → lote(s) → valor, abonos de cuota inicial (Inicial 1, 1.1…), tasa, plazo o cuota fija pactada → tabla de amortización |
| `/ventas/[id]` | Plan de pagos (columnas de la plantilla), recibos, historial; registrar pago (mora → intereses → capital), abono extra (reduce plazo), refinanciar |
| `/ventas/[id]/promesa` | Promesa de compraventa con el texto del modelo de Gemma, llena con los datos de la venta |
| `/ventas/[id]/recibo/[pago]` | Recibo con el formato de "ABONO (CUOTA).docx", valor en letras |
| `/ventas/[id]/tabla` | Tabla de amortización imprimible como la plantilla de Excel |
| `/simulador` | Réplica de la plantilla de Excel con "Abono extra" editable por fila |
| `/lotes/[id]/ficha` | Ficha técnica del lote (área y medidas, ubicación, descripción con linderos) |
| `/lotes`, `/clientes` | Listados |

## Fórmulas (de la plantilla TABLA AMORTIZACION.xls)

- Cuota = `REDONDEAR(-PAGO(tasa; meses; monto))` (o cuota fija pactada)
- Intereses = `REDONDEAR.MENOS(saldo anterior × tasa)`
- Abono capital = `MIN(cuota − intereses; saldo anterior)`
- Saldo = `saldo anterior − abono capital − abono extra`; el abono extra no cambia la cuota → reduce el plazo
- Vencimiento: mismo día del desembolso, mes siguiente

Los tests (`npm test`) comparan contra los valores del Excel: 47.000.000 al 1,7 % en 72 meses → cuota 1.136.707, cuota 72 = 1.136.623; 40.000.000 al 1,5 % → 912.312; cuota fija 2.000.000 sobre 75.026.000 → saldos 74.151.390 y 73.263.660.

Datos de la empresa, del proyecto, tasas por defecto y la tasa de mora (valor de ejemplo, debe actualizarse) viven en la BD (tablas `empresa` y `proyecto`); la demo los siembra desde `src/config/empresa.ts`. Las cláusulas de la Sección II de la promesa están en `src/config/promesa-clausulas.ts`.

## Estructura

```
src/
  lib/finance/   Motor financiero en TS puro (amortización, pagos, abonos, refinanciación) + tests
  lib/store.tsx  Foto de datos de la BD para las pantallas; las mutaciones van por la Server Action `ejecutar`
  modules/       Reglas de negocio sobre la BD (catálogo, ventas, pagos, lectura, permisos)
  server/        Sesión, autenticación y Server Actions
  db/            Esquema, migraciones y siembra (`seed.ts`)
  mocks/         Datos de ejemplo y plano SVG que usa la siembra de la demo
  components/    UI compartida (Plano, PlanTable, modales)
  app/           Pantallas (Next.js App Router)
```

## Plano desde CAD

El mapa acepta cualquier SVG: colorea cada figura (`path`, `polygon`, `rect`) cuyo `id` coincida con el código del lote (`A-01`, `B-14`…). En `/mapa` → **Descargar SVG del plano** baja el plano actual (sirve de ejemplo del formato), y **Cargar plano SVG** (solo gerencia) reemplaza el plano del proyecto y crea los lotes nuevos que aparezcan.

## Pendiente con la PO

- Refinanciación: hoy es un otrosí con nuevo plazo/tasa sobre el saldo, con opción de capitalizar intereses vencidos.
- Tasa de interés moratorio vigente a usar (art. 884 C. de Co.).
