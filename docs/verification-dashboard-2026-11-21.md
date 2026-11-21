# Dashboard con datos existentes — 21 de noviembre de 2026

## Alcance y resultado

Solicitud: implementar el dashboard discutido, siguiendo la arquitectura actual
y usando los endpoints existentes. Esta ampliación sustituye la decisión de P10
de limitar el panel a navegación. Los 16 pasos de refactorización y los hitos
anteriores no se reabren. Los cambios previos del workspace, incluidos los de
cookies/CSRF del 17/11, se conservaron. Sin dependencias nuevas, cambios backend,
commits, publicaciones ni escrituras de datos de negocio.

El panel incluye tres tarjetas (gramos de drogas, unidades de armas y municiones),
barras mensuales de número de decomisos, mapa, cinco municipios principales,
distribución por número de subregistros, cinco hechos recientes y actividad.
Los accesos autorizados anteriores se conservan debajo. MUI/tema, claro/oscuro,
tabla alternativa mensual y presentación móvil de registros se mantienen.

## Fuentes, unidades y alcance de los datos

Se consultó el OpenAPI local servido por `http://localhost/api/docs?api-docs.json`
y los services actuales; no se dedujeron endpoints nuevos.

| Bloque | Fuente y significado |
| --- | --- |
| Barras, total, ranking y recientes | `GET /confiscation`, páginas de hasta 100, orden `fecha desc` y desempate del servidor por identificador. Conteo de padres únicos por fecha del hecho. Municipio separado por departamento. |
| Tarjetas, distribución y mapa | `GET confiscation/map`, fechas inclusivas y todos los IDs de los catálogos actuales de drogas, armas y municiones. Los tipos se combinan con OR según OpenAPI. |
| Opciones del mapa | Consultas de opciones existentes, con recorrido y validación del catálogo completo. No se presupone que la primera página sea todo el catálogo. |
| Actividad | `GET /activity`, cinco eventos por fecha descendente. Independiente del período analítico, indicado en la interfaz. |

El OpenAPI define `peso` en gramos y `cantidad` en unidades. Las tarjetas no
suman cantidades heterogéneas de presentaciones de drogas; suman su peso.
La distribución compara **número de subregistros**, no gramos con unidades.
Las tarjetas/distribución representan exclusivamente los datos devueltos por
el mapa para los catálogos actuales. No incluyen categorías retiradas ni se
presentan como un total histórico global. Los puntos con coordenadas inválidas
se excluyen de la representación y se informa su número si la API los devuelve.
Los registros coincidentes en una misma coordenada comparten marcador y popup.

Los endpoints `drugGraphIndex`, `weaponGraphIndex` y `ammunitionGraphIndex`
agregan **cantidades de productos**, según su esquema `GraphResponse`;
no se reutilizaron sus cifras como número de hechos. Las barras del nuevo panel
cuentan cada decomiso una sola vez y rellenan con cero los meses ausentes.
Las etiquetas incluyen año. Los recientes se ordenan por fecha del hecho,
sin equipararla con la fecha de alta.

## Arquitectura y límites

- `confiscation/services/confiscationOverviewService.ts`: lectura paginada,
  validaciones y proyección tipada. No usa React/Redux/Query ni efectos visuales.
  Corta al encontrar fechas anteriores al intervalo. Rechaza duplicados,
  fechas/orden inválidos, metadatos cambiantes, última página incompleta,
  fallos de páginas y lectura superior a **20 peticiones**. Ninguno de esos
  errores publica un agregado parcial. La señal se comprueba entre páginas y
  se pasa al service HTTP existente.
- `confiscation/queries/confiscationOverviewQueries.ts`: caché por intervalo bajo
  el prefijo `confiscation`; las mutaciones existentes del padre la invalidan.
  Mapa conserva sus consultas/claves e invalidación de padres/subdecomisos.
  Se heredan vigencia, reintentos y recargas del QueryClient vigente.
- `map/services/mapOverview.ts`: adaptación de unidades, conteos y coordenadas;
  sin estado remoto adicional ni copia de resultados en Redux.
- Hook de pantalla para el período local; React Hook Form para su edición y
  validación. El intervalo comprende doce meses hasta el mes elegido. El actual
  termina hoy y se identifica como incompleto. No modifica los filtros Redux
  compartidos entre las vistas de mapa y gráficos.
- `dashboard.view` continúa siendo independiente. Resumen/recientes exigen
  `confiscation.view`; mapa/tarjetas/distribución, `map.view` y sus dependencias
  actuales; actividad, `activity.view`. Se montan solo los consumidores permitidos.
  No hay sesión nueva, bypass de roles ni permisos en la caché. La limpieza
  y cancelación de sesión existentes siguen aplicándose.
