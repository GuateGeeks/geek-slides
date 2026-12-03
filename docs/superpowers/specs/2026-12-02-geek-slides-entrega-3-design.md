# Geek Slides — Entrega 3 (experiencia de taller): diseño

**Fecha:** 2026-12-02 · **Estado:** en ejecución. El responsable pidió arrancar la implementación sin ronda de preguntas, así que **todo lo que no esté marcado [Pedido] es decisión del diseñador**; revisar al leer.
**Base:** `master` en `293e737` más la configuración de producción (`5711969`). Siguen vigentes los diseños de las Entregas 1 y 2 salvo lo que este documento cambie. Contexto de la charla: `IA-en-tus-manos-GuateGeeks.md` (raíz del repo, sin versionar).

## 1. Intención

**[Pedido]** Convertir Geek Slides en la herramienta con la que se conduce la charla-taller «IA en tus manos: de consumidor a creador» (180 min, 40 personas, 8 equipos de 5, todo desde el teléfono): más interactividad al estilo Pear Deck y similares, mejor aspecto, gráficas, y la experiencia completa armada a partir del documento de la charla.

Qué significa en concreto:

1. La app reemplaza a Slido y Google Forms del documento (encuesta inicial, votación, evaluación final) y hace de «pasaporte digital»: el teléfono de cada persona muestra en cada momento qué hacer, con enlaces tocables a las herramientas externas (Quick, Draw!, ChatGPT, Gemini, Perplexity, Canva).
2. Tipos de actividad nuevos: nube de palabras, quiz con respuesta correcta y puntos, pin sobre un plano (el «draggable» de Pear Deck), voto entre equipos y entrega de enlace por equipo.
3. Dinámica de taller: cronómetro visible, equipos con misión, tabla de puntos.
4. Aspecto nuevo en proyector, teléfono y panel; gráficas más ricas (dona, histograma con comparación antes/después, nube, dispersión).
5. La presentación completa de la charla en JSON importable, con notas del facilitador, y la guía del facilitador adaptada a la app.

## 2. Objetivos

Con `presentaciones/ia-en-tus-manos.json` importada y una sesión creada:

1. El proyector muestra una sala de espera con QR grande, código y conectados; al iniciar, slides con el tema nuevo y, siempre visible, cómo unirse.
2. El teléfono muestra el título del slide, las instrucciones para el teléfono y botones de enlace; cuando hay actividad, la actividad.
3. El presentador lanza un cronómetro (con la duración sugerida del slide o un preajuste) y lo ven proyector y teléfonos; cambia de color a los 2 minutos y a los 10 segundos, y al terminar dice «¡Tiempo!».
4. Funcionan de punta a punta (teléfono → servidor → panel → proyector → reporte/exportación) los cinco tipos nuevos y las dos variantes de gráfica (dona, comparación antes/después).
5. El presentador forma los equipos con un botón; cada teléfono muestra su equipo, color y misión; quien se une después cae en el equipo más pequeño.
6. El voto entre equipos no permite votar por el equipo propio (configurable); la entrega por equipo muestra una tarjeta por equipo con su enlace.
7. Un slide de tabla de puntos muestra los 5 mejores puntajes individuales del quiz y el promedio por equipo.
8. `npm run typecheck`, `test:unit`, `test:emu`, `test:e2e` y `build` pasan; las presentaciones y sesiones existentes (esquema anterior) siguen funcionando sin migración.

## 3. No objetivos (quedan para después)

- Subir imágenes o archivos (Storage sigue cerrado): el póster se entrega como **enlace**.
- Dibujo libre en el teléfono, preguntas del público con votos, reacciones con emojis, ordenar elementos, destacar una respuesta en grande, rúbrica del jurado dentro de la app (la guía trae una hoja para el jurado), mover personas entre equipos, modo «a ritmo del estudiante», editor visual.
- Bonificación por velocidad en el quiz (el documento pide no penalizar la conectividad).
- Sincronizar relojes: el cronómetro usa el reloj de cada dispositivo.
- Temas múltiples o configurables por presentación: hay un solo tema.

## 4. Anti-objetivos (fracaso aunque «funcione»)

- Que la respuesta correcta de un quiz llegue a un teléfono (estado público o cualquier lectura permitida) antes de publicar los resultados.
- Que un texto, palabra o enlace sin aprobar aparezca en proyector o teléfonos cuando la sesión está en modo con aprobación.
- Que una presentación o sesión creada antes de esta entrega deje de abrir, o que un teléfono con la versión anterior de la página rompa una sesión.
- Que un voto por el equipo propio cuente cuando no está permitido, o que alguien quede sin equipo después de formarlos.
- Que el proyector dependa de la red para fuentes o recursos externos (todo va en el paquete).
- Que el color sea la única forma de distinguir equipos, opciones o estados (siempre hay texto o número).

