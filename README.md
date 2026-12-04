# Geek Slides — Entregas 1, 2, 3 y 4

Presentaciones interactivas: el presentador importa un JSON, abre una sesión con código y QR, los participantes se unen desde el móvil, el panel navega, el proyector (Reveal.js) lo sigue, y las actividades (opción múltiple, texto libre moderado y escala) muestran resultados publicados o en vivo. En desarrollo y en las pruebas todo corre contra la **Firebase Emulator Suite** (proyecto `demo-geek-slides`); producción es el proyecto `geek-slides` (alias `prod` de `.firebaserc`, https://geek-slides.web.app).

La Entrega 2 añade texto libre moderado, escala, reportes con exportación CSV/JSON, la lista «Mis sesiones» y retención de 30 días con borrado manual y programado.

La Entrega 3 convierte la app en la herramienta del taller «IA en tus manos»: cinco tipos de actividad nuevos, cronómetro, equipos con misión, tabla de puntos, gráficas nuevas, tema visual nuevo y la charla completa en JSON (ver [Entrega 3](#entrega-3)). **La Entrega 3 está desplegada en producción** desde el 2026-12-03 (`master`, `b070c84`).

La Entrega 4 suma a **Geeky**, la mascota de GuateGeeks, como compañero en teléfono y proyector; el sistema visual «Tablero» con movimiento acotado; e interactividad nueva: reacciones, estado rápido, Aplausómetro, «Celebrar» y la tabla de puntos en el teléfono (ver [Entrega 4](#entrega-4)). **La Entrega 4 no está desplegada**; cómo desplegarla, y en qué orden, está en [Despliegue de la Entrega 4](#despliegue-de-la-entrega-4).

Documentos: diseños aprobados en `docs/superpowers/specs/2026-11-30-geek-slides-entrega-1-design.md`, `...-entrega-2-design.md`, `2026-12-02-geek-slides-entrega-3-design.md` y `2026-12-03-geek-slides-entrega-4-design.md`, planes en `docs/superpowers/plans/`.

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

Desde la Entrega 4, `npm install` y `npm ci` **necesitan llegar a GitHub**: `@guategeeks/geeky` es una dependencia git (ver [Dependencia nueva](#dependencia-nueva-geeky)).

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

> **Desplegada en producción** (proyecto `geek-slides`, alias `prod` de `.firebaserc`) el 2026-12-03, desde `master` (`b070c84`). Antes del despliegue, todo lo de esta sección se probó contra los emuladores.

### Qué se agregó

- **Tema visual nuevo** (provisional y sin marca de GuateGeeks en esta entrega; la Entrega 4 lo sustituye por «Tablero»): proyector y teléfono en fondo oscuro de alto contraste; panel y reportes claros con los mismos colores. Las tipografías (Bricolage Grotesque y Atkinson Hyperlegible Next) van dentro del paquete: el proyector no necesita internet para verse bien. Los colores están en `src/styles/theme.css`.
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

[`presentaciones/ia-en-tus-manos.json`](presentaciones/ia-en-tus-manos.json) es la presentación completa de «IA en tus manos: de consumidor a creador» (GuateGeeks): 53 slides, 180 minutos, 40 personas, ocho equipos, con minuto planificado, cronómetro, instrucciones para el teléfono y notas para quien facilita en cada slide; usa todos los tipos de actividad, `liveResults: true` y aprobación manual de textos (`autoApproveText: false`). La guía para conducirla (agenda, moderación, hoja del jurado, contingencias, lista de preparación y lo que sigue por definir) está en [`docs/charla/guia-del-facilitador.md`](docs/charla/guia-del-facilitador.md).

Los datos que aún no existen (red Wi-Fi, kit digital, reconocimientos, jurado) van como `[POR DEFINIR: …]` **solo en las notas** (`notes`), que ve quien presenta: ningún texto que ve el público lleva el marcador y los slides se leen bien sin esos datos (el slide «Cómo participar» remite al cartel del Wi-Fi de la sala). Cuando los tengas, complétalos en el JSON y vuelve a importarlo (se guarda como versión nueva). `tests/unit/shared/charla.test.ts` comprueba que el archivo es válido, que respeta la agenda y que ningún marcador llega al público.

### Ensayo local con la charla

Con los emuladores y Vite en marcha (ver [Ejecutar en local](#ejecutar-en-local)):

1. En http://localhost:5173/presentations inicia sesión (popup del emulador), pulsa «Importar presentación (JSON)», elige `presentaciones/ia-en-tus-manos.json` y luego «Crear sesión: IA en tus manos: de consumidor a creador».
2. «Abrir proyector»: la sala de espera muestra el QR, el código y «N conectados».
3. Únete desde dos o tres teléfonos o ventanas de incógnito distintas (`/join`, código y alias opcional). Cada una ve «¡Ya estás dentro!».
4. «Iniciar» y salta con la lista **Slides** del panel a lo que quieras probar:
   - **13. A dibujar:** el teléfono muestra las instrucciones y «Abrir Quick, Draw!»; pulsa «Iniciar 6:00» en Cronómetro y luego «Detener».
   - **4. La IA en una palabra:** envía palabras, apruébalas en «Palabras recibidas» y «Publicar resultados».
   - **5. Tu confianza hoy** y **6. ¿Dónde estás tú?** (toca el plano en el teléfono): responde y publica.
   - **9. ¿Verdadero o falso?:** pulsa «Iniciar 0:30», responde y publica; cada teléfono dice «¡Correcto!» o «La respuesta era …» y el quiz queda cerrado (también si vuelves a su slide).
   - **36. Formamos equipos:** «Formar equipos» en la tarjeta Equipos.
   - **44. Entreguen su propuesta:** un teléfono pega un enlace `https`; apruébalo («Abrir» lo muestra antes) y publica la galería.
   - **46. Vota por tu favorita**, **47. Tabla de puntos de los quiz** y **49. Tu confianza ahora** (publica: compara con el inicio).
5. «Finalizar» → «Ver reporte» → «Descargar CSV» y, si fue solo un ensayo, «Borrar sesión».

`tests/e2e/taller.spec.ts` hace este mismo recorrido de forma automática con tres teléfonos.

## Entrega 4

> **Nada de esta entrega está desplegado.** Todo lo de esta sección se probó solo contra los emuladores. El despliegue a producción se hace cuando el responsable lo indique, siguiendo [Despliegue de la Entrega 4](#despliegue-de-la-entrega-4).

Diseño: `docs/superpowers/specs/2026-12-03-geek-slides-entrega-4-design.md`. Plan: `docs/superpowers/plans/2026-12-03-geek-slides-entrega-4.md`.

### Qué se agregó

- **Geeky acompaña.** La mascota real de GuateGeeks (paquete `@guategeeks/geeky` 1.2.0) se ve sobre fondo ciruela antes de que cargue JavaScript y después en `/join`, mientras se conecta, en las salas de espera del teléfono y del proyector, al confirmar una respuesta, en el veredicto del quiz, en los errores y en el cierre. Hace un gesto acotado, dice una frase corta de un banco propio y vuelve al reposo. Hay **uno por pantalla**, nunca tapa un control y nunca es el único portador de un mensaje: junto a cada frase hay un texto que dice lo mismo. En el panel del presentador no se anima. Si su animación no carga, queda el Geeky quieto y todo sigue funcionando.
- **Sistema visual «Tablero».** Escenario ciruela oscuro para teléfono y proyector y herramientas claras para el presentador, con los mismos tokens (`src/styles/theme.css`): colores vivos anclados en la marca GuateGeeks y en los acentos de Geeky, piezas que se pulsan, pegatinas de equipo y cintas. El logo de GuateGeeks va en la pantalla de carga, en la sala de espera del proyector y en la pantalla final. Todos los pares de texto y fondo cumplen WCAG AA, comprobado por una prueba unitaria.
- **Movimiento con reglas.** Cinco duraciones (100, 150, 240, 420 y 900 ms) y cinco curvas; ningún bucle infinito; con `prefers-reduced-motion` todo queda quieto, también lo que se anima desde JavaScript. Las pruebas e2e corren con movimiento reducido, salvo `tests/e2e/geeky-motion.spec.ts`.
- **Reacciones.** Con la sesión en vivo, el teléfono muestra una barra con cinco emoji fijos (Aplauso, Me encanta, Me da risa, Me sorprende, Buenísimo) que flotan en un carril a la izquierda del proyector. No llevan texto, son efímeras y tienen límite de frecuencia. La barra no aparece mientras hay una actividad abierta, durante un Aplausómetro ni en la sala de espera. El presentador las apaga y enciende con la casilla «Reacciones en el proyector».
- **Estado rápido.** «Avisar al presentador» en el teléfono: «Tengo una pregunta», «Me perdí» o «Listo». El panel muestra **solo conteos** del slide actual en «Estado de la sala», con «Limpiar»; nada de esto sale en el proyector ni en otros teléfonos.
- **Aplausómetro.** En el lateral «Momentos» del panel: «Aplausómetro 10 s» o «Aplausómetro 20 s» ponen en los teléfonos un botón gigante de aplauso y en el proyector un medidor con el pico de la ronda; «Terminar ahora» la corta y «Quitar medidor» lo retira (también lo retira cambiar de slide). No se puede lanzar con una actividad abierta. **No es un voto:** el pico vive solo en el proyector, no se guarda y no puntúa.
- **«Celebrar».** Confeti una sola vez en el proyector y en los teléfonos; recargar una página no lo repite.
- **Tabla de puntos en el teléfono.** En un slide con `scoreboard: true` el teléfono muestra la misma tabla, con el equipo de la persona resaltado y la etiqueta «Tu equipo».
- **Tocar a Geeky y vibración.** En la sala de espera del teléfono, Geeky reacciona al toque. Donde el navegador lo permite, el teléfono vibra un instante al enviar una respuesta y al acabarse el tiempo.
- **La charla.** `presentaciones/ia-en-tus-manos.json` lleva `geeky` en 21 de sus 53 slides y la [guía del facilitador](docs/charla/guia-del-facilitador.md) dice cuándo lanzar el Aplausómetro y «Celebrar». `examples/presentacion-demo.json` lo lleva en `slide-01`.

Datos y garantías: solo se agregaron campos **opcionales** y valores por defecto (`schemaVersion` sigue en 1); las presentaciones y sesiones anteriores abren sin migrar nada. Solo las funciones escriben en Firestore: los cinco comandos nuevos (`setReactions`, `startCheer`, `stopCheer`, `clearCheer`, `celebrate`) van por `controlSession`, sin invocable nuevo y sin cambios en `firestore.rules`, índices ni `storage.rules`. Reacciones, estado rápido y aplausos viajan por RTDB en tres rutas nuevas (`reactions/{uid}`, `status/{uid}`, `claps/{uid}`), un nodo por persona, validadas campo a campo en `database.rules.json`: solo aceptan enteros y cuatro cadenas fijas. Ningún alias ni texto escrito por un asistente llega a RTDB, a un log, a una animación ni al globo de Geeky. Al terminar la sesión el panel borra esos nodos.

### Dependencia nueva: Geeky

```jsonc
// package.json (raíz) → "dependencies"
"@guategeeks/geeky": "github:GuateGeeks/geeky-animation#v1.2.0"
```

- Es la **única** dependencia nueva (repositorio público, Apache-2.0, sin dependencias propias ni scripts de instalación). La etiqueta `v1.2.0` es el commit `cb81b2dd0aac8f1eea5492fc51cb5127d1637e3b` y el lockfile fija ese SHA.
- **`npm ci` necesita llegar a GitHub.** Las dependencias git no llevan hash de integridad y no salen del registro de npm: una máquina sin acceso a `github.com` no puede instalar. Vale también para el `npm ci` previo a un despliegue.
- Solo la usa el espacio de trabajo raíz; `functions/` y `shared/` nunca la importan. Ningún archivo de Geeky se copia al repo.
- Geeky Live (el cuerpo animado, en SVG) se carga en un chunk diferido propio; la pantalla previa a JavaScript usa el SVG estático del paquete, incrustado en `index.html` al construir. Sin 3D: three.js y el asistente del paquete (`createGeekyAssistant`) no entran en el build.

### Campo nuevo del JSON: `geeky` por slide

Opcional, en cualquier slide. Hace que el Geeky **del proyector** ejecute una acción al entrar al slide y, si se indica, diga una frase. En los archivos del repo va justo después de `title` (fragmento de un slide de `examples/presentacion-demo.json`):

```json
{
  "id": "slide-01",
  "h": 0,
  "v": 0,
  "title": "Bienvenida",
  "geeky": { "action": "waving", "say": "Hola. Qué bueno verlos." },
  "layout": "title"
}
```

| Campo | Valores | Para qué |
|---|---|---|
| `geeky.action` | uno de los 38 ids del catálogo (obligatorio si hay `geeky`) | El gesto de Geeky |
| `geeky.say` | opcional; texto de 1 a 90 caracteres (unidades UTF-16), una sola línea, sin caracteres de control y no en blanco | La frase del globo. Recomendado: 50 caracteres o menos |

El objeto es estricto: cualquier otra llave, o una acción fuera del catálogo («acción de Geeky desconocida»), hace que la importación rechace el archivo.

Catálogo de acciones (`GEEKY_SLIDE_ACTIONS` en `shared/src/geeky.ts`; duración de cada una; ↻ = de bucle, con la duración de su ciclo):

| Para decir… | Acciones |
|---|---|
| Saludar | `greet` 2.4 s · `waving` 3.2 s |
| Pensar | `thinking` ↻ 4 s · `idea` 2.4 s |
| Buscar, observar | `searching` ↻ 5 s · `review` ↻ 4 s · `look-around` 3.6 s |
| Escribir, escuchar | `writing` ↻ 3 s · `listen` ↻ 3 s |
| Leer, aprender | `gg-mentor` 6.0 s · `tech-peek` 5.2 s |
| Señalar, llamar la atención | `point` 2.2 s · `get-attention` 2.6 s |
| Sí, no, quién sabe | `nod` 1.1 s · `shake` 1.2 s · `shrug` 1.7 s |
| Duda, sorpresa, tropiezo | `confused` 2.8 s · `surprised` 1.6 s · `failed` 3.6 s · `dizzy` 3.2 s |
| Celebrar | `celebrate` 2.6 s · `jumping` 2.6 s · `love` 3.2 s · `giggle` 1.3 s |
| Descanso | `yawn` 3.0 s |
| Procesar, red | `running` ↻ 3 s · `tech-network` ↻ 5 s · `tech-connect` 4.8 s |
| Tecnología | `tech-portal` 4.8 s · `tech-blueprint` 5.4 s · `tech-build` 5.0 s · `tech-compile` 5.8 s · `tech-debug` 5.6 s · `tech-deploy` 5.0 s · `tech-compress` 4.6 s · `tech-reboot` 4.8 s · `tech-focus` ↻ 4 s |
| Certificado, logro | `gg-certificate` 5.0 s |

Cómo se comporta:

- **`say` es texto plano del presentador:** se pinta como nodo de texto, nunca como Markdown ni HTML, y no pasa por moderación (igual que el cuerpo del slide).
- **Solo el proyector lo usa.** El teléfono no hace nada con `geeky`: su Geeky reacciona a lo que la persona puede hacer en ese momento.
- **Slides de tabla de puntos:** el proyector ignora `geeky`; ahí Geeky celebra la tabla.
- **Slides con actividad:** la acción suena al entrar; cuando se abre un panel de resultados, Geeky pasa a la barra inferior y reacciona a la sala.
- **Las acciones `tech-*` y `gg-*` llevan utilería** y necesitan el hueco grande junto al slide. Si en ese momento Geeky está en la barra (hay resultados o Aplausómetro, o el margen junto al slide no alcanza), se quedan en un gesto de asentir.
- **Guía para el deck:** más o menos uno de cada tres slides, y **nunca dos acciones de bucle seguidas**. `tests/unit/shared/charla.test.ts` lo comprueba en la charla, junto con el límite de 90, la tabla exacta de sus 19 slides y que ninguna frase repita una palabra del slide.
- **La lista solo crece:** las versiones importadas son inmutables y quitar un id dejaría presentaciones guardadas sin validar. Una pestaña con un paquete anterior ignora los ids que no conoce.
- Para dar Geeky a una presentación ya importada hay que **volver a importarla** (se guarda como versión nueva) y crear una sesión con esa versión.

### Presupuesto del paquete: `npm run check:bundle`

```bash
npm run build
npm run check:bundle
```

`tests/build/bundle-budget.mjs` es un guion de Node sin dependencias que lee `dist/` y falla si se pasa el presupuesto. Necesita un build previo, por eso no forma parte de `npm run test:unit`. Comprueba que:

- hay exactamente un chunk de Geeky Live y pesa como mucho **46 000 B** en gzip;
- el chunk de entrada pesa como mucho **424 000 B** en gzip y no contiene a Geeky Live (`geeky-live-`): se carga aparte, cuando hay un Geeky a la vista;
- `dist/index.html` (con el SVG de la pantalla de carga y el logo) pesa como mucho **20 000 B**;
- ningún `.js` contiene `precision highp float` ni `What would you like to do`: three.js y el asistente de Geeky siguen en 0 bytes.

### Probar lo nuevo en local

Con los emuladores y Vite en marcha, importa `examples/presentacion-demo.json`, crea una sesión, abre el proyector y únete desde dos teléfonos o ventanas de incógnito:

1. «Iniciar»: el primer slide no tiene actividad y lleva `geeky`. El Geeky del proyector saluda y dice «Hola. Qué bueno verlos.».
2. En un teléfono, toca una reacción: flota en el carril izquierdo del proyector. Desmarca «Reacciones en el proyector» en el panel: la barra desaparece del teléfono.
3. En el otro teléfono, «Me perdí»: «Estado de la sala» muestra «Me perdí: 1» y el proyector no muestra nada. «Limpiar» lo pone a cero.
4. «Aplausómetro 20 s»: los teléfonos muestran el botón de aplauso y el proyector el medidor. «Terminar ahora» y «Quitar medidor».
5. «Celebrar»: confeti en el proyector y en los teléfonos; recarga un teléfono y no se repite.
6. «Siguiente» (un slide con actividad abierta): «Aplausómetro 10 s» queda deshabilitado y el teléfono no tiene barra de reacciones mientras se responde.

`tests/e2e/interactividad.spec.ts` hace este recorrido de forma automática.

## Despliegue de la Entrega 4

> **No ejecutado.** Esta sección es el procedimiento; la Entrega 4 no se ha desplegado. Producción tiene hoy la Entrega 3 (desde el 2026-12-03) y ya guarda sesiones reales: por eso el orden y la condición «sin ninguna sesión en vivo». El despliegue a producción se hace cuando el responsable lo indique.

Solo se agregan campos opcionales y valores por defecto. Qué cambia en producción: `database.rules.json`, **todas** las funciones (empaquetan `shared`) y la web. No cambian las reglas de Firestore, los índices ni Storage.

### Antes de desplegar

Los seis en verde, en la rama que se va a desplegar:

```bash
npm run typecheck
npm run test:unit
npm run test:emu       # con las reglas nuevas de RTDB
npm run test:e2e
npm run build
npm run check:bundle   # presupuesto del paquete; necesita el build
```

### Orden

**Sin ninguna sesión en vivo**, y con **tres comandos separados**: uno solo con `--only database,functions,hosting` no promete orden.

1. **Reglas de RTDB.**

   ```bash
   npx firebase deploy --only database --project geek-slides --non-interactive
   ```

   Las tres rutas nuevas son aditivas. La regla de `presence` pasa a exigir claves de dos caracteres: hasta el paso 3, una página con el paquete anterior no registra presencia (solo afecta al conteo de conectados).

2. **Funciones.**

   ```bash
   npx firebase deploy --only functions --project geek-slides --force --non-interactive
   ```

   Desde aquí el servidor acepta los cinco comandos nuevos y las presentaciones con `geeky`. Los clientes con el paquete anterior siguen funcionando: ignoran los campos que no conocen.

3. **Web.**

   ```bash
   npm run build
   npx firebase deploy --only hosting --project geek-slides --non-interactive
   ```

   `npm run build` lee `.env.production.local`. Si antes hace falta `npm ci`, necesita alcanzar GitHub por la dependencia de Geeky.

4. **Solo entonces**, desde una pestaña del presentador **recargada**, importar la presentación con `geeky` (`presentaciones/ia-en-tus-manos.json`) y crear una sesión nueva.

5. Crear una **alerta de presupuesto** en el proyecto. Es el **único tope** del costo de descarga de RTDB: las reglas limitan las escrituras aceptadas (una por persona cada 700, 1 000 o 300 ms según la ruta), pero no los bytes que el servidor envía por errores de permiso o por relecturas del nodo propio. Estimación del diseño, sin medir: una charla normal son unas 14 000 escrituras y 3.7 MB de descarga, dentro de la capa gratuita de RTDB (360 MB al día); el peor caso, 40 cuentas escribiendo al límite de las tres reglas durante los 180 minutos, son 2.5 millones de escrituras y unos 457 MB, alrededor de US$0.10. La alerta se crea en la consola, en la facturación del proyecto; es un paso manual del responsable.

6. **Prueba de humo.** Comprueba que el hash del paquete publicado cambió: el `index-*.js` que pide https://geek-slides.web.app es el de `dist/assets` (el sitio ya sirve el build nuevo). Después, una sesión de descarte **con el equipo real del proyector**: una reacción **en color**, un Aplausómetro de 10 s, «Celebrar», y Geeky moviéndose en `/join`.

### Si en cambio…

| Si en cambio… | Entonces |
|---|---|
| Hosting antes que las funciones | El panel nuevo envía `startCheer`, `celebrate` o `setReactions` y recibe el error genérico de datos inválidos |
| Hosting antes que las reglas | Reacciones, estados y aplausos se rechazan en silencio |
| Se importa una presentación con `geeky` antes de desplegar las funciones | El servidor la rechaza: el esquema del slide es estricto y `geeky` es una llave desconocida |
| Se importa desde una pestaña con el paquete viejo | La página la rechaza antes de subirla (valida con su copia del esquema). Recargar |
| Un día se añade una sexta reacción y se despliega hosting antes que las reglas | El índice 5 se rechaza en silencio. La guarda de deriva (`tests/unit/shared/live.test.ts`) lo detecta en el repo, no en el orden de despliegue: reglas primero |

### Datos existentes y vuelta atrás

Las sesiones creadas antes siguen funcionando: sus documentos no traen los tres campos nuevos (`reactionsEnabled`, `cheer`, `effect`); se leen como `true`, `null` y `null`, y el primer comando los escribe. Las presentaciones importadas antes siguen siendo válidas; para dar Geeky a los slides hay que reimportar (versión nueva) y crear una sesión con ella.

**Vuelta atrás** a la Entrega 3 (`b070c84`): segura para los datos. **Sin ninguna sesión en vivo**, en el orden inverso al despliegue, los tres pasos seguidos y con tres comandos separados, cada uno desde un árbol de trabajo en `b070c84` (con sus dependencias instaladas y `.env.production.local`):

1. **Web.** En la consola de Firebase, en el historial de versiones de Hosting, vuelve a la versión de la Entrega 3; o compila `b070c84` y publícalo:

   ```bash
   npm run build
   npx firebase deploy --only hosting --project geek-slides --non-interactive
   ```

2. **Funciones.**

   ```bash
   npx firebase deploy --only functions --project geek-slides --force --non-interactive
   ```

3. **Reglas de RTDB.**

   ```bash
   npx firebase deploy --only database --project geek-slides --non-interactive
   ```

Efectos visibles:

1. las reacciones vuelven a «encendidas»;
2. al volver a avanzar, un `cheer` o un `effect` guardado antes reaparece hasta el siguiente cambio de slide (el documento de sesión se actualiza por campos y el código viejo no toca esas llaves);
3. **entre los pasos 1 y 3, «conectados» marca 0** en la sala de espera del proyector y en el panel: la regla nueva de `presence` exige claves de dos caracteres y el paquete anterior registra la presencia con claves de 20 (`push`), que se rechazan. Las notas de la portada piden esperar a que «conectados» se acerque al número de asistentes: no abras una sesión hasta terminar el paso 3;
4. **desde el paso 2, el servidor rechaza importar cualquier presentación con `geeky`** (el esquema del slide de la Entrega 3 es estricto y no conoce esa llave), también `presentaciones/ia-en-tus-manos.json`. Las versiones ya importadas siguen abriendo: el código anterior solo valida al importar y no copia `geeky` al estado público. Para importar una versión nueva, quita antes todas las llaves `geeky` del JSON.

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
| `npm run check:bundle` | Presupuesto del paquete sobre `dist/` (requiere `npm run build` antes; ver [Entrega 4](#presupuesto-del-paquete-npm-run-checkbundle)) |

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

## Despliegues anteriores (histórico)

> Nota (Entrega 4): el procedimiento vigente para desplegar esta rama, con su orden obligatorio y su vuelta atrás, está en [Despliegue de la Entrega 4](#despliegue-de-la-entrega-4). Lo que sigue es historia de las entregas anteriores.

> Nota (Entrega 3): el responsable configuró el proyecto de producción `geek-slides` (alias `prod`) el 2026-12-02 y desplegó la Entrega 3 (`master`, `b070c84`) el 2026-12-03 con un solo `npx firebase deploy --only functions,firestore,database,hosting --project geek-slides --force --non-interactive`. Ese comando único valió para la Entrega 3; **para la Entrega 4 no vale**: usa los tres pasos de [Despliegue de la Entrega 4](#despliegue-de-la-entrega-4).

Texto original de las Entregas 1 y 2 (pasos previstos entonces; el responsable los cumplió al configurar `geek-slides`): crear un proyecto real de Firebase; activar el plan **Blaze** (Functions de 2.ª gen); habilitar **Google** como proveedor en Authentication y añadir los dominios autorizados; sustituir los valores `demo-*` de `.env`; `firebase deploy` (reglas, índices, Functions, Hosting).

## Decisiones y diferencias respecto a la especificación

Diferencias del diseño (§14):

1. Sin outbox, proyección RTDB ni reconciliación: el estado público vive en Firestore y se escribe en la misma transacción (§5.2). RTDB solo para presencia (desde la Entrega 4, también para reacciones, estado rápido y aplausos: datos efímeros, un nodo por persona, con reglas).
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
- Despliegue de la Entrega 4 (ver [Despliegue de la Entrega 4](#despliegue-de-la-entrega-4)).
- Tras desplegar la Entrega 4: reimportar `presentaciones/ia-en-tus-manos.json` desde una pestaña del presentador recargada (trae el contenido y las notas nuevos) y crear con ella la sesión de la charla.
- Prueba de carga con 100 asistentes.
- Medición de latencia p95.
- Si Chromium no arranca por librerías del sistema: `sudo npx playwright install-deps chromium` (no fue necesario en esta máquina).

## Resultados de validación

### Entrega 4

Fecha: 2026-12-04, rama `entrega-4` tras la ronda final de pulido y su compuerta de integración (WSL2, Node 22.23.4, Playwright 1.65.1, Chromium). Salida real, resumida, de cada comando en este orden, todos con código de salida 0:

| Comando | Resultado |
|---|---|
| `npm run typecheck` | sin errores (código de salida 0) |
| `npm run test:unit` | Test Files 115 passed (115); Tests 1282 passed (1282) |
| `npm run test:emu` | Test Files 11 passed (11); Tests 199 passed (199) |
| `npm run build` | typecheck OK y `✓ built in 941ms`; avisos: chunk > 500 kB y dos `INEFFECTIVE_DYNAMIC_IMPORT` en `src/lib/callFunction.ts` (los mismos de entregas anteriores) |
| `npm run check:bundle` | `index.html` 18 277 B (límite 20 000); entrada 423 486 B gzip (límite 424 000); Geeky Live 39 888 B gzip (límite 46 000); «Presupuesto del bundle: correcto» |
| `METADATA_SERVER_DETECTION=none npm run test:e2e` | 5 passed (3.9m): `entrega2.spec.ts` (29.0s), `flujo.spec.ts` (14.1s), `geeky-motion.spec.ts` (11.4s), `interactividad.spec.ts` (19.2s) y `taller.spec.ts` (20.3s) |

En la compuerta del pulido, el primer `check:bundle` falló: la entrada pesaba 426 578 B gzip. Lo que creció fue el logo de GuateGeeks (la pantalla final del teléfono lo importaba de forma estática y arrastraba a la entrada el SVG que antes solo cargaba el proyector), más el inicio nuevo. No se subió el límite: el logo de la pantalla final se carga aparte (`React.lazy`, chunk `BrandLogo` compartido con el proyector, con un hueco de su misma proporción mientras llega) y el inicio (`/`) pasó a ser una ruta `lazy` en su propio chunk (`src/pages/HomePage.tsx`), porque los teléfonos entran por `/join`. Quedan 514 B de margen en la entrada.

En la compuerta anterior (la de la ola de arreglos), la primera corrida de e2e falló en `interactividad.spec.ts`, paso 11, tras quitar la espera a que Geeky estuviera en reposo antes de «Anterior»: la cola aún descartaba la señal del slide si en el puesto de espera había una señal vigente que caducaría antes de poder empezar. Se corrigió el producto (`src/lib/geeky/cueQueue.ts`, regla 6, con su prueba unitaria), no la prueba.

### Entrega 3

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
