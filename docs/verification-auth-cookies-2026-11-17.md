# Autenticación Laravel por cookies — 17 de noviembre de 2026

Tarea independiente solicitada mediante contrato adjunto. No reabre los 16 pasos
cerrados ni avanza el plan de portafolio. Workspace inicialmente limpio; sin
dependencias nuevas, cambios de backend, commits, push o despliegues.

## Actualización tras corregir `/me` en backend

Verificación posterior del 17 de noviembre, tras el aviso del propietario:
**el pendiente de estructura e integración de `/me` queda cerrado**. La respuesta
real ahora contiene `user`, `roles` y `permissions`: usuario con nombre/correo,
arrays de nombres string sin duplicados (1 rol y 73 permisos en la cuenta usada),
sin `token`/`access_token` ni emisión de cookie JWT en las respuestas comprobadas.

Se actualizó `tests/browser/auth-cookie-real.js` para exigir el nuevo contrato y
comprobar que **Actualizar permisos** hace `/me` sin rotar. Cuatro grupos reales
aprobados desde localhost:5174: CSRF/login, permisos sin refresh, recarga con
`/me` y refresh para obtener duración, logout y eliminación de cookie. Siete
respuestas observadas: `/me` anónimo 401, CSRF 204, login 200, dos `/me` 200,
refresh 200 y logout 200. Tres POST con CSRF; cero excepciones de página.

No fue necesario cambiar la lógica de aplicación: ya admitía este envelope y
consume sus roles/permisos en las comprobaciones pasivas, manuales y ante 403.
Se reutilizan las 272 pruebas Node y el build del mismo código de aplicación;
lint se ejecuta de nuevo por cambiar el script de prueba. No se alteraron roles,
permisos ni usuarios en el servidor. La recomputación tras asignar/revocar y las
garantías internas de caché requieren las pruebas del backend o un ensayo
específico; no se deducen de recibir el nuevo envelope.

Los apartados siguientes conservan el diagnóstico inicial: las referencias al
`/me` sin permisos y a esa ampliación pendiente son históricas y quedan
sustituidas por esta actualización. Los límites de producción, CORS, cuotas y
sincronización entre pestañas conservan su estado anterior.

## Comportamiento implementado

- `src/api/graphdataApi.ts`: credenciales y XSRF centralizados. Axios lee la cookie
  actual y la decodifica en cada petición; no se conserva una copia. Base local
  `http://localhost/api`, endpoints relativos sin duplicar `/api`. La geocodificación
  sigue usando su cliente independiente.
- Login y registro hacen `GET /csrf-cookie` antes del POST. Solo envían sus campos
  permitidos. Se valida la respuesta con `token_type: bearer`, `expires_in > 0`,
  usuario, roles y permisos. No se lee el JWT ni se guarda en almacenamiento web.
- Recuperación: `GET /me` comprueba la cookie y luego `/refresh` obtiene permisos
  y una duración conocida; `/me` por sí solo no entrega la duración. Un 401 acaba
  en login. Otros fallos iniciales conservan la pantalla de error con reintento.
- Redux conserva la sesión única y dos fechas serializables: vencimiento y
  renovación. Se calculan desde el inicio de la petición y `expires_in`, con un
  margen del 10 % limitado a 60 segundos; no se presupone una hora de vigencia.
- Renovación programada y comprobación al recuperar foco, conexión o visibilidad.
  Si ya venció, se cierra la sesión local sin intentar renovar. Petición pendiente
  compartida por store, timeout de diez segundos, limpieza de listeners/timers,
  cancelación y protección de respuestas retiradas conservadas. Un fallo no
  inicia un bucle: requiere recuperación explícita o nueva autenticación.
- 401 autenticado retira sesión y cachés sin renovar ni repetir la operación.
  403 conserva su mensaje de autorización y solo solicita `/me`, agrupado y
  limitado como antes. Nunca reenvía la escritura denegada.
- 419 solicita una nueva cookie CSRF, agrupando recuperaciones simultáneas;
  rechaza la operación original y pide repetirla explícitamente. No reenvía
  lecturas ni escrituras. Si la recuperación falla se conserva el error original.
- 422 conserva mensajes por campo. 429 tiene mensaje propio y, cuando JavaScript
  puede leer `Retry-After`, bloquea nuevas solicitudes del cliente durante ese
  plazo (segundos o fecha HTTP), sin programar reenvíos. El bloqueo es conservador
  para todo este cliente porque varios endpoints comparten cuota.
