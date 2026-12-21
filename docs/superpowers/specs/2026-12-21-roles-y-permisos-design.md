# Roles y permisos configurables — diseño

## Intención

Gemma quiere decidir desde el propio sistema qué módulos ve y opera cada rol, sin depender del equipo de desarrollo. Dos roles tienen acceso total (Gerencia y Administrador) y desde ellos se configuran los demás. Para eso los roles y los módulos tienen que estar definidos con claridad.

## Objetivos

- Rol nuevo **Administrador**, con acceso total igual que Gerencia.
- Pantalla **Configuración → Roles y permisos** (solo Gerencia y Administrador) con una tabla módulo × rol y tres niveles por celda: **Sin acceso / Ver / Ver y operar**, más casillas para acciones delicadas.
- Los permisos se aplican en todas partes: menú, páginas (404 sin acceso), botones y acciones del servidor.
- Arranca con los permisos de hoy: nada cambia hasta que alguien edite la tabla.
- Todo cambio queda en la bitácora (antes/después).

## No objetivos

- Permisos por usuario individual (son por rol).
- Módulos de contabilidad (DIAN, nómina, bancos): se agregarán como filas cuando existan.
- Recortar los datos que el navegador recibe según el módulo (ver «Límites»).

## Anti-objetivos

- Que alguien se quede sin acceso a la configuración (los roles totales no se editan).
- Que un rol configurable pueda darse más permisos a sí mismo (Usuarios y Roles y permisos son exclusivos de los roles totales).

## Roles

| Rol | Tipo |
|---|---|
| Gerencia | Total, fijo |
| Administrador | Total, fijo (nuevo) |
| Asesor | Configurable |
| Cartera | Configurable |
| Contabilidad | Configurable |

**Pendiente de la PO:** si la lista de roles es fija (estos cinco) o si Gemma debe poder crear roles nuevos (p. ej. «Jurídica»). Este diseño asume lista fija.

## Módulos y qué significa cada nivel

| Módulo | Ver | Ver y operar | Hoy: Asesor / Cartera / Contabilidad |
|---|---|---|---|
| Inicio (tablero) | Ve el tablero | — (solo Ver) | Ver / Ver / Ver |
| Mapa de lotes | Ve el mapa y el detalle del lote | + separar y liberar separaciones | Operar / Ver / Ver |
| Lotes | Ve la lista | + editar lotes | Ver / Ver / Ver |
| Clientes | Ve la lista y fichas | + crear y editar clientes | Operar / Operar / Ver |
| Nueva promesa | — | Crear ventas (promesas) | Operar / Sin / Sin |
| Ventas y cartera | Ve ventas y su detalle | + registrar pagos y abonos, marcar promesa firmada | Ver / Operar / Ver |
| Tabla de amortización | Usa el simulador | — (solo Ver) | Ver / Ver / Ver |
| Empresa | Ve los datos | + editar | Sin / Sin / Sin |
| Proyecto (plano, etapas, condiciones) | Ve la configuración | + editar, crear proyectos, etapas | Sin / Sin / Sin |
| Bitácora | Ve la bitácora | — (solo Ver) | Sin / Sin / Ver |
| Usuarios | Exclusivo de roles totales | | — |
| Roles y permisos | Exclusivo de roles totales | | — |

Casillas aparte (acciones delicadas, por rol):

| Casilla | Requiere | Hoy |
|---|---|---|
| Ver ventas de todos los asesores (si no, solo las propias) | Ventas: Ver | Cartera, Contabilidad |
| Reversar pagos | Ventas: Operar | nadie |
| Refinanciar | Ventas: Operar | nadie |

Reglas: una casilla sin su requisito no aplica (y la pantalla la deshabilita). Bajar un módulo a «Sin acceso» desmarca sus casillas. Si un rol no tiene Inicio, al entrar va al primer módulo que sí tenga.

## Cómo se construye (decisiones de desarrollo)

- **Datos:** tabla `permiso_rol (rol, clave)` con una fila por permiso concedido; claves como `mapa.ver`, `mapa.operar`, `ventas.todas`, `pagos.reversar`. La migración siembra los permisos de hoy. Los roles totales no se guardan: siempre tienen todo.
- **Motor:** las acciones actuales (`vender`, `pago.registrar`, …) se traducen a claves de módulo; `puede`/`exigir` consultan los permisos del rol cargados una vez por petición junto con la sesión y viajan al navegador con los datos, así el menú y los botones usan la misma fuente. Si no hay permisos cargados (pruebas), se usa la tabla por defecto.
- **Administrador:** se agrega al tipo `Rol`, a Better Auth como rol administrador de usuarios y a todos los puntos donde hoy se compara con `"gerencia"` (p. ej. liberar separación ajena).
- **Pantalla:** tabla con selector por celda y casillas; columnas de Gerencia y Administrador visibles en «Total», no editables; botón Guardar; registro en bitácora con antes/después por rol.
- Los cambios aplican en la siguiente acción de cada usuario conectado (se leen en cada petición).

## Límites

- Ocultar un módulo lo saca del menú, devuelve 404 en sus páginas y bloquea sus acciones en el servidor; los datos generales que la app carga (lotes, clientes, ventas permitidas) siguen llegando al navegador como hoy. Recortarlos por módulo queda para después si se necesita.

## Enfoques considerados

1. **Niveles por módulo + casillas delicadas (elegido):** simple de entender para Gemma, cubre los casos reales.
2. **Solo ver/no ver por módulo:** descartado por la PO; no distingue consultar de operar.
3. **Matriz de todas las acciones:** más flexible pero difícil de usar y fácil de dejar incoherente.

## Lo que queda al constructor

Nombres internos, forma exacta de la pantalla, mensajes de error, orden de las filas.