## 5. Enfoques considerados

| Decisión | Elegido | Descartado |
|---|---|---|
| Esquema del JSON | Seguir en `schemaVersion: 1` agregando **solo campos opcionales** y tipos nuevos: lo ya importado sigue siendo válido | Subir a v2 con migración: obliga a migrar datos en producción sin ganar nada |
| Contenido para el teléfono | Campo `phone` por slide, copiado al estado público al navegar | Que el teléfono lea la versión de la presentación: abriría a los asistentes todo el contenido, incluidas notas y respuestas correctas |
| Equipos | Asignación aleatoria equilibrada en servidor (`formTeams`), `teamId` en el documento del miembro | Que cada quien elija equipo: desequilibra y complica; mover personas a mano: no se necesita con 40 personas en sala |
| Póster del equipo | Enlace `https` moderado como el texto libre | Subir imagen: exige abrir Storage y moderar imágenes |
| Gráficas | SVG/CSS propios, sin librería de gráficas | Librería (Recharts, etc.): peso y estilo ajeno para seis gráficas simples |
| Tabla de puntos | Se calcula en servidor al entrar al slide marcado `scoreboard` | Puntaje en vivo en cada teléfono: exigiría revelar aciertos antes de tiempo |

## 6. Modelo de datos

### 6.1 Presentación (campos nuevos, todos opcionales)

```ts
// settings
teams?: { id: string; name: string; mission: string }[];   // 2–20; ids únicos; name 1–40; mission 1–300

// slide
layout?: "content" | "title" | "section" | "statement";    // por defecto "content"
kicker?: string;                                           // ≤ 80; etiqueta pequeña sobre el título
plannedMinute?: number;                                    // entero 0–1440; minuto planificado de inicio
timerSeconds?: number;                                     // entero 5–7200; duración sugerida del cronómetro
phone?: { body?: string; links?: { label: string; url: string }[] };  // body ≤ 2000 (Markdown); ≤ 6 enlaces; label 1–60; url https ≤ 500
scoreboard?: boolean;                                      // true ⇒ slide de tabla de puntos; exige interaction === null
```

Tipos de actividad (los tres existentes no cambian salvo lo indicado):

| type | config | resultMode | valor de respuesta |
|---|---|---|---|
| `multiple-choice` | igual | `"bar-chart"` \| `"donut"` (nuevo) | `{ optionIds }` |
| `scale` | + `compareWith?: string` (id de otra actividad `scale` **anterior** con el mismo min/max/step) | `"distribution"` | `{ value }` |
| `word-cloud` | `{ maxWords: 1–5, maxWordLength: 1–40 }` | `"word-cloud"` | `{ words: string[] }` |
| `quiz` | `{ options: {id,label}[] (2–6), correctOptionId, points: 10–1000 }` | `"quiz"` | `{ optionIds: [id] }` (exactamente uno) |
| `pin` | `{ xMinLabel, xMaxLabel, yMinLabel, yMaxLabel (0–40 c/u), imageUrl: string \| null (https) }` | `"scatter"` | `{ x, y }` en 0–1, 3 decimales |
| `team-vote` | `{ allowOwnTeam: boolean }` | `"bar-chart"` | `{ teamId }` |
| `team-link` | `{ noteMaxLength: 0–300 }` | `"gallery"` | `{ url (https ≤ 500), note }` |

Validación de la presentación: `team-vote` y `team-link` exigen `settings.teams`; `quiz.correctOptionId` debe existir entre sus opciones; `compareWith` debe apuntar a una escala anterior compatible; `scoreboard: true` con actividad es inválido.

Normalización de respuestas: `word-cloud` recorta, colapsa espacios, descarta vacías y duplicadas (sin distinguir mayúsculas ni tildes) y limita a `maxWords`; `pin` redondea a 3 decimales.

### 6.2 Resultados

```ts
| { type: "word-cloud"; respondents: number; approvedCount: number; words: { text: string; count: number }[] }   // máx. 60, por frecuencia; clave sin mayúsculas ni tildes, se muestra la forma más frecuente
| { type: "quiz"; respondents: number; counts: Record<string, number>; correctOptionId: string; correctCount: number }
| { type: "pin"; respondents: number; points: { x: number; y: number }[] }                                        // máx. 300, más recientes, de antigua a nueva (Firestore no admite arrays anidados)
| { type: "team-vote"; respondents: number; counts: Record<string, number> }                                   // por teamId, todos los equipos presentes
| { type: "team-link"; respondents: number; entries: { teamId: string; url: string; note: string }[] }          // una por equipo: la aprobada más reciente
// scale gana:  baseline?: { respondents: number; distribution: Record<string, number>; mean: number | null }
```