- Gráfico y Leaflet cargados con `React.lazy` solo cuando corresponde mostrarlos.
  Se desactiva la animación de `fitBounds` para evitar un callback de zoom después
  del desmontaje durante cambios rápidos de período.
- Ajuste mínimo compartido: título de la barra superior con `noWrap`, para
  conservar espacio de controles en pantallas pequeñas. Se preservaron los
  cambios previos de logout de `GraphLayout`.

**Límites:** no hay agregación mensual/territorial en el backend disponible.
Esta implementación requiere varias lecturas del listado, sin consultas por
cada hijo ni descargas de imágenes. El límite de veinte páginas también puede
alcanzarse al buscar períodos antiguos, debido a registros posteriores. Entonces
se informa el error y se mantienen disponibles los listados. Una ampliación
backend con agregaciones por intervalo resolvería ese límite y el coste de las
recargas; queda fuera de esta tarea. La paginación no es una instantánea
transaccional: se detectan inconsistencias observables, sin garantizar aislamiento
frente a todas las escrituras simultáneas. Las fuentes de lista/mapa tienen
coberturas diferentes, expresadas en la interfaz.

## Verificación

- `npm test`: **283/283**, sin fallos. Incluye ocho pruebas nuevas (grupo y siete
  subpruebas) de fechas/año bisiesto, meses vacíos, homónimos, recientes,
  integridad, errores, límite, unidades, caché, invalidación y cancelación.
- `npm run lint`: correcto; `npm run build`: TypeScript y producción correctos.
  El artefacto incremental generado se restaura a su contenido anterior.
- Playwright MCP, script conservado en `tests/browser/dashboard.js`, sobre
  preview de producción `http://localhost:4176`, API/sesión/teselas simuladas:
  **ocho grupos aprobados**, sin excepciones JS ni avisos de consola. Incluye
  permisos insuficientes sin lecturas, métricas y tabla mensual, mapa por teclado
  y enlace al detalle, períodos comunes, error/reintento/vacío, respuesta antigua
  distinta liberada tras cambiar de período y cambio de permisos. Capturas de
  escritorio claro/oscuro y móvil; comprobado ancho de 1440, 390 y 320, sin
  desbordamiento horizontal del documento y con logout dentro del viewport.
- Lectura con API local real en desarrollo `http://localhost:5174`: login con
  acceso demo precargado, contrato de páginas/catálogos y dashboard. Se observaron
  **936 hechos** entre 01/12/2025 y 21/11/2026 y **448 coincidencias** del mapa.
  Son observaciones de ese entorno, no estadísticas oficiales ni una auditoría
  independiente del conjunto de datos. Sin errores/avisos en la consulta de
  consola de ese recorrido. No se guardaron datos personales en capturas.
- Se corrigió una excepción Leaflet `_leaflet_pos` detectada en el primer
  recorrido al desmontar durante un zoom animado. Recorrido completo posterior
  aprobado con `animate: false`. Las primeras iteraciones también requirieron
  acotar selectores a ranking, barras no vacías y popup; esos fallos eran del
  script de verificación. La inspección visual motivó títulos/acciones apilados
  y registros en tarjetas para móvil, y etiquetas alternadas del eje mensual.

Capturas finales sintéticas, inspeccionadas visualmente:
[escritorio](screenshots/dashboard-desktop-2026-11-21.png),
[oscuro](screenshots/dashboard-dark-2026-11-21.png),
[móvil](screenshots/dashboard-mobile-2026-11-21.png).
Las teselas llevan el rótulo «Tesela simulada»; no representan cartografía real.

Versiones resueltas en lockfile: React 19.3.1, MUI 6.4.7, TanStack Query 5.107.1,
Recharts 3.3.0 y React Leaflet 5.0.0. Se aplicaron las skills locales de React y
composición, usando concurrencia donde no hay dependencias e importación diferida
compatible con Vite. Context7 proporcionó documentación de Query v5, pero no una
versión fijada 5.107.1; se contrastó con los tipos instalados y la documentación
oficial de [cancelación](https://tanstack.com/query/latest/docs/framework/react/guides/query-cancellation).
No se aplicaron APIs de Next.js ni se cambiaron dependencias.

No se acredita despliegue público, accesibilidad WCAG completa, lectores de
pantalla ni pruebas exhaustivas de concurrencia transaccional del backend.
Los recorridos históricos P10 que exigían cero consultas para todos los perfiles
quedan como referencia de la versión anterior; este script cubre la nueva
conducta y mantiene cero lecturas de dominios para `dashboard.view` aislado.