- Logout espera respuesta; el layout muestra el error HTTP y permite reintentar,
  bloqueando doble clic y actualización de permisos mientras está pendiente.
  Las otras pantallas de recuperación conservan sus controles de error existentes.

## Permisos y contrato real de `/me`

El servidor local devuelve `/me` como usuario directo con `name` y `email`, sin
roles ni permisos. El service admite esa forma y un envelope con `user`, `roles`
y `permissions`. No inventa autorización a partir de roles ni borra permisos por
omisión de campos. Una identidad distinta sin autorización completa obliga a
autenticarse; no hereda permisos de la cuenta anterior.

La comprobación pasiva y la posterior a 403 conservan la última autorización
conocida cuando `/me` no la entrega. Login, registro y renovación sí actualizan
usuario/roles/permisos. **Actualizar permisos** solicita `/me` y, si faltan esos
campos, hace un refresh explícito todavía dentro de vigencia. Se conservan los
guards y las fronteras de revisión/cancelación de P05.

**Límite real:** la detección automática de cambios de permisos de P05 ya no
puede acreditarse cada minuto con el `/me` actual. Para recuperarla sin rotar
JWT en cada comprobación, el backend debe devolver en `GET /api/me`:

```json
{
  "user": { "name": "Nombre", "email": "usuario@example.test" },
  "roles": [],
  "permissions": []
}
```

Las listas deben ser los nombres efectivos actuales, incluidos permisos directos
y de roles. El frontend ya admite esa respuesta. No se solicita este ajuste como
si estuviera aplicado. El backend sigue tomando la decisión de autorización.
El informe P05 describe la política histórica anterior a esta tarea.

## Configuración y comprobaciones reales

`.env` ignorado y `.env.template` apuntan a `http://localhost/api`; medios a
`http://localhost/storage`. Vite intentó 5173/5174 ocupados y arrancó esta sesión
en **http://localhost:5175**. También había una app del mismo workspace accesible
en **http://localhost:5174**, usada para la integración real.

Sondeos HTTP con Origin explícito:

| Origin | GET CSRF | Allow-Origin | Allow-Credentials |
| --- | --- | --- | --- |
| `http://localhost:5173` | 204 | mismo origen | true |
| `http://localhost:5174` | 204 | mismo origen | true |
| `http://localhost:5175` | 204 | ausente | ausente |
| `http://127.0.0.1:4175` | 204 | ausente | ausente |

La petición de navegador desde 5175 falló por CORS; no por indisponibilidad de
Laravel. La comprobación HTTP directa aisló la causa. Para usar 5175 junto a
los orígenes locales confirmados, el valor concreto a configurar en backend es:

```dotenv
CORS_ALLOWED_ORIGINS=http://localhost:5173,http://localhost:5174,http://localhost:5175
```

También se puede trabajar en 5173/5174 sin ampliar esa lista. No se ha cambiado
el backend. No añadir `127.0.0.1` por equivalencia: es otro host para las cookies.
El sondeo a 127.0.0.1:4175 solo comprueba la respuesta CORS a ese Origin, no que
exista un frontend escuchando allí.

Cookies reales de localhost: `token` y `laravel_session` HttpOnly; `XSRF-TOKEN`
legible; las tres con path `/`, SameSite Strict y Secure false en HTTP local.
JavaScript no ve `token`. Los puertos distintos conservan el mismo host y sitio;
la cookie CSRF sí se puede leer desde la SPA. Valores locales compatibles, si
se necesita reproducir esa configuración Laravel:

```dotenv
SESSION_DOMAIN=null
SESSION_PATH=/
SESSION_SAME_SITE=strict
SESSION_SECURE_COOKIE=false
```

Son valores propuestos para cookies del host local, no una lectura del `.env`
del backend. Las cookies JWT deben usar atributos coherentes con esas cookies.
En producción HTTPS, `SESSION_SECURE_COOKIE=true`. Faltan los dominios reales de
SPA/API para dar `SESSION_DOMAIN`, orígenes CORS y política de sitio definitivos.

En `config/cors.php`, las capacidades necesarias son:

```php
'paths' => ['api/*'],
'allowed_methods' => ['*'],
'allowed_headers' => ['*'],
'exposed_headers' => ['Retry-After', 'X-RateLimit-Limit', 'X-RateLimit-Remaining'],
'supports_credentials' => true,
```

`allowed_origins` debe consumir los orígenes completos configurados, sin `*`.
Se verificó que el entorno local **ya expone** esas tres cabeceras y admite
credenciales para 5173/5174. No se afirma que ese fragmento se haya aplicado.
Las primeras simulaciones omitían la exposición de Retry-After: el navegador no
podía leerlo y el ensayo falló correctamente; se corrigió el fixture CORS.