`aggregate(interaction, records, ctx?)` y `validateResponse(interaction, value, ctx?)` reciben un contexto opcional: `{ teams?, teamId?, baseline? }`. `ResponseRecord` gana `teamId?: string | null` (se guarda en la respuesta al enviarla).

**Moderación:** los tipos `free-text`, `word-cloud` y `team-link` se moderan con el mecanismo existente (`moderation` en la respuesta, `moderateResponse`, interruptor «Aprobar textos automáticamente»). Solo cuentan en resultados los `approved`. [La regla del responsable en la Entrega 2 —aprobación por defecto, automática opcional— se aplica igual a los tipos nuevos con texto.]

**Quiz:** `toPublicActivity` nunca incluye `correctOptionId`; solo viaja dentro de `results`, que existe en el estado público únicamente con resultados publicados. Publicar resultados de un quiz **cierra** la actividad; no se puede reabrir con los resultados visibles. Un quiz cuya respuesta ya se publicó queda recordado en la sesión (`revealedActivityIds`) y, al volver a su slide, entra **cerrado**: nadie suma puntos con la respuesta a la vista. El presentador puede reabrirlo a propósito con «Abrir actividad».

### 6.3 Sesión y estado público

`SessionState` gana (con valores por defecto al leer sesiones antiguas): `timerEndsAtMs: number | null`, `timerTotalSec: number | null`, `teamsFormed: boolean`, `startedAtMs: number | null`, `scoreboardNames: boolean` (por defecto `false`; no va al estado público), `revealedActivityIds: string[]` (por defecto `[]`; no va al estado público). El documento de sesión gana `teamSizes: Record<string, number>`. El documento de miembro gana `teamId?: string`.

`PublicState` gana:

```ts
slide: { title: string; layout: Layout; kicker: string | null; phone: { body: string | null; links: { label: string; url: string }[] } | null } | null;
timer: { endsAtMs: number; totalSec: number } | null;
activityEndsAtMs: number | null;          // cuando la actividad abierta tiene timeLimitSeconds
teams: { id: string; name: string; mission: string }[] | null;   // null hasta formar equipos
scoreboard: { individuals: { name: string; points: number }[]; teams: { teamId: string; average: number; members: number }[] | null; maxPoints: number } | null;
```

Los clientes deben tolerar que estos campos falten (estado público escrito por la versión anterior).

### 6.4 Comandos y operaciones

- `controlSession`: comandos nuevos `startTimer { seconds: 5–7200 }` y `stopTimer`. `setScoreboardNames { enabled }` (en `lobby` y `live`) decide si la tabla de puntos del proyector usa alias: apagado (por defecto), todos los nombres son «Participante N»; en un slide `scoreboard` recalcula la tabla. El panel muestra una vista previa privada con los alias reales, calculada en el cliente, para revisarlos antes de encenderlo. El cronómetro sobrevive a la navegación mientras corre; uno ya vencido se limpia al navegar. `start` fija `startedAtMs` y limpia cualquier cronómetro de la sala de espera.
- Al entrar a un slide con `scoreboard: true` (y con `refreshResults` estando en él) el servidor calcula la tabla: puntos = suma de `points` de los quiz acertados; individuales = 5 mejores (nombre = «Participante N» por orden de ingreso, o el alias si `scoreboardNames` está encendido); equipos = promedio por equipo con al menos un miembro.
- Operación nueva `formTeams { sessionId, requestId, expectedRevision, reshuffle?: boolean }` (solo el dueño, sesión no finalizada, presentación con equipos): reparte al azar y parejo a los miembros sin equipo (o a todos con `reshuffle`), guarda `teamId` y `teamSizes`, marca `teamsFormed`, sube la revisión y publica `teams`.
- `joinSession`: si `teamsFormed`, el miembro nuevo recibe el equipo más pequeño (empate: el primero en el orden de la presentación).
- `submitResponse`: guarda `teamId` del miembro en la respuesta; `team-vote` y `team-link` exigen equipos formados y que el miembro tenga equipo (`INVALID_ARGUMENT` «Aún no tienes equipo.»); `team-vote` rechaza el equipo propio si `allowOwnTeam` es falso.
- El teléfono conoce su equipo leyendo su propio documento de miembro (las reglas ya lo permiten).

## 7. Experiencia

