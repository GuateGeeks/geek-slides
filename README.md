# Geek Slides — Entregas 1, 2 y 3

Presentaciones interactivas: el presentador importa un JSON, abre una sesión con código y QR, los participantes se unen desde el móvil, el panel navega, el proyector (Reveal.js) lo sigue, y las actividades (opción múltiple, texto libre moderado y escala) muestran resultados publicados o en vivo. Todo corre contra la **Firebase Emulator Suite** (proyecto `demo-geek-slides`); no se usa ningún recurso real.

La Entrega 2 añade texto libre moderado, escala, reportes con exportación CSV/JSON, la lista «Mis sesiones» y retención de 30 días con borrado manual y programado.

La Entrega 3 convierte la app en la herramienta del taller «IA en tus manos»: cinco tipos de actividad nuevos, cronómetro, equipos con misión, tabla de puntos, gráficas nuevas, tema visual nuevo y la charla completa en JSON (ver [Entrega 3](#entrega-3)). **La Entrega 3 no está desplegada:** el sitio publicado sigue con la versión anterior hasta que se despliegue esta rama.

Documentos: diseños aprobados en `docs/superpowers/specs/2026-11-30-geek-slides-entrega-1-design.md`, `...-entrega-2-design.md` y `2026-12-02-geek-slides-entrega-3-design.md`, planes en `docs/superpowers/plans/`.

## Requisitos

- Node.js >= 22.12 (probado con 22.23.4 vía nvm), npm 10.
- Java >= 21 (los emuladores de Firestore/Database lo necesitan; probado con OpenJDK 25).
- Firebase CLI: se instala como **devDependency local** (`firebase-tools` ^15); no hace falta el binario global. Ver «Decisiones».
- Para pruebas e2e: navegador de Playwright (`npx playwright install chromium`).

## Instalación

```bash
npm install
cp .env.example .env     # valores de demostración, sin secretos
npx playwright install chromium   # solo para e2e
```

`.env` (todas opcionales; valores por defecto en `.env.example`):

| Variable | Uso |
|---|---|
| `VITE_FIREBASE_PROJECT_ID` | `demo-geek-slides` (el prefijo `demo-` impide tocar recursos reales) |
| `VITE_FIREBASE_API_KEY` | `demo-api-key` |
| `VITE_USE_EMULATORS` | `true` por defecto; `false` desactiva la conexión a emuladores |
| `VITE_EMULATOR_HOST` | host de los emuladores (por defecto `localhost`) |
| `VITE_PUBLIC_BASE_URL` | base de las URLs/QR de unión (por defecto `location.origin`) |

## Ejecutar en local

Terminal 1 (compila las Functions y arranca Auth, Firestore, Database, Functions, Storage y la UI en http://localhost:4000):

```bash
npm run emulators
```

Terminal 2:

```bash
npm run dev      # http://localhost:5173 (escucha en 0.0.0.0)
```

## Recorrido manual de demostración

1. Abre http://localhost:5173/presentations. Pulsa «Inicia sesión con Google»; en el popup del emulador: «Add new account» → «Auto-generate user information» → «Sign in with Google.com».
2. «Importar presentación (JSON)» y elige `examples/presentacion-demo.json`. Aparece «Presentación importada».
3. «Crear sesión» en «IA en la educación». Llegas al panel `/control/<id>` con el código de 6 caracteres y el QR.
4. Pulsa «Abrir proyector» (o ve a `/present/<id>` en la misma sesión de navegador).
5. En otras ventanas (idealmente de móvil, o ventanas de incógnito distintas) abre `/join`, escribe el código y un alias opcional.
6. Panel: «Iniciar» (móviles: «Mira la pantalla principal») → «Siguiente» (la pregunta aparece en móviles y el proyector muestra «Entra en <url> con el código XXXXXX»).
7. Los participantes responden. El panel muestra «Respuestas: N» y «Conectados (aprox.): N».
8. «Publicar resultados» muestra las barras en el proyector. El demo trae `settings.liveResults: true`, así que las barras se actualizan solas; al apagar «Resultados en vivo en el proyector» el servidor congela en ese momento los conteos actuales (también para los móviles); desde ahí solo cambian con «Actualizar resultados».
9. Texto libre (con aprobación): navega a la actividad de texto, los participantes envían textos; llegan **pendientes** al panel y no aparecen en proyector ni móviles hasta pulsar «Aprobar». Con «Publicar resultados» solo se muestran los aprobados.
10. «Aprobar textos automáticamente»: enciéndelo y los textos **nuevos** entran aprobados (los pendientes existentes siguen pendientes).
11. Escala: en la actividad de escala los participantes eligen un valor (botones o deslizador); el panel y el proyector muestran barras y «N respuestas · media X».
12. «Cerrar actividad» (móviles: «La actividad se cerró») y «Finalizar» (pide confirmación; móviles: «La sesión terminó. ¡Gracias por participar!», proyector: «Gracias»).
13. Con la sesión finalizada, «Ver reporte» (o «Reporte» en `/presentations`) abre `/reports/<id>`: revisa las respuestas por actividad.
14. «Descargar CSV» (y JSON) guarda el archivo; «Borrar sesión» (con confirmación) elimina todos los datos y los dispositivos abiertos muestran «La sesión ya no existe».

## Entrega 2

### Moderación de texto libre

- Cada texto tiene un estado `pending`, `approved` o `hidden`. Por defecto (modo con aprobación) un texto nuevo entra como **pendiente** y no se muestra en el proyector ni en los teléfonos hasta que el presentador lo apruebe.
- El interruptor del panel «Aprobar textos automáticamente» (inicial desde `settings.autoApproveText` del JSON, apagado por defecto) hace que los textos **nuevos** entren aprobados. Encenderlo **no** aprueba los pendientes existentes.
- En el panel: «Pendientes (N)» y «Aprobados (N)» con botones «Aprobar»/«Ocultar», y «Ocultos (N)» (plegado) con «Aprobar». No hay vuelta a pendiente.
- **Un texto oculto sigue oculto aunque su autor lo edite** (con `allowUpdate`), para que nadie evada una ocultación editando un carácter; el presentador puede aprobarlo de nuevo. Si el autor edita un texto pendiente o aprobado, el nuevo texto toma el estado del modo vigente en ese momento.
- Resultados públicos: solo aprobados, el más reciente primero, máximo 30, con `id` opaco (no revela el UID) y nunca alias. Todo texto se renderiza como texto plano (nunca HTML). Moderar es posible mientras la sesión exista, incluso finalizada.
- **`updatedAt`:** cada comando del presentador (`controlSession`) y cada moderación que cambia un estado actualiza `updatedAt` de la sesión (reinicia el plazo de retención).
- **En la interfaz se modera la actividad actual:** para moderar una anterior, navega de vuelta a su slide.
- **Moderar con resultados visibles sube la revisión** del estado público; si a la vez se pulsa «Siguiente» desde otra pestaña o muy seguido, puede aparecer el aviso de «otra pestaña» y hay que pulsar «Siguiente» una segunda vez.

### Escala

En el teléfono, hasta 11 valores se muestran como botones; con más, un deslizador con el valor visible. Resultados (panel, proyector, teléfonos): barra por valor y «N respuestas · media X». Soporta pasos decimales y rangos negativos; el tope de 100 pasos tolera coma flotante.

### Reportes y exportación

- `/reports/:sessionId` (solo el dueño): título, estado, fechas, y por actividad las respuestas (barras o, en texto libre, todos los textos agrupados por estado; sin alias en pantalla). Botones «Descargar CSV», «Descargar JSON» y «Borrar sesión». Se llega desde «Mis sesiones» (enlaces «Panel»/«Reporte» en `/presentations`) o con «Ver reporte» en el panel de una sesión finalizada.
- **CSV:** UTF-8 con BOM, RFC 4180, separador coma, columnas `actividad_id,pregunta,tipo,participante,alias,valor,moderacion,creado,actualizado`; fechas ISO 8601 UTC; opciones múltiples unidas con ` | `; `moderacion` solo en texto libre. Participantes como `Participante N` por orden de admisión (nunca el UID).
- **Escape de fórmulas:** las celdas que empiezan por `=`, `+`, `-`, `@`, tabulador o retorno de carro se prefijan con `'`. **Excepción:** una celda que es un número simple (p. ej. `-1` o `2.5`) no se prefija, porque un número no puede ser fórmula y así las escalas negativas se exportan como números.
- **JSON:** `{session, presentation, activities: [{id, prompt, type, config, results, responses: [...]}]}`.

### Retención y borrado

- **Regla:** se borra toda sesión cuyo `updatedAt` tenga más de 30 días (finalizar y moderar lo actualizan; los envíos de asistentes no). Para sesiones finalizadas equivale a «30 días después de finalizar». También se borran recibos globales con más de 30 días y `rateLimits` vencidos.
- **Borrado manual:** «Borrar sesión» en `/reports`, solo con la sesión finalizada y con confirmación (`window.confirm`); borra miembros, respuestas, estado público, código de unión y la presencia en RTDB. Los dispositivos abiertos muestran «La sesión ya no existe».
- **Tarea programada `retentionCleanup`:** diaria a las 03:00 `America/Guatemala` (`onSchedule`). **No corre en los emuladores** (nunca se desplegó). Su rutina `runRetentionCleanup(nowMs)` (`functions/src/retention/retentionCleanup.ts`) se prueba directamente contra emuladores en `tests/integration/retention.test.ts`, invocándola con un `nowMs` simulado 30+ días después de crear los datos.
- **Aviso en `/join`:** «Guardamos tu alias opcional y tus respuestas hasta 30 días después de la sesión.»

### Diferencias respecto a la especificación (diseño §13)

1. La retención se cuenta desde la última actividad de la sesión (`updatedAt`), que para sesiones finalizadas es el final.
2. La moderación es posterior en modo automático (el modo por defecto modera antes de proyectar; el automático es opción explícita).
3. La tarea programada no se ejecuta en emuladores; se prueba su rutina.

Decisiones adicionales: moderar con la misma decisión no actualiza `updatedAt`; un teléfono abierto cuando se borra la sesión recibe `permission-denied` en el estado público (las reglas dependen del documento borrado) y, si ya había leído el estado, lo interpreta como «La sesión ya no existe». Para el panel, el proyector y `/reports`, la regla de lectura de `sessions/{sid}` permite `get` a cualquier usuario autenticado cuando el documento no existe (los ids son aleatorios y no se revela nada), así que muestran «La sesión ya no existe». La tarea de retención registra (solo id y código) y omite las sesiones cuyo borrado falla, sin abortar la corrida. «Mis sesiones» muestra las 50 más recientes.

## Entrega 3

> **Nada de esta entrega está desplegado todavía.** El sitio publicado (proyecto `geek-slides`, alias `prod` de `.firebaserc`) sigue con la versión anterior hasta que el responsable despliegue esta rama. Todo lo de esta sección se probó solo contra los emuladores.

### Qué se agregó

- **Tema visual nuevo** (provisional, sin marca de GuateGeeks): proyector y teléfono en fondo oscuro de alto contraste; panel y reportes claros con los mismos colores. Las tipografías (Bricolage Grotesque y Atkinson Hyperlegible Next) van dentro del paquete: el proyector no necesita internet para verse bien. Los colores están en `src/styles/theme.css`.
- **Proyector:** sala de espera con título, QR grande, dirección, código y «N conectados»; en vivo, el slide según su `layout` y una barra inferior con dirección, código, QR pequeño y «N respuestas» mientras hay una actividad abierta. Los resultados salen en un panel lateral (barras, dona, escala, voto) o casi a pantalla completa (nube, plano de pines, galería de entregas, tabla de puntos).
- **Teléfono:** el título del slide, las instrucciones para el teléfono y botones a herramientas externas que se abren en otra pestaña (también los enlaces escritos dentro de las instrucciones); debajo, la actividad. Arriba, el equipo de la persona y el cronómetro; la tarjeta «Tu misión» cuando hay equipos.
- **Cronómetro:** el presentador lo lanza con la duración sugerida del slide o con 1, 2, 5 o 10 minutos, y lo ven proyector y teléfonos. Se pone ámbar con 2 minutos o menos, rojo con 10 segundos y dice «¡Tiempo!». Sigue corriendo al cambiar de slide. Las actividades con `timeLimitSeconds` muestran su propia cuenta atrás.
- **Cinco tipos de actividad nuevos:** nube de palabras (moderada; «Ágil», «agil» y « AGIL » cuentan como una), quiz con respuesta correcta y puntos (la respuesta correcta no llega a ningún teléfono hasta publicar, y publicar cierra el quiz), pin sobre un plano, voto entre equipos (por defecto no se puede votar por el equipo propio) y entrega de un enlace por equipo (moderada; el proyector la muestra como galería con un QR por equipo).
- **Gráficas nuevas:** dona para opción múltiple (`resultMode: "donut"`) y comparación antes/después en escalas (`compareWith`): dos series, la media de cada una marcada bajo el eje y la diferencia con signo.
- **Equipos:** el presentador pulsa «Formar equipos» y el servidor reparte al azar y parejo a las personas conectadas; cada teléfono muestra su equipo (color, número y nombre) y su misión, y el proyector avisa «Equipos formados: mira tu teléfono». Quien entra después cae en el equipo más pequeño.
- **Tabla de puntos:** un slide con `scoreboard: true` muestra los 5 mejores puntajes del quiz («Participante N»; los alias solo si el presentador enciende «Mostrar alias en la tabla del proyector» tras revisarlos en la vista previa privada del panel) y el promedio por equipo.
- **Panel:** lista de todos los slides para saltar a cualquiera (con minuto planificado y tipo de actividad), reloj de ritmo («Vas en 37 min · plan 35»), cronómetro, tarjeta de equipos, atajos ← → y moderación para los tres tipos con texto (texto libre, nube y entregas, con el enlace de cada entrega para abrirlo antes de aprobar).
- **Reportes:** etiquetas y resultados de todos los tipos; el CSV agrega al final la columna `equipo` (nombre del equipo o vacío) y el JSON incluye `teams` y `teamId` por respuesta.

Compatibilidad: solo se agregaron campos **opcionales** (`schemaVersion` sigue en 1). Las presentaciones y sesiones creadas antes abren sin migrar nada.

### Campos nuevos del JSON

Todos opcionales. Por slide:

| Campo | Valores | Para qué |
|---|---|---|
| `layout` | `"content"` (por defecto), `"title"`, `"section"`, `"statement"` | Portada, separador de sección, una frase enorme o título + Markdown |
| `kicker` | texto ≤ 80 | Etiqueta pequeña sobre el título (proyector, teléfono y lista del panel) |
| `plannedMinute` | entero 0–1440 | Minuto planificado de inicio: lo usan la lista de slides y el reloj de ritmo |
| `timerSeconds` | entero 5–7200 | Duración sugerida del cronómetro («Iniciar m:ss» en el panel) |
| `phone` | `{ body?: string ≤ 2000 (Markdown), links?: [{ label 1–60, url https ≤ 500 }] ≤ 6 }` | Instrucciones y botones de enlace en el teléfono |
| `scoreboard` | `true` | Slide de tabla de puntos; exige `interaction: null` |

En `settings`: `teams: [{ id, name 1–40, mission 1–300 }]` (2–20 equipos, ids únicos). Lo exigen `team-vote` y `team-link`.

Tipos de actividad nuevos (y cambios en los existentes):

| `type` | `config` | `resultMode` | Respuesta |
|---|---|---|---|
| `word-cloud` | `{ maxWords: 1–5, maxWordLength: 1–40 }` | `"word-cloud"` | `{ words: string[] }` |
| `quiz` | `{ options: [{ id, label }] (2–6), correctOptionId, points: 10–1000 }` | `"quiz"` | `{ optionIds: [id] }` (exactamente una) |
| `pin` | `{ xMinLabel, xMaxLabel, yMinLabel, yMaxLabel (0–40 c/u), imageUrl: https \| null }` | `"scatter"` | `{ x, y }` entre 0 y 1 |
| `team-vote` | `{ allowOwnTeam: boolean }` | `"bar-chart"` | `{ teamId }` |
| `team-link` | `{ noteMaxLength: 0–300 }` | `"gallery"` | `{ url: https ≤ 500, note }` |
| `multiple-choice` | sin cambios | `"bar-chart"` o **`"donut"`** (nuevo) | sin cambios |
| `scale` | + `compareWith?: string`: id de una escala **anterior** con el mismo `min`/`max`/`step` | `"distribution"` | sin cambios |

### La charla

[`presentaciones/ia-en-tus-manos.json`](presentaciones/ia-en-tus-manos.json) es la presentación completa de «IA en tus manos: de consumidor a creador» (GuateGeeks): 52 slides, 180 minutos, 40 personas, ocho equipos, con minuto planificado, cronómetro, instrucciones para el teléfono y notas para quien facilita en cada slide; usa todos los tipos de actividad, `liveResults: true` y aprobación manual de textos (`autoApproveText: false`). La guía para conducirla (agenda, moderación, hoja del jurado, contingencias, lista de preparación y lo que sigue por definir) está en [`docs/charla/guia-del-facilitador.md`](docs/charla/guia-del-facilitador.md).

Los datos que aún no existen (red Wi-Fi, kit digital, reconocimientos, jurado) van como `[POR DEFINIR: …]`: complétalos en el JSON y vuelve a importarlo (se guarda como versión nueva). `tests/unit/shared/charla.test.ts` comprueba que el archivo es válido y que respeta la agenda.

### Ensayo local con la charla

Con los emuladores y Vite en marcha (ver [Ejecutar en local](#ejecutar-en-local)):

1. En http://localhost:5173/presentations inicia sesión (popup del emulador), pulsa «Importar presentación (JSON)», elige `presentaciones/ia-en-tus-manos.json` y luego «Crear sesión: IA en tus manos: de consumidor a creador».
2. «Abrir proyector»: la sala de espera muestra el QR, el código y «N conectados».
3. Únete desde dos o tres teléfonos o ventanas de incógnito distintas (`/join`, código y alias opcional). Cada una ve «¡Ya estás dentro!».
4. «Iniciar» y salta con la lista **Slides** del panel a lo que quieras probar:
   - **14. A dibujar:** el teléfono muestra las instrucciones y «Abrir Quick, Draw!»; pulsa «Iniciar 6:00» en Cronómetro y luego «Detener».
   - **5. La IA en una palabra:** envía palabras, apruébalas en «Palabras recibidas» y «Publicar resultados».
   - **6. Tu confianza hoy** y **7. ¿Dónde estás tú?** (toca el plano en el teléfono): responde y publica.
   - **10. ¿Verdadero o falso?:** pulsa «Iniciar 0:30», responde y publica; cada teléfono dice «¡Correcto!» o «La respuesta era …» y el quiz queda cerrado (también si vuelves a su slide).
   - **34. Formamos equipos:** «Formar equipos» en la tarjeta Equipos.
   - **42. Entreguen su póster:** un teléfono pega un enlace `https`; apruébalo («Abrir» lo muestra antes) y publica la galería.
   - **44. Vota por tu favorita**, **45. Tabla de puntos de los quiz** y **47. Tu confianza ahora** (publica: compara con el inicio).
5. «Finalizar» → «Ver reporte» → «Descargar CSV» y, si fue solo un ensayo, «Borrar sesión».

`tests/e2e/taller.spec.ts` hace este mismo recorrido de forma automática con tres teléfonos.

## Scripts

| Comando | Qué hace |
|---|---|
| `npm run dev` | Vite en `0.0.0.0:5173` |
| `npm run build` | `typecheck` + `vite build` |
| `npm run build:functions` | Empaqueta las Functions con esbuild (`functions/lib/index.js`) |
| `npm run typecheck` | `tsc --noEmit` del front y de `functions` |
| `npm run test:unit` | Vitest (shared, functions, web) sin emuladores |
| `npm run test:emu` | Reglas e integración contra emuladores (`firebase emulators:exec`) |
| `npm run test:e2e` | Compila Functions y ejecuta Playwright contra emuladores (levanta Vite si no está en marcha) |
| `npm run emulators` | Emuladores en modo interactivo |

Si aparece el aviso `MetadataLookupWarning`, exporta `METADATA_SERVER_DETECTION=none`.

## Probar con teléfonos reales desde WSL2

Los móviles deben alcanzar Vite y los emuladores. Dos opciones:

1. **Red espejo (recomendada, Windows 11 22H2+):** en `%UserProfile%\.wslconfig`:
   ```ini
   [wsl2]
   networkingMode=mirrored
   ```
   Reinicia WSL (`wsl --shutdown`) y permite en el Firewall de Windows los puertos TCP **5173, 9099, 8080, 9000, 5001**.
2. **`netsh interface portproxy`** (PowerShell como administrador), por cada puerto, con la IP de WSL (`wsl hostname -I`):
   ```powershell
   netsh interface portproxy add v4tov4 listenport=5173 listenaddress=0.0.0.0 connectport=5173 connectaddress=<IP_WSL>
   New-NetFirewallRule -DisplayName "geek-slides" -Direction Inbound -Protocol TCP -LocalPort 5173,9099,8080,9000,5001 -Action Allow
   ```
   (repite `netsh` para 9099, 8080, 9000 y 5001).

Luego, en `.env`, usa la IP LAN del PC (no `localhost`):

```
VITE_EMULATOR_HOST=192.168.1.50
VITE_PUBLIC_BASE_URL=http://192.168.1.50:5173
```

Reinicia `npm run dev`. El QR del proyector apuntará a esa URL. El teléfono debe estar en la misma red.

## Despliegue futuro (NO ejecutado)

> Nota (Entrega 3): el responsable configuró aparte el proyecto de producción `geek-slides` (alias `prod`) y el sitio publicado sigue con la versión **anterior** a la Entrega 3. Desde este repositorio nunca se ha ejecutado `firebase deploy`; desplegar esta rama queda pendiente de que el responsable lo indique.

Texto original de las Entregas 1 y 2: no se ha desplegado nada. Pasos previstos: crear un proyecto real de Firebase; activar el plan **Blaze** (Functions de 2.ª gen); habilitar **Google** como proveedor en Authentication y añadir los dominios autorizados; sustituir los valores `demo-*` de `.env`; `firebase deploy` (reglas, índices, Functions, Hosting). Nunca se ha ejecutado `firebase deploy` ni `firebase login`.

## Decisiones y diferencias respecto a la especificación

Diferencias del diseño (§14):

1. Sin outbox, proyección RTDB ni reconciliación: el estado público vive en Firestore y se escribe en la misma transacción (§5.2). RTDB solo para presencia.
2. Agregados recalculados desde respuestas en comandos del presentador, sin documento de agregado incremental (§6).
3. Proyector = propietario autenticado (§5.4); enlaces delegados en entregas posteriores.
4. Resultados en vivo calculados en el proyector a partir de las respuestas (§6.1); interruptor `liveResults` nuevo, no presente en la especificación.
5. Alcance reducido según §3.

Decisiones adicionales y limitaciones conocidas:

- **`firebase-tools` es devDependency local:** el binario global antepone Node 20 al `PATH` dentro de `emulators:exec` y rompe Vitest 5. Los scripts npm usan el local.
- **TypeScript 7.0.2:** se usó sin necesidad del fallback `^5.9`; typecheck y build pasan con él.
- **Cupo de sesión (300) aproximado bajo concurrencia:** el conteo agregado de miembros dentro de la transacción no bloquea inserciones concurrentes, por lo que uniones simultáneas pueden superar ligeramente el cupo.
- **Límite de intentos de código:** 10 fallos por UID en 10 minutos con ventana **fija**; en el borde de dos ventanas pueden caber hasta ~19 fallos.
- **Códigos de unión:** 6 caracteres del alfabeto `ABCDEFGHJKLMNPQRSTUVWXYZ23456789` (sin 0/O/1/I), guardados como SHA-256, caducan a las 12 h o al finalizar la sesión; se normalizan (mayúsculas, sin espacios ni guiones).
- **`requestId`:** el cliente debe generar uno **nuevo por cada intento lógico** y reutilizar el mismo solo en reintentos de ese intento (así el servidor responde con el recibo previo y no duplica). Un `requestId` reutilizado para otro comando devuelve el resultado anterior.
- Un replay de `controlSession` devuelve el `publicState` de la primera ejecución; los clientes solo aplican revisiones mayores.
- Con `liveResults` apagado el proyector muestra la **instantánea publicada**, no las respuestas posteriores. Apagar el interruptor con resultados visibles **recalcula** esa instantánea en ese momento (así las barras no retroceden a números viejos); encenderlo conserva la instantánea almacenada hasta que llegan respuestas.
- **Escala:** máximo 100 pasos entre `min` y `max` (la importación lo rechaza).
- **Móviles por HTTP en la LAN:** los `requestId` no usan `crypto.randomUUID()` (solo existe en HTTPS/localhost) sino `crypto.getRandomValues`, así que funcionan en `http://192.168.x.x:5173`.
- La caducidad por `timeLimitSeconds` la aplica el servidor al recibir respuestas; desde la Entrega 3 el proyector y el teléfono muestran además la cuenta atrás.
- **Sin script de semilla:** la importación por la interfaz y la prueba e2e cubren ese uso.

## Pasos manuales pendientes (NO realizados)

- Prueba con teléfonos reales por LAN desde WSL2.
- Despliegue real (ver arriba).
- Prueba de carga con 100 asistentes.
- Medición de latencia p95.
- Si Chromium no arranca por librerías del sistema: `sudo npx playwright install-deps chromium` (no fue necesario en esta máquina).

## Resultados de validación

Fecha: 2026-12-03, rama `entrega-3` (WSL2, Node 22.23.4, Playwright 1.65.1, Chromium). Salida real, resumida, de `npm run typecheck && npm run test:unit && npm run test:emu && METADATA_SERVER_DETECTION=none npm run test:e2e && npm run build` (todos con código de salida 0):

| Comando | Resultado |
|---|---|
| `npm run typecheck` | sin errores (código de salida 0) |
| `npm run test:unit` | Test Files 48 passed (48); Tests 489 passed (489) |
| `npm run test:emu` | Test Files 11 passed (11); Tests 124 passed (124) (el emulador de Storage imprime avisos de Java sobre `sun.misc.Unsafe`, ajenos a las pruebas) |
| `METADATA_SERVER_DETECTION=none npm run test:e2e` | `✓ entrega2.spec.ts › entrega 2: moderación, escala, reporte CSV y borrado (27.6s)`, `✓ flujo.spec.ts › flujo completo… (11.9s)` y `✓ taller.spec.ts › taller completo con la charla… (19.1s)`; 3 passed (3.3m, incluye compilar Functions y arrancar emuladores) |
| `npm run build` | typecheck OK y `✓ built in 897ms`; avisos: chunk > 500 kB (`index-*.js` 1,318.86 kB, gzip 401.62 kB) y dos `INEFFECTIVE_DYNAMIC_IMPORT` en `src/lib/callFunction.ts` (los mismos de la Entrega 2) |

`tests/e2e/taller.spec.ts` recorre la charla real con el presentador, el proyector y tres teléfonos: sala de espera, enlaces del teléfono, cronómetro, nube de palabras moderada, escala, pin, quiz, equipos, entrega con galería, voto, tabla de puntos, comparación antes/después, reporte y CSV. Ese recorrido destapó un defecto que ninguna otra prueba veía, corregido con su prueba unitaria: en el panel lateral del proyector la comparación antes/después se desbordaba (la quinta barra quedaba cortada y el pie con «Media X (antes Y)» fuera de la vista). En la misma tarea los enlaces escritos en el Markdown pasaron a abrir en otra pestaña y la marca de la media del histograma dejó de tapar los conteos.

Resultados de la Entrega 2 (2026-11-30): 212 unit, 96 emu, 2 e2e. Su e2e destapó dos fallos reales corregidos con pruebas unitarias: `useResponses` devolvía por un render las respuestas de la actividad anterior (la agregación de escala fallaba con `toFixed` sobre `undefined` al pasar de texto libre a escala) y `usePublicState` interpretaba la denegación de reglas tras borrar la sesión como `FORBIDDEN` (el teléfono redirigía a `/join` en vez de mostrar «La sesión ya no existe»).