Si SPA y API están en dominios que no comparten una cookie legible, activar
`withCredentials`/`withXSRFToken` no lo resuelve. Se necesita servir/proxyar API
bajo el mismo origen, o acordar con backend otra entrega explícita del token
CSRF. Con subdominios compatibles, el dominio padre y path `/` deben permitir
leer XSRF desde la SPA, manteniendo JWT HttpOnly. No hay datos para proponer un
dominio padre concreto de producción. No confundir CORS con SameSite.

## Verificación

- **272/272 pruebas Node**, `npm run lint -- --max-warnings=0` y build aprobados
  sobre el código final. Pruebas nuevas de CSRF/TTL/deduplicación, expiración tras
  suspensión, respuestas tardías, cambio de identidad, 401, 419, Retry-After y
  actualización explícita. Cobertura anterior de sesión/permisos conservada y
  fixtures adaptados a CSRF y al nuevo endpoint.
- Playwright MCP realmente operativo. Ocho grupos simulados aprobados en
  `tests/browser/auth-cookie-contract.js`: error/reintento 419 sin reenviar,
  422, 429 y espera, renovación automática con TTL de cuatro segundos, permisos
  explícitos, recarga, logout fallido/reintento, registro/logout con CSRF actual.
  Once POST con cabecera CSRF decodificada comprobada, tres refresh (timer,
  manual y recarga), cero excepciones y cero errores de consola inesperados.
  Se aceptan únicamente los errores de recurso HTTP provocados por el ensayo.
- Integración real aprobada en `tests/browser/auth-cookie-real.js` desde 5174:
  `/me` anónimo 401; CSRF 204; login 200; `/me` y refresh manual 200; recarga
  con `/me` y refresh 200; logout 200. Los cuatro POST llevan CSRF. JWT HttpOnly
  inaccesible a JS y cookie eliminada tras salir. Cero excepciones de página.
  Cuenta demo precargada existente; no se exportan valores privados ni cookies.
- No se crearon cuentas ni registros reales. Registro, fallos 419/422/429 y
  vencimiento corto se simularon. No se esperó una hora ni se agotó la ventana
  máxima real de renovación. Revocación del JWT anterior en servidor y cuotas
  exactas no se infieren de los resultados anteriores.
- Deduplicación/cooldown de este frontend por store; no hay coordinación de
  renovación ni difusión de expiraciones entre pestañas independientes. Los
  navegadores pueden suspender timers; al reanudar se contrasta la fecha absoluta.
  No se acredita sincronización entre varias pestañas ni entre distintos orígenes.
- No hay verificación de producción. P14 sigue parcial. Cancelar una escritura
  cliente no demuestra que el servidor la haya deshecho.

## Archivos y fuentes

Aplicación: `src/api/{graphdataApi,apiErrors,authorizationEvents}.ts`,
`src/modules/auth/services/authService.ts`, `types.ts`, `slices/authSlice.ts`,
`thunks/{aurthThunks,refreshAuthorization}.ts`, `hooks/useAuthorizationRefresh.ts`
y `src/shared/layout/GraphLayout.tsx`.

Pruebas: `tests/auth-cookie-contract.test.mjs`, `auth.test.mjs`,
`api-errors.test.mjs`, `live-authorization.test.mjs`, `query-session.test.mjs`
y los dos scripts de navegador enlazados arriba. Documentación: este informe,
AGENTS, plantilla de entorno y progreso de refactorización. El artefacto
`tsconfig.app.tsbuildinfo` se restaura al contenido inicial tras comprobar build.

Versiones resueltas: Axios **1.21.0**, React **19.3.1**, Zod **4.6.7**, RTK **2.6.1**.
Skill React aplicada a suscripciones y limpieza, sin SWR ni APIs de Next.js.
Context7 verificó [configuración Axios](https://github.com/axios/axios/blob/v1.x/docs/pages/advanced/request-config.md)
y [Zod 4.6.7](https://github.com/colinhacks/zod/blob/v4.6.7/packages/docs/content/api.mdx).
Context7 no ofreció un identificador exacto Axios 1.21.0; se contrastaron tipos,
`lib/helpers/resolveConfig.js` y `cookies.js` de la instalación local: ambas opciones
soportadas, lectura por petición y decodificación URI. Las cabeceras reales se
comprobaron además con el adaptador de navegador, no solo con mocks de Axios.