### 7.1 Tema visual (provisional, sin inventar marca)

GuateGeeks no ha entregado logotipo ni colores, así que el tema es una propuesta provisional definida como **variables CSS** (`@theme` de Tailwind 4) para cambiarla en un solo archivo:

- Fondo tinta `#0B1020`, superficie `#141B34`, borde `#27305A`, texto `#F4F6FB`, texto tenue `#A9B2D0`.
- Primario jade `#19C39C`, secundario violeta `#7C5CFF`, acento maíz `#FFB627`, peligro `#FF5A6E`.
- Ocho colores de equipo distinguibles, siempre acompañados del número y el nombre del equipo.
- Tipografías incluidas en el paquete con `@fontsource`: Bricolage Grotesque (títulos) y Atkinson Hyperlegible Next (texto; pensada para legibilidad). Si algún paquete no existe en npm, usar la pila del sistema y anotarlo.
- Proyector y teléfono usan fondo oscuro de alto contraste; panel, reportes y listados siguen claros (son herramientas de trabajo) pero con los mismos tokens de color y tipografía.
- Movimiento sobrio (barras que crecen, palabras que aparecen); todo se desactiva con `prefers-reduced-motion`.
- Contraste AA como mínimo; objetivos táctiles ≥ 44 px; foco visible.

### 7.2 Proyector

- **Sala de espera:** título de la presentación, QR grande, URL y código en grande, «N conectados».
- **En vivo:** slide según `layout` (`title`: portada; `section`: separador con kicker grande; `statement`: una frase enorme; `content`: título + Markdown). Barra inferior fija y discreta con URL, código y QR pequeño; cuando hay actividad abierta, «N respuestas».
- **Cronómetro:** arriba a la derecha, grande; ámbar a ≤ 120 s, rojo y pulso a ≤ 10 s, «¡Tiempo!» en 0. La cuenta atrás de una actividad con límite usa el mismo componente.
- **Resultados:** panel lateral para barras, dona, escala y voto; panel ancho (casi toda la pantalla) para nube, plano de pines, tarjetas de entregas y tabla de puntos.
- **Equipos:** al formarse, el slide actual muestra una franja «Equipos formados: mira tu teléfono»; un slide puede listar los equipos con Markdown normal.

### 7.3 Teléfono

Encabezado con el equipo (color, número y nombre) y el cronómetro; tarjeta con kicker, título, instrucciones (`phone.body`) y enlaces como botones grandes que abren en otra pestaña; debajo la actividad o los resultados. Sin actividad ni contenido: «Mira la pantalla principal». Confirmación clara al enviar; en el quiz, tras publicar, «¡Correcto!» o «La respuesta era …». La tarjeta «Tu misión» aparece cuando hay equipos.

### 7.4 Panel del presentador

Lista de slides para saltar a cualquiera (con minuto planificado e icono de actividad), reloj de ritmo («Vas en 37 min · plan 35»), controles del cronómetro (sugerido del slide, 1/2/5/10 min, detener), tarjeta de equipos (formar, tamaños), atajos ← →, moderación para los tres tipos con texto, enlace de cada entrega para abrirlo en otra pestaña.

### 7.5 Reportes y exportación

Etiquetas y resultados para todos los tipos; el CSV agrega al final la columna `equipo` (nombre del equipo o vacío) y la moderación para los tres tipos moderados; el JSON incluye `teams` y `teamId` por respuesta.

## 8. Contenido

- `presentaciones/ia-en-tus-manos.json`: la charla completa (agenda de 180 min del documento), con `plannedMinute`, `timerSeconds`, `phone` y notas en cada slide; usa todos los tipos; `settings`: `liveResults: true`, `autoApproveText: false`, ocho equipos con las misiones del documento. Marcadores visibles para lo que aún no existe (red Wi-Fi, kit digital); nada inventado (fecha, sede, premios, patrocinadores).
- `docs/charla/guia-del-facilitador.md`: el documento original adaptado a la app (qué reemplaza a Slido/Forms, ensayo, contingencias, hoja del jurado, lista de preparación en producción).
- Una prueba unitaria valida que el JSON pasa `parsePresentation` y que la agenda cubre 0–180.

## 9. Compatibilidad y despliegue

Solo se agregan campos opcionales y valores por defecto: lo desplegado sigue funcionando durante el despliegue en cualquier orden. Reglas de seguridad sin cambios. El despliegue a producción se hace al final, cuando el responsable lo indique.

## 10. Queda a criterio de quien implementa

Estructura interna de componentes, nombres de archivos no fijados por el plan, detalle de animaciones, y la forma exacta de las gráficas dentro de lo descrito.
