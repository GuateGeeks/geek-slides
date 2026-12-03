# Geek Slides — Entrega 3 (experiencia de taller) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Geek Slides conduce de punta a punta la charla-taller «IA en tus manos»: contenido para el teléfono, cronómetro, equipos, cinco tipos de actividad nuevos, gráficas más ricas, tema visual nuevo y la presentación completa en JSON.

**Architecture:** Sobre `entrega-3` @ `5711969`. Mismo patrón de siempre: lógica pura en `shared/` (esquema Zod, módulos de interacción, comandos), callables en `functions/` que escriben autoridad y estado público en la misma transacción, clientes que solo leen. El esquema sigue en `schemaVersion: 1` y solo gana campos opcionales; todo lo nuevo tiene valor por defecto al leer datos antiguos. Gráficas en SVG/CSS propios.

**Tech Stack:** el existente (React 19, react-router 8, Vite 8, TS 7, Tailwind 4, Firebase JS 13, firebase-admin 14, firebase-functions 7, Zod 4, Vitest 5, Playwright 1.65). Dependencias nuevas permitidas: solo `@fontsource-variable/bricolage-grotesque` y `@fontsource-variable/atkinson-hyperlegible-next` (Task 1).

**Spec:** `docs/superpowers/specs/2026-12-02-geek-slides-entrega-3-design.md`. Leerla antes de cualquier tarea: §6 (modelo de datos) es normativa y las tareas la citan en vez de repetirla.

## Global Constraints

- Solo emuladores (`demo-geek-slides`) para desarrollar y probar. **Nunca** `firebase deploy`, `firebase login` ni tocar el proyecto real `geek-slides`. No tocar ni versionar `geek-slides.zip`, `IA-en-tus-manos-GuateGeeks.md` ni `.env.production.local`.
- Shell no interactiva: anteponer `export PATH=$HOME/.nvm/versions/node/v22.23.4/bin:$PATH; node -v >/dev/null 2>&1;` a cualquier comando de node/npm.
- UI en español. Táctiles ≥ 44 px, foco visible, nunca depender solo del color, todo movimiento desactivado con `prefers-reduced-motion`, contraste AA.
- Ningún cliente escribe Firestore. Handlers con `makeCallable(schema, handler, {name})`, errores solo vía `fail()` con `ErrorCode` existente, **todas las lecturas antes que las escrituras** en transacciones, recibo con comprobación de `op`.
- Nunca registrar en logs texto libre, palabras, enlaces, alias, códigos ni tokens.
- Compatibilidad: campos nuevos **opcionales** en el esquema; al leer sesión/estado público/miembro antiguos, lo que falte toma su valor por defecto (`null`/`false`); los clientes usan `state.slide ?? null`, etc. No migrar datos.
- Moderación (§6.2): tipos moderados = `free-text`, `word-cloud`, `team-link`; solo `approved` cuenta en resultados; por defecto con aprobación.
- Quiz (§6.2): `correctOptionId` jamás fuera de `results`; publicar resultados cierra la actividad.
- Enlaces y `imageUrl` de la presentación: solo `https:`. Enlaces en UI con `target="_blank" rel="noopener noreferrer"`.
- Texto de usuarios (palabras, notas, alias) se pinta como texto plano, nunca como HTML.
- Sin librerías de gráficas ni de UI. Sin fuentes ni recursos remotos.
- Mensajes exactos: «¡Tiempo!», «Aún no tienes equipo.», «No puedes votar por tu propio equipo.», «Mira la pantalla principal», «Equipos formados: mira tu teléfono», «¡Correcto!», «La respuesta era {opción}».
- Commits en español, uno o más por tarea, terminados en:
  ```
  Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>
  Claude-Session: https://claude.ai/code/session_01BQMBTz4rUg5AKVMd3aVorA
  ```
- Comprobación mínima por tarea: `npm run typecheck` y `npm run test:unit`; si la tarea toca `functions/` o reglas, también `npm run test:emu`.

## Review Focus

1. **Datos antiguos:** un `public/state` o sesión escritos antes de esta entrega (sin `slide`, `timer`, `teams`, `scoreboard`, `teamsFormed`) no rompe teléfono, proyector, panel ni comandos. → Tasks 2, 3, 12, 13.
2. **Fuga del quiz:** con el quiz abierto o cerrado sin publicar, `JSON.stringify(publicState)` no contiene `correctOptionId`; tras publicar, sí y la actividad queda cerrada. → Task 6.
3. **Gente sin equipo:** quien entra después de formar equipos recibe equipo; quien vota o entrega sin equipo recibe «Aún no tienes equipo.»; votar por el equipo propio se rechaza. → Tasks 9, 10.
4. **Palabras raras:** «Ágil», «agil» y « AGIL » cuentan como una; emojis, HTML y una palabra de 40 caracteres se muestran como texto sin desbordar. → Task 5.
5. **Cronómetro vencido o reloj desfasado:** un tiempo restante negativo muestra «¡Tiempo!» (nunca números negativos); un cronómetro vencido se limpia al navegar. → Tasks 3, 12.

---

## File Structure

```text
src/styles/{index.css,theme.css}                 tokens del tema, fuentes
src/components/{Button,Layout,Card,Chip,Countdown}.tsx + src/lib/{useNow,teamColors}.ts
shared/src/schema/presentation.ts                campos nuevos de slide/settings, tipos nuevos
shared/src/teams.ts                              Team, assignTeams, smallestTeam, teamSizes
shared/src/session/{types,commands,public-state,scoreboard}.ts
shared/src/interactions/{types,registry,word-cloud,quiz,pin,team-vote,team-link,scale,multiple-choice,moderation}.ts
functions/src/sessions/{sessionStore,controlSession,createSession,joinSession,results,formTeams,scoreboard}.ts
functions/src/responses/{submitResponse,moderateResponse}.ts
functions/src/reports/buildExport.ts
src/interactions/{word-cloud,quiz,pin,team-vote,team-link}/…  + charts en src/interactions/charts/
src/features/{projector,participant,presenter,reports}/…
presentaciones/ia-en-tus-manos.json · docs/charla/guia-del-facilitador.md
tests/unit/{shared,functions,web}/… · tests/integration/… · tests/e2e/taller.spec.ts
```

---

### Task 1: Tema visual y primitivas de UI

**Files:**
- Create: `src/styles/theme.css`, `src/components/Card.tsx`, `src/components/Chip.tsx`, `src/components/Countdown.tsx`, `src/lib/useNow.ts`, `src/lib/teamColors.ts`
- Modify: `src/styles/index.css`, `src/components/Button.tsx`, `src/components/Layout.tsx`, `index.html`, `package.json`
- Test: `tests/unit/web/Countdown.test.tsx`, `tests/unit/web/teamColors.test.ts`

**Interfaces:**
- Produces:
  - Tokens Tailwind 4 (`@theme` en `theme.css`, valores de la spec §7.1): colores `ink`, `surface`, `line`, `fg`, `muted`, `primary`, `secondary`, `accent`, `danger` (clases `bg-ink`, `text-fg`, `border-line`, `bg-primary`…); fuentes `font-display` (Bricolage Grotesque Variable) y `font-sans` (Atkinson Hyperlegible Next Variable), ambas importadas de `@fontsource-variable/*` en `index.css`.
  - `Button` gana `variant: "primary" | "secondary" | "ghost"` y `size?: "md" | "lg"` (lg ≥ 56 px de alto). Las variantes existentes conservan su contraste sobre fondo claro **y** oscuro (`tone?: "light" | "dark"` por contexto con la clase `.theme-dark` en un ancestro).
  - `Card({ tone?: "dark" | "light", className?, children })`, `Chip({ color?: string, children })`.
  - `useNow(intervalMs = 250): number` — `Date.now()` que se actualiza con intervalo y se limpia al desmontar.
  - `Countdown({ endsAtMs, totalSec?, size?: "sm" | "lg", label? })`: muestra `m:ss`; restante ≤ 0 ⇒ «¡Tiempo!»; `data-state="ok" | "warn" | "danger" | "done"` (warn ≤ 120 s, danger ≤ 10 s); `role="timer"` con `aria-label` «Tiempo restante: 2 minutos 5 segundos».
  - `formatRemaining(ms: number): string` exportada desde `Countdown.tsx`.
  - `teamColor(index: number): { bg: string; fg: string }` — 8 colores fijos con contraste AA de `fg` sobre `bg`, cíclico por índice.
  - `Layout`: usa tokens; rutas `/join` y `/s/*` se renderizan sobre fondo oscuro (`theme-dark`), el resto sobre claro.

- [ ] **Step 1:** verificar con `npm view <paquete> version` que existen los dos paquetes de fuentes; instalar. Si alguno no existe, usar la pila del sistema para esa familia y anotarlo en el reporte.
- [ ] **Step 2: pruebas que fallan**

```tsx
// Countdown.test.tsx (vi.useFakeTimers; vi.setSystemTime(1_000_000))
it("formatea minutos y segundos", () => { expect(formatRemaining(125_000)).toBe("2:05"); expect(formatRemaining(9_400)).toBe("0:10"); });
it("nunca muestra negativos", () => { expect(formatRemaining(-5_000)).toBe("0:00"); });
it("estado ok/warn/danger/done", () => {
  // endsAtMs = now+121s → data-state="ok"; +120s → "warn"; +10s → "danger"; now-1 → "done" y texto «¡Tiempo!»
});
it("avanza con el reloj", () => { /* render +65s, advanceTimersByTime(5000) → "1:00" */ });
// teamColors.test.ts
it("8 colores distintos y cíclicos", () => { expect(new Set([...Array(8)].map((_, i) => teamColor(i).bg)).size).toBe(8); expect(teamColor(8)).toEqual(teamColor(0)); });
```

- [ ] **Step 3:** implementar. `formatRemaining` redondea hacia arriba al segundo (`Math.ceil(ms/1000)`), con piso 0.
- [ ] **Step 4:** `npm run typecheck && npm run test:unit && npm run build` en verde (las pruebas existentes que buscan clases concretas de color se actualizan solo si rompen).
- [ ] **Step 5:** commit `feat: tema visual, tipografías incluidas y primitivas de UI`.

---

### Task 2: Campos nuevos de slide y `slide` en el estado público

**Files:**
- Modify: `shared/src/schema/presentation.ts`, `shared/src/session/public-state.ts`, `shared/src/index.ts`, `examples/presentacion-demo.json` (agregar `phone`, `kicker`, `layout`, `timerSeconds` a un par de slides)
- Test: `tests/unit/shared/presentation.test.ts`, `tests/unit/shared/session.test.ts`

**Interfaces:**
- Produces: tipos `Layout`, `PhoneContent`, y en `Slide` los campos opcionales de la spec §6.1 (`layout`, `kicker`, `plannedMinute`, `timerSeconds`, `phone`, `scoreboard`); `PresentationFile.settings.teams?: Team[]` (tipo `Team` se define aquí en `shared/src/teams.ts` y se exporta; las funciones llegan en Task 9).
- `PublicState.slide` (§6.3) construido por `buildPublicState` a partir del slide actual: `layout ?? "content"`, `kicker ?? null`, `phone` normalizado (`{ body: body ?? null, links: links ?? [] }`) o `null`.

- [ ] **Step 1: pruebas que fallan** (en `presentation.test.ts`, partiendo del válido mínimo existente)

```ts
it("acepta los campos opcionales nuevos", () => { /* layout:"section", kicker, plannedMinute:35, timerSeconds:300, phone:{body:"**Hola**",links:[{label:"Jugar",url:"https://quickdraw.withgoogle.com/"}]} → ok */ });
it("rechaza enlaces que no son https", () => { /* url:"http://x.com" y "javascript:alert(1)" → issue en slides[0].phone.links[0].url */ });
it("rechaza más de 6 enlaces, timerSeconds 4 y plannedMinute 1441", () => {});
it("scoreboard con actividad es inválido", () => { /* issue en slides[i].scoreboard */ });
it("settings.teams: 2–20, ids únicos", () => { /* 1 equipo → error; ids repetidos → error «equipo duplicado» */ });
it("una presentación sin campos nuevos sigue siendo válida", () => { /* examples/presentacion-demo.json de master */ });
// session.test.ts
it("buildPublicState expone slide con valores por defecto", () => {
  // slide sin extras → { title, layout:"content", kicker:null, phone:null }; con phone.body solo → links: []
});
it("slide es null en lobby", () => {});
```

- [ ] **Step 2:** implementar en el esquema (`strictObject`, mensajes en español como los existentes) y en `buildPublicState`.
- [ ] **Step 3:** `typecheck`, `test:unit`, `test:emu` en verde (el estado público gana un campo: ajustar las aserciones `toEqual` que lo comparen completo).
- [ ] **Step 4:** commit `feat: contenido para el teléfono, layout y metadatos de agenda por slide`.

---

### Task 3: Cronómetro

**Files:**
- Modify: `shared/src/session/{types,commands,public-state}.ts`, `functions/src/sessions/sessionStore.ts`
- Test: `tests/unit/shared/session.test.ts`, `tests/integration/controlSession.test.ts`

**Interfaces:**
- `SessionState` gana `timerEndsAtMs: number | null`, `timerTotalSec: number | null`, `startedAtMs: number | null`, `teamsFormed: boolean` (este último solo se declara aquí con valor `false`; lo usa Task 9). `initialSessionState` los inicia en `null`/`false`. `sessionStateFromDoc` aplica esos valores por defecto si faltan; `sessionDocFromState` los guarda tal cual (números, no Timestamp).
- Comandos nuevos en `commandSchema`: `{ command: "startTimer", seconds: int 5..7200 }`, `{ command: "stopTimer" }`. Permitidos en `lobby` y `live`.
- `PublicState.timer: { endsAtMs, totalSec } | null` y `PublicState.activityEndsAtMs: number | null` (= `openedAtMs + timeLimitSeconds*1000` solo si `phase === "open"` y la actividad tiene límite).

- [ ] **Step 1: pruebas que fallan**

```ts
it("startTimer fija fin y total, sube revisión", () => { /* now=1000, seconds 90 → timerEndsAtMs 91000, timerTotalSec 90 */ });
it("startTimer reemplaza uno en curso; stopTimer lo limpia; stopTimer sin cronómetro → INVALID_ARGUMENT", () => {});
it("start fija startedAtMs", () => {});
it("navegar conserva un cronómetro en curso y limpia uno vencido", () => { /* endsAt 5000: navigate en now=4000 conserva; en now=5000 limpia */ });
it("el cronómetro funciona en lobby", () => {});
it("publicState.timer y activityEndsAtMs", () => { /* actividad con timeLimitSeconds 30 abierta en 1000 → 31000; cerrada → null */ });
it("una sesión antigua sin campos de cronómetro se lee con null", () => { /* sessionStateFromDoc({...sin campos}) */ });
```

Integración: `startTimer` por `handleControlSession` escribe `timer` en `public/state` y rechaza `seconds: 4` con `INVALID_ARGUMENT`.

- [ ] **Step 2:** implementar. **Step 3:** verde en `typecheck`, `test:unit`, `test:emu`. **Step 4:** commit `feat: cronómetro controlado por el presentador`.

---

### Task 4: Infraestructura para tipos nuevos (contexto, moderación generalizada, `teamId`)

**Files:**
- Modify: `shared/src/interactions/{types,registry,moderation}.ts`, `shared/src/index.ts`, `functions/src/sessions/{results,sessionStore}.ts`, `functions/src/responses/{submitResponse,moderateResponse}.ts`, `src/features/presenter/{textGroups.ts,ModerationPanel.tsx,useResponses.ts}`, `src/features/reports/useAllResponses.ts`
- Test: `tests/unit/shared/interactions.test.ts`, `tests/integration/{submitResponse,moderateResponse}.test.ts`, `tests/unit/web/ModerationPanel.test.tsx`

**Interfaces (Produces):**

```ts
// shared
export interface InteractionContext { teams?: Team[]; teamId?: string | null; baseline?: ResponseRecord[] }
export interface ResponseRecord { id; value; moderation; updatedAtMs; teamId?: string | null }
export function validateResponse(interaction: Interaction, value: unknown, ctx?: InteractionContext): ParseResult<ResponseValue>
export function aggregate(interaction: Interaction, records: ResponseRecord[], ctx?: InteractionContext): ActivityResults
export const MODERATED_TYPES: readonly Interaction["type"][]            // por ahora ["free-text"]; Tasks 5 y 10 agregan los suyos
export function isModerated(type: string): boolean
export function moderationText(value: ResponseValue): string | null      // texto que el presentador revisa; {text} → text; otros → null (cada tipo nuevo agrega su caso)
// InteractionModule.validateResponse(config, value, ctx) y .aggregate(config, records, ctx)

// functions
loadVersion(presentationId, versionId): Promise<{ slides: Slide[]; teams: Team[] | null }>   // loadVersionSlides queda como envoltorio
computeResults(tx, sessionId, interaction, ctx?: { teams?: Team[] | null }): Promise<ActivityResults>
recordFromDoc(doc)  // ahora incluye teamId (null si falta)
```

- `submitResponse`: usa `isModerated(interaction.type)` en vez de `=== "free-text"`; guarda `teamId: member.get("teamId") ?? null` en respuestas nuevas y actualizadas; pasa `{ teams, teamId }` a `validateResponse`.
- `moderateResponse`: acepta cualquier tipo moderado; pasa `{ teams }` a `aggregate`.
- `textGroups.ts`: `toTextRecords` usa `moderationText(value)`; `useResponses`/`useAllResponses` mapean `teamId`.

- [ ] **Step 1: pruebas que fallan**

```ts
it("isModerated y moderationText", () => { expect(isModerated("free-text")).toBe(true); expect(isModerated("scale")).toBe(false); expect(moderationText({ text: "hola" })).toBe("hola"); expect(moderationText({ value: 3 })).toBeNull(); });
it("aggregate y validateResponse aceptan contexto sin cambiar resultados existentes", () => { /* mismos resultados con ctx {} que sin él para los tres tipos */ });
// integración
it("la respuesta guarda el equipo del miembro", () => { /* miembro con teamId "t2" → doc.teamId === "t2"; sin equipo → null */ });
```

- [ ] **Step 2:** implementar sin cambiar comportamiento observable. **Step 3:** las tres suites en verde. **Step 4:** commit `refactor: contexto de interacción, moderación por tipo y equipo en la respuesta`.

---

### Task 5: Nube de palabras

**Files:**
- Create: `shared/src/interactions/word-cloud.ts`, `src/interactions/word-cloud/{MobileInput,WordCloud}.tsx`
- Modify: `shared/src/interactions/{types,registry,moderation}.ts`, `shared/src/schema/presentation.ts`, `src/interactions/registry.tsx`
- Test: `tests/unit/shared/interactions.test.ts`, `tests/unit/shared/presentation.test.ts`, `tests/unit/web/WordCloud.test.tsx`, `tests/unit/web/WordCloudInput.test.tsx`, `tests/integration/submitResponse.test.ts`

**Interfaces:** tipo, config, valor y resultado exactamente como spec §6.1–6.2. `wordKey(s: string): string` exportada (minúsculas, sin tildes vía `normalize("NFD")`, espacios colapsados). `MODERATED_TYPES` gana `"word-cloud"`; `moderationText({words})` = `words.join(", ")`. `InteractionUi` gana `wide?: boolean` (el contenedor de resultados usa panel ancho); la nube lo declara `true`.

- [ ] **Step 1: pruebas que fallan**

```ts
const cfg = { maxWords: 3, maxWordLength: 20 };
it("normaliza: recorta, colapsa, descarta vacías y duplicadas", () => {
  expect(validate(cfg, { words: ["  Ágil ", "agil", "", "muy   útil"] })).toEqual({ ok: true, value: { words: ["Ágil", "muy útil"] } });
});
it("rechaza sin palabras, más de maxWords y palabras largas", () => { /* [] → issue; 4 palabras distintas → issue; 21 caracteres → issue */ });
it("agrega solo aprobadas, por frecuencia, forma más frecuente", () => {
  // aprobadas: ["IA","ia","Ia"],["ia","futuro"]; pendiente: ["miedo"] →
  // { type:"word-cloud", respondents: 3, approvedCount: 2, words: [{text:"ia",count:2}... ] }  (cuenta por respuesta, no por repetición dentro de una)
});
it("limita a 60 palabras", () => {});
it("emojis y HTML son texto", () => { /* ["🤖","<b>x</b>"] válido y se devuelve tal cual */ });
```

UI: `MobileInput` muestra `maxWords` campos de texto (o uno con «Agregar otra» hasta el máximo), contador de caracteres, botón «Enviar»; envía `{ words }` sin vacías. `WordCloud` pinta cada palabra con tamaño proporcional (escala entre 1 y 4 `em` según `count`/máximo), `<ul>` con `aria-label` «Nube de palabras» y cada elemento con «{palabra}: {n}»; con `respondents > 0` y `words` vacío muestra «Respuestas recibidas: esperando aprobación»; sin respuestas, «Sin respuestas todavía». Prueba: una palabra con `<b>` aparece como texto literal; una de 40 caracteres lleva `break-words`.

- [ ] **Step 2:** implementar (esquema: `resultMode` literal `"word-cloud"`). **Step 3:** integración: con `autoApproveText: false` una nube enviada queda `pending` y no aparece al publicar; al aprobarla, sí. **Step 4:** tres suites en verde. **Step 5:** commit `feat: actividad nube de palabras`.

---

### Task 6: Quiz

**Files:**
- Create: `shared/src/interactions/quiz.ts`, `src/interactions/quiz/{MobileInput,QuizResults}.tsx`
- Modify: `shared/src/interactions/{types,registry}.ts`, `shared/src/schema/presentation.ts`, `shared/src/session/commands.ts`, `src/interactions/registry.tsx`, `src/features/participant/ParticipantPage.tsx` (pasar la respuesta propia a `Results`)
- Test: `tests/unit/shared/{interactions,presentation,session}.test.ts`, `tests/unit/web/Quiz.test.tsx`, `tests/integration/controlSession.test.ts`

**Interfaces:** tipo/config/valor/resultado de spec §6.1–6.2. `toPublicActivity` devuelve para quiz `config: { options, points }` (sin `correctOptionId`); el tipo `PublicActivity["config"]` lo refleja (`PublicQuizConfig`). `Results` recibe una prop opcional nueva `own?: ResponseValue | null` (la respuesta del propio participante; el proyector y el panel no la pasan).

Reglas en `applyCommand`: `publishResults` sobre un quiz devuelve además `phase: "closed"`; `openActivity` sobre un quiz con `resultsVisible` → `INVALID_ARGUMENT` «Oculta los resultados antes de reabrir el quiz».

- [ ] **Step 1: pruebas que fallan**

```ts
it("valida exactamente una opción existente", () => { /* [] y ["a","b"] → error; ["zz"] → error; ["b"] → ok */ });
it("agrega conteos, correcta y aciertos", () => { /* 3 respuestas (b,b,a), correcta b → counts {a:1,b:2,c:0}, correctOptionId "b", correctCount 2 */ });
it("toPublicActivity no revela la correcta", () => { expect(JSON.stringify(toPublicActivity(quiz))).not.toContain("correctOptionId"); });
it("el esquema exige que correctOptionId exista", () => {});
it("publicar resultados de un quiz lo cierra; no se reabre con resultados visibles", () => {});
// integración (Review Focus 2)
it("el estado público no contiene la respuesta correcta hasta publicar", async () => {
  // navegar al quiz, responder, closeActivity → JSON.stringify(public) no contiene "correctOptionId"
  // publishResults → results.correctOptionId definido y activityPhase "closed"
});
```

UI: `MobileInput` como opción única con botones grandes; tras enviar «Respuesta recibida». `QuizResults`: barras por opción con la correcta marcada con ✓ y el texto «Correcta» (no solo color), «{correctCount} de {respondents} acertaron»; si recibe `own`: «¡Correcto!» o «La respuesta era {label}».

- [ ] **Step 2:** implementar. **Step 3:** tres suites en verde. **Step 4:** commit `feat: quiz con respuesta correcta revelada al publicar`.

---

### Task 7: Pin sobre un plano

**Files:**
- Create: `shared/src/interactions/pin.ts`, `src/interactions/pin/{MobileInput,PinResults,Plane}.tsx`
- Modify: `shared/src/interactions/{types,registry}.ts`, `shared/src/schema/presentation.ts`, `src/interactions/registry.tsx`
- Test: `tests/unit/shared/{interactions,presentation}.test.ts`, `tests/unit/web/Pin.test.tsx`

**Interfaces:** spec §6.1–6.2. Convención: `x` crece a la derecha, `y` crece **hacia arriba** (0 = abajo). `Plane({ config, children })` dibuja el cuadrado con las cuatro etiquetas de eje y la imagen de fondo si hay. `PinResults` declara `wide: true`.

- [ ] **Step 1: pruebas que fallan**

```ts
it("valida rango y redondea a 3 decimales", () => { expect(validate(cfg, { x: 0.12345, y: 1 })).toEqual({ ok: true, value: { x: 0.123, y: 1 } }); /* x:-0.1, y:1.2, NaN → error */ });
it("agrega puntos (máx. 300)", () => {});
it("imageUrl debe ser https o null", () => {});
```

UI: `MobileInput` — plano táctil (`pointerdown`/`pointermove` colocan el pin); accesible por teclado: el plano es enfocable y las flechas mueven el pin 0.05 (`role="application"`, `aria-label` con el enunciado, y dos `input type="range"` visualmente ocultos pero operables como alternativa); botón «Enviar» deshabilitado hasta colocar el pin. `PinResults`: puntos semitransparentes sobre el `Plane`, texto «{n} respuestas», y un resumen accesible por cuadrantes («Arriba a la derecha: 12», …). Prueba: clic en el centro (con `getBoundingClientRect` simulado) envía `{x:0.5,y:0.5}`; flecha derecha desde el centro → `x: 0.55`.

- [ ] **Step 2:** implementar. **Step 3:** suites en verde. **Step 4:** commit `feat: actividad de pin sobre un plano`.

---

### Task 8: Dona y comparación antes/después

**Files:**
- Create: `src/interactions/charts/{Donut,Histogram}.tsx`
- Modify: `shared/src/schema/presentation.ts`, `shared/src/interactions/{types,scale}.ts`, `functions/src/sessions/results.ts`, `src/interactions/multiple-choice/ResultsBars.tsx`, `src/interactions/scale/ScaleResults.tsx`
- Test: `tests/unit/shared/{interactions,presentation}.test.ts`, `tests/unit/web/{Donut,ScaleResults,ResultsBars}.test.tsx`, `tests/integration/controlSession.test.ts`

**Interfaces:**
- `multiple-choice.resultMode: "bar-chart" | "donut"`. `scale.config.compareWith?: string`; validación de presentación (spec §6.1): debe existir, ser `scale`, estar **antes** en el orden de proyección y tener el mismo `min`/`max`/`step`.
- `scale.aggregate(config, records, ctx)`: si `ctx.baseline` está definido agrega `baseline: { respondents, distribution, mean }`.
- `computeResults`: para una escala con `compareWith` lee también las respuestas de esa actividad y las pasa como `baseline`.
- `Donut({ segments: { label: string; value: number; color: string }[], total })` — SVG con `role="img"` y `aria-label` que lista «{label}: {n} ({pct} %)»; leyenda visible con etiqueta, conteo y porcentaje. Paleta categórica derivada de los tokens (mínimo 6 tonos distinguibles), reutilizable (`src/interactions/charts/palette.ts`).
- `Histogram({ bars: { label: string; count: number; baseline?: number }[], mean?, baselineMean? })` — barras verticales; con `baseline` dibuja la serie «Antes» junto a «Ahora» con leyenda textual y marca las medias; debajo: «Media {ahora} (antes {antes})» y la diferencia con signo.
- `ResultsBars`: barras con animación, la opción más votada resaltada con texto «Más votada» cuando no hay empate; con `resultMode === "donut"` usa `Donut`. `ScaleResults` usa `Histogram`.

- [ ] **Step 1: pruebas que fallan**

```ts
it("compareWith válido/ inválido", () => { /* inexistente, no-scale, posterior, rango distinto → error; correcto → ok */ });
it("baseline en resultados de escala", () => { /* ctx.baseline con 2 registros → baseline.respondents 2 y mean */ });
// integración: publicar la escala «después» incluye baseline con las respuestas de la «antes»
// UI: Donut expone aria-label con porcentajes; ScaleResults con baseline muestra «Media 4,2 (antes 3,1)» y «+1,1»; sin baseline se comporta como hoy (mismo texto «N respuestas · media X»)
```

- [ ] **Step 2:** implementar. En vivo en el proyector, la comparación toma `baseline` de la instantánea publicada (`state.results`) y lo adjunta al agregado local. **Step 3:** suites en verde. **Step 4:** commit `feat: gráfica de dona y comparación antes/después en escalas`.

---

### Task 9: Equipos

**Files:**
- Create: `shared/src/teams.ts` (funciones), `functions/src/sessions/formTeams.ts`, `src/features/participant/useOwnMember.ts`
- Modify: `shared/src/session/public-state.ts`, `shared/src/index.ts`, `functions/src/index.ts`, `functions/src/sessions/{joinSession,controlSession,createSession,sessionStore}.ts`, `functions/src/responses/moderateResponse.ts` (pasar equipos a `buildPublicState`)
- Test: `tests/unit/shared/teams.test.ts`, `tests/integration/formTeams.test.ts`, `tests/integration/sessions.test.ts`, `tests/rules/firestore.rules.test.ts`

**Interfaces (Produces):**

```ts
export function assignTeams(uids: string[], teamIds: string[], current: Record<string, string>, rand: () => number): Record<string, string>;
// Conserva `current`; reparte al resto (orden barajado con rand) siempre al equipo más pequeño. Devuelve el mapa completo uid→teamId.
export function teamSizes(teamIds: string[], assignment: Record<string, string>): Record<string, number>;   // incluye equipos con 0
export function smallestTeam(teamIds: string[], sizes: Record<string, number>): string;                    // empate: primero en teamIds
export function buildPublicState(sessionId, state, slides, results, updatedAtIso, extras?: { teams?: Team[] | null; scoreboard?: Scoreboard | null }): PublicState
// publicState.teams = state.teamsFormed ? (extras.teams ?? null) : null
```

- Callable `formTeams` (spec §6.4): `formTeamsSchema = { requestId, sessionId, expectedRevision: int ≥ 0, reshuffle?: boolean }`; resultado `{ revision, publicState, teamSizes }`. Errores: no dueño → `FORBIDDEN`; sesión `ended` → `SESSION_ENDED`; presentación sin equipos → `INVALID_ARGUMENT` «Esta presentación no define equipos.»; revisión vieja → `REVISION_CONFLICT`. Lee todos los miembros en la transacción, escribe `teamId` solo en los que cambian, guarda `teamSizes` y `teamsFormed: true` en la sesión, conserva `results` y `scoreboard` del estado público anterior.
- `joinSession`: si la sesión tiene `teamsFormed`, el miembro **nuevo** recibe `teamId = smallestTeam(...)` y `teamSizes` se incrementa en la misma transacción (un reingreso no cambia de equipo).
- `useOwnMember(sessionId, uid): { teamId: string | null }` — suscripción al propio documento de miembro.
- Todos los `buildPublicState` existentes pasan `extras.teams` desde `loadVersion`.

- [ ] **Step 1: pruebas que fallan**

```ts
it("reparte parejo: 40 personas en 8 equipos → 5 cada uno", () => {});
it("diferencia máxima de 1 con 43 personas", () => {});
it("conserva asignaciones existentes y solo coloca a los nuevos", () => {});
it("determinista con el mismo rand", () => {});
it("smallestTeam desempata por orden", () => { expect(smallestTeam(["a","b"], { a: 2, b: 2 })).toBe("a"); });
// integración
it("formTeams asigna a todos, publica teams y es idempotente con el mismo requestId", async () => {});
it("quien entra después cae en el equipo más pequeño (Review Focus 3)", async () => {});
it("reshuffle redistribuye; sin reshuffle no mueve a nadie", async () => {});
it("presentación sin equipos → INVALID_ARGUMENT; no dueño → FORBIDDEN", async () => {});
// reglas: un miembro lee su propio documento de miembro y no el de otro (si ya existe la prueba, extenderla con teamId)
```

- [ ] **Step 2:** implementar. **Step 3:** tres suites en verde. **Step 4:** commit `feat: formación de equipos equilibrada y asignación al unirse`.

---

### Task 10: Voto entre equipos y entrega por equipo

**Files:**
- Create: `shared/src/interactions/{team-vote,team-link}.ts`, `src/interactions/team-vote/{MobileInput,TeamVoteResults}.tsx`, `src/interactions/team-link/{MobileInput,TeamGallery}.tsx`
- Modify: `shared/src/interactions/{types,registry,moderation}.ts`, `shared/src/schema/presentation.ts`, `functions/src/responses/submitResponse.ts`, `src/interactions/registry.tsx`, `src/features/participant/ParticipantPage.tsx`
- Test: `tests/unit/shared/{interactions,presentation}.test.ts`, `tests/integration/submitResponse.test.ts`, `tests/unit/web/{TeamVote,TeamLink}.test.tsx`

**Interfaces:** spec §6.1–6.2 y §6.4. `MobileInputProps` gana `teams?: Team[] | null` y `teamId?: string | null` (los pasa `ParticipantPage` desde `state.teams` y `useOwnMember`). `Results` recibe también `teams?: Team[] | null`. `MODERATED_TYPES` gana `"team-link"`; `moderationText({url,note})` = `note ? `${url} — ${note}` : url`.

- `team-vote.validateResponse`: `teamId` debe existir en `ctx.teams`; si `!allowOwnTeam && value.teamId === ctx.teamId` → issue «No puedes votar por tu propio equipo.». `aggregate`: conteo por cada equipo de `ctx.teams` (0 incluido).
- `team-link.validateResponse`: `url` https (mismo criterio que el esquema), ≤ 500; `note` recortada, ≤ `noteMaxLength`. `aggregate`: por equipo, la respuesta **aprobada** más reciente (`updatedAtMs`) entre registros con ese `teamId`; orden de `ctx.teams`; equipos sin entrega aprobada no aparecen.
- `submitResponse`: para estos dos tipos, si la sesión no tiene equipos formados o el miembro no tiene `teamId` → `fail("INVALID_ARGUMENT", "Aún no tienes equipo.")`.
- Esquema: una presentación con `team-vote`/`team-link` sin `settings.teams` es inválida.

- [ ] **Step 1: pruebas que fallan**

```ts
it("team-vote rechaza equipo inexistente y el propio", () => {});
it("team-vote permite el propio si allowOwnTeam", () => {});
it("team-vote cuenta todos los equipos, incluso con 0", () => {});
it("team-link exige https y respeta noteMaxLength", () => { /* "http://…", "javascript:…", "canva.com/x" → error */ });
it("team-link: una entrada por equipo, la aprobada más reciente; pendientes y ocultas no cuentan", () => {});
// integración (Review Focus 3)
it("sin equipo → INVALID_ARGUMENT «Aún no tienes equipo.»", async () => {});
it("votar por el equipo propio → INVALID_ARGUMENT", async () => {});
it("la entrega queda pending y aparece en resultados al aprobarla", async () => {});
```

UI: voto — lista de equipos como botones con color, número y nombre; el propio aparece deshabilitado con «Tu equipo» cuando no se permite; sin equipo: aviso «Aún no tienes equipo.». Resultados del voto: barras con color y nombre del equipo, la más votada con «Más votada». Entrega — campo URL (`type="url"`, `inputMode="url"`), nota opcional con contador, texto «Una entrega por equipo: la última aprobada reemplaza a la anterior». `TeamGallery` (`wide: true`): una tarjeta por equipo con nombre, nota y el enlace como texto + botón «Abrir»; equipos sin entrega: «Sin entrega todavía».

- [ ] **Step 2:** implementar. **Step 3:** tres suites en verde. **Step 4:** commit `feat: voto entre equipos y entrega de enlace por equipo`.

---

### Task 11: Tabla de puntos

**Files:**
- Create: `shared/src/session/scoreboard.ts`, `functions/src/sessions/scoreboard.ts`, `src/features/projector/Scoreboard.tsx`
- Modify: `shared/src/session/{commands,public-state}.ts`, `shared/src/index.ts`, `functions/src/sessions/controlSession.ts`
- Test: `tests/unit/shared/scoreboard.test.ts`, `tests/unit/shared/session.test.ts`, `tests/integration/controlSession.test.ts`, `tests/unit/web/Scoreboard.test.tsx`

**Interfaces:**

```ts
export interface Scoreboard { individuals: { name: string; points: number }[]; teams: { teamId: string; average: number; members: number }[] | null; maxPoints: number }
export function computeScoreboard(input: {
  quizzes: Extract<Interaction, { type: "quiz" }>[];
  responses: { uid: string; activityId: string; value: ResponseValue }[];
  members: { uid: string; alias: string | null; admittedAtMs: number; teamId: string | null }[];
  teams: Team[] | null;
}): Scoreboard;
```

Reglas: puntos = suma de `config.points` de quiz acertados; `individuals` = 5 mejores con puntos > 0 (empate: quien ingresó antes); `name` = alias o «Participante N» (N por orden de ingreso, igual que la exportación); `teams` = promedio (2 decimales) por equipo con ≥ 1 miembro, en orden de `teams`, o `null` si no hay equipos formados; `maxPoints` = suma de `points` de todos los quiz.
`CommandResult` (ok) gana `recomputeScoreboard: boolean`: verdadero al **entrar** por `navigate`/`start` a un slide con `scoreboard: true` y con `refreshResults` estando en uno (que ahí deja de exigir resultados visibles). `controlSession`: si toca recalcular, lee respuestas de los quiz y miembros en la transacción (lecturas antes de escrituras); en cualquier otro comando sobre ese slide conserva el `scoreboard` del estado público anterior; fuera de un slide `scoreboard`, `null`.

- [ ] **Step 1: pruebas que fallan**

```ts
it("suma puntos de aciertos y ordena", () => {});
it("máximo 5 individuales, sin los de 0 puntos, empate por ingreso", () => {});
it("usa alias o Participante N", () => {});
it("promedio por equipo con 2 decimales; null sin equipos", () => {});
it("navegar a un slide scoreboard pide recalcular; refreshResults ahí también", () => {});
// integración: 2 quiz, 3 miembros con respuestas → public.scoreboard esperado; al salir del slide → null
```

UI `Scoreboard({ scoreboard, teams })`: podio de individuales (posición, nombre como texto plano, puntos) y barras de promedio por equipo con color/nombre; vacío: «Aún no hay puntos».

- [ ] **Step 2:** implementar. **Step 3:** tres suites en verde. **Step 4:** commit `feat: tabla de puntos del quiz`.

---

### Task 12: Proyector

**Files:**
- Modify: `src/features/projector/{ProjectorPage.tsx,RevealDeck.tsx,projector.css}`
- Create: `src/features/projector/{Lobby,JoinBar,ResultsPanel}.tsx`
- Test: `tests/unit/web/{ProjectorPage,RevealDeck}.test.tsx`

**Interfaces (Consumes):** `Countdown`, `Card`, tokens (Task 1); `state.slide`, `state.timer`, `state.activityEndsAtMs`, `state.teams`, `state.scoreboard` (todos con `?? null`); `InteractionUi.wide`; `Scoreboard` (Task 11); `usePresenceCount` (existente).

Comportamiento (spec §7.2):
- **Sala de espera** (`status === "lobby"`): título, QR ≥ 320 px, URL y código en grande, «{n} conectados»; si hay cronómetro, cuenta atrás con la etiqueta «Empezamos en».
- **Slides:** `SlideSection` aplica `data-layout` y pinta `kicker` y título según layout; estilos por layout en `projector.css` con los tokens. El título del slide se muestra desde `slide.title` **solo** si el Markdown no empieza con un encabezado `#` (para no duplicar).
- **JoinBar** inferior siempre que la sesión esté `live`: URL, código, QR 96 px y, con actividad abierta, «{n} respuestas» (`useResponses` del dueño; se suscribe con actividad actual aunque no haya resultados en vivo).
- **Cronómetro** arriba a la derecha: `state.timer` (tamaño `lg`); si no hay y existe `activityEndsAtMs`, ese.
- **Resultados:** `ResultsPanel` lateral o ancho según `wide`; pasa `teams` a `Results`; en vivo adjunta `baseline` de la instantánea (Task 8). Con `state.scoreboard`, panel ancho con `Scoreboard`.
- Franja «Equipos formados: mira tu teléfono» durante 20 s desde que `state.teams` pasa de `null` a lista.
- Pantalla final: «Gracias» con el tema.

- [ ] **Step 1: pruebas que fallan** (extender las existentes, sin perder ninguna)

```tsx
it("lobby muestra QR, código y conectados", () => {});
it("estado público antiguo (sin slide/timer/teams/scoreboard) renderiza sin errores (Review Focus 1)", () => {});
it("muestra el cronómetro de state.timer y «¡Tiempo!» si ya venció (Review Focus 5)", () => {});
it("usa activityEndsAtMs cuando no hay cronómetro", () => {});
it("la barra de unión sigue visible en vivo y cuenta respuestas con la actividad abierta", () => {});
it("resultados anchos para nube/pin/galería y laterales para barras", () => {});
it("muestra la tabla de puntos cuando state.scoreboard existe", () => {});
it("RevealDeck aplica data-layout y kicker", () => {});
```

- [ ] **Step 2:** implementar siguiendo §7.1. **Step 3:** `typecheck`, `test:unit`, `build`. **Step 4:** commit `feat: proyector con tema nuevo, sala de espera, cronómetro y paneles de resultados`.

---

### Task 13: Teléfono

**Files:**
- Modify: `src/features/participant/{ParticipantPage.tsx,JoinPage.tsx}`, `src/interactions/{multiple-choice,free-text,scale}/MobileInput.tsx` (solo estilo/tokens), `src/components/Layout.tsx` si hace falta
- Create: `src/features/participant/{SlideCard,TeamBadge,PhoneLinks}.tsx`
- Test: `tests/unit/web/{ParticipantPage,JoinPage}.test.tsx`

Comportamiento (spec §7.3):
- Encabezado fijo: `TeamBadge` (color, «Equipo {n} · {nombre}») cuando `state.teams` y `useOwnMember().teamId` existen; `Countdown` `sm` si hay `state.timer` o `activityEndsAtMs`.
- `SlideCard`: kicker, título, `phone.body` como Markdown saneado (`renderMarkdown`), `PhoneLinks` (botones `lg`, `target="_blank" rel="noopener noreferrer"`, texto del enlace + «↗» con `aria-label` «{label} (se abre en otra pestaña)»).
- Tarjeta «Tu misión» con la misión del equipo cuando hay equipo (plegable: `<details>` abierto la primera vez).
- Con actividad: entrada o resultados como hoy, pasando `teams`, `teamId` y `own`. Sin actividad y sin `phone`: «Mira la pantalla principal» bajo el título del slide.
- Sala de espera: «¡Ya estás dentro!» + alias si lo dio + «Esperando a que empiece la presentación».
- Al enviar: confirmación con icono y texto («Respuesta recibida»), sin depender del color.
- `/join`: mismos campos y textos; el aviso de retención gana una segunda frase: «Si das un alias, puede aparecer en la tabla de puntos.»

- [ ] **Step 1: pruebas que fallan** (extender las existentes)

```tsx
it("muestra título, instrucciones y enlaces del slide", () => { /* enlace con target _blank y rel noopener noreferrer */ });
it("estado público antiguo sin slide muestra «Mira la pantalla principal» (Review Focus 1)", () => {});
it("muestra equipo y misión cuando hay equipos", () => {});
it("muestra el cronómetro", () => {});
it("phone.body con HTML peligroso se sanea", () => { /* <script> y onerror no llegan al DOM */ });
it("pasa la respuesta propia a los resultados del quiz", () => {});
```

- [ ] **Step 2:** implementar. **Step 3:** `typecheck`, `test:unit`, `build`. **Step 4:** commit `feat: teléfono con instrucciones, enlaces, equipo y cronómetro`.

---

### Task 14: Panel del presentador

**Files:**
- Modify: `src/features/presenter/{ControlPage.tsx,ModerationPanel.tsx}`, `src/features/sessions/{useSessionDoc.ts,useVersion.ts}` (exponer `teamSizes`, `startedAtMs`, `teamsFormed`, `settings.teams`)
- Create: `src/features/presenter/{SlideNavigator,TimerControls,TeamsCard,PaceClock}.tsx`
- Test: `tests/unit/web/ControlPage.test.tsx`, `tests/unit/web/{TimerControls,TeamsCard,SlideNavigator}.test.tsx`

Comportamiento (spec §7.4):
- `SlideNavigator`: lista ordenada de slides (número, kicker/título, `plannedMinute` como «min 35», distintivo textual del tipo de actividad); el actual con `aria-current="true"`; clic → `navigate`. Deshabilitada fuera de `live`.
- `PaceClock`: «Vas en {m} min» desde `startedAtMs`; si el slide actual tiene `plannedMinute`: «· plan {p}» y «(+{d} min)» cuando va atrasado más de 1 min.
- `TimerControls`: botón «Iniciar {m:ss}» con `timerSeconds` del slide si existe; preajustes 1, 2, 5 y 10 min; «Detener» si hay cronómetro; muestra `Countdown`.
- `TeamsCard` (solo si la presentación define equipos): antes de formar, «Formar equipos» → `formTeams`; después, lista de equipos con tamaño y «Volver a repartir» (confirmación «Se cambiarán los equipos de todos. ¿Continuar?») → `reshuffle: true`. Aplica el `publicState` devuelto.
- Atajos: `←`/`→` navegan cuando el foco no está en un campo de texto.
- Moderación visible para los tres tipos moderados (`isModerated`); en `team-link` cada fila muestra equipo y un enlace «Abrir» a la URL. Resultados privados usan `aggregate(..., { teams })` y pasan `teams`.
- Para un quiz, el panel indica la opción correcta.

- [ ] **Step 1: pruebas que fallan**

```tsx
it("navegar desde la lista envía navigate con el slide elegido", () => {});
it("inicia el cronómetro sugerido y los preajustes; detener", () => { /* startTimer {seconds: 300}; preajuste 2 min → 120 */ });
it("formar equipos llama a formTeams y luego muestra tamaños", () => {});
it("reloj de ritmo con atraso", () => {});
it("flechas navegan; no si el foco está en un input", () => {});
it("modera nube de palabras y entregas", () => {});
```

- [ ] **Step 2:** implementar. **Step 3:** `typecheck`, `test:unit`, `build`. **Step 4:** commit `feat: panel con navegación por slides, cronómetro, equipos y ritmo`.

---

### Task 15: Reportes y exportación

**Files:**
- Modify: `functions/src/reports/{buildExport,exportSession}.ts`, `src/features/reports/ReportsPage.tsx`
- Test: `tests/unit/functions/buildExport.test.ts` (crear si no existe; las pruebas actuales de exportación viven en `tests/integration/exportSession.test.ts` y `tests/unit/functions/csv.test.ts`), `tests/integration/exportSession.test.ts`, `tests/unit/web/ReportsPage.test.tsx`

**Interfaces:**
- `CSV_HEADER` gana `"equipo"` **al final**. `ExportInput` gana `teams: Team[] | null` y `teamId` en miembros y respuestas. `ExportJson` gana `teams` y `teamId` por respuesta.
- `displayValue` por tipo: `word-cloud` → palabras unidas con ` | `; `quiz` → etiqueta + ` (correcta)`/` (incorrecta)`; `pin` → `x=0.123; y=0.456`; `team-vote` → nombre del equipo; `team-link` → `url` + ` — nota` si hay.
- Columna `moderacion` rellena para los tipos moderados. `aggregate` recibe `{ teams, baseline }` (la comparación también en el reporte).
- `ReportsPage`: `TYPE_LABEL` para todos («Nube de palabras», «Quiz», «Pin en plano», «Voto entre equipos», «Entrega por equipo»); resultados con los componentes del registro, pasando `teams`.

- [ ] **Step 1: pruebas que fallan** — una fila por tipo nuevo con el valor esperado; cabecera termina en `equipo`; miembro sin equipo → celda vacía; el JSON incluye `teams`; una celda que empiece por `=` en una palabra o nota sigue escapándose (formula injection). **Step 2:** implementar. **Step 3:** tres suites en verde. **Step 4:** commit `feat: reportes y exportación para los tipos nuevos y equipos`.

---

### Task 16: La charla completa

**Files:**
- Create: `presentaciones/ia-en-tus-manos.json`, `docs/charla/guia-del-facilitador.md`, `tests/unit/shared/charla.test.ts`
- Modify: `README.md` (sección «La charla»)

**Fuente:** `IA-en-tus-manos-GuateGeeks.md` (leer completo) y spec §8. Tono: cercano, claro, inclusivo, sin jerga ni promesas; ejemplos de Guatemala sin estereotipos. **No inventar** fecha, sede, premios, patrocinadores, cifras ni logotipos; lo que falte va como marcador visible `[POR DEFINIR: …]`. Texto visible corto (una idea por slide); el detalle va en `notes` (guion del facilitador, qué botón tocar en el panel, plan B si falla la herramienta).

`presentationId: "ia-en-tus-manos"`, `versionId: "v1"`, `settings: { liveResults: true, autoApproveText: false, teams: [8 equipos t1…t8 con las misiones del documento] }`. Todos los slides en una sola fila (`h` creciente, `v: 0`), cada uno con `plannedMinute`. Secuencia obligatoria (id · layout · minuto · contenido):

| Bloque | Slides |
|---|---|
| Bienvenida 0–10 | `portada` title 0 · `como-participar` 2 · `enc-experiencia` MC **donut** «¿Cuánto has usado IA?» 3 · `enc-palabra` **word-cloud** (1 palabra) «En una palabra: ¿qué es la IA para ti?» 5 · `enc-confianza-antes` **scale** 1–5 «¿Qué tan capaz te sientes de usar IA para resolver algo real?» 7 · `enc-mapa` **pin** (x: «la uso poco ↔ la uso mucho», y: «desconfío ↔ confío») 8 |
| IA en simple 10–20 | `seccion-ia` section 10 · `ia-en-simple` 11 · `quiz-seguridad` **quiz** 13 («Un asistente de IA puede dar una respuesta falsa con total seguridad» → Verdadero) · `quiz-prompt` **quiz** 15 (qué mejora más una respuesta → dar contexto y formato) · `reglas` 17 (participación y privacidad: sin datos personales, financieros, médicos ni contraseñas) |
| Quick, Draw! 20–35 | `seccion-quickdraw` section 20 · `quickdraw-jugar` 21, `timerSeconds: 360`, `phone.links` a `https://quickdraw.withgoogle.com/` · `quickdraw-aciertos` MC barras 28 · `quickdraw-reflexion` **free-text** 30 · `quickdraw-idea` statement 33 |
| Tu cerebro + IA 35–55 | `seccion-prompt` section 35 · `prompt-v1` 36, timer 240, enlaces a `https://chatgpt.com/` y `https://gemini.google.com/` · `prompt-plantilla` 41, la plantilla del documento en `phone.body` para copiar · `prompt-v2` 43, timer 420, mismos enlaces · `prompt-mejora` **free-text** 50 · `prompt-ingrediente` MC múltiple (máx. 2) 53 |
| Verificar 55–70 | `seccion-verificar` section 55 · `caso` 56: afirmación de práctica **ficticia y verificable** con una fuente que no existe (dejar claro en `notes`: «MATERIAL DE PRÁCTICA, ficticio») · `caso-creer` MC «¿Le crees?» 57 · `caso-investigar` 58, timer 300, enlace a `https://www.perplexity.ai/` · `caso-hallazgo` **free-text** 63 · `caso-revelacion` statement 66 (era material de práctica; convincente ≠ cierto) · `verificar-pasos` 67 · `quiz-privacidad` **quiz** 68 |
| Pausa 70–80 | `pausa` section 70, timer 600 |
| El reto 80–90 | `seccion-reto` section 80 · `equipos` 81 (formar equipos; roles) · `misiones` 84 (lista de las 8) · `entregables` 87 (póster, fuente, riesgo, pitch de 60 s con su guion) |
| Investigar 90–115 | `trabajo-investigar` 90, timer 1500, pasos y enlaces en el teléfono · `pulso` MC «¿Cómo va tu equipo?» (Vamos bien / Necesitamos ayuda / Estamos atascados) 105 |
| Crear 115–140 | `trabajo-crear` 115, timer 1500, enlace a `https://www.canva.com/` · `entrega` **team-link** 132 |
| Presentaciones 140–156 | `pitches` 140, timer 60 (se reinicia por equipo) |
| Votación 156–165 | `voto` **team-vote** (`allowOwnTeam: false`) 156 · `puntos` **scoreboard** 160 · `reconocimientos` 161 |
| Cierre 165–180 | `enc-confianza-despues` **scale** con `compareWith: "enc-confianza-antes"` 165 · `aprendizaje` **free-text** 168 · `eval-evento` scale 1–5 172 · `sugerencia` free-text 174 · `kit` 176 (plantilla de prompt y enlaces en el teléfono; el enlace del kit es un marcador) · `cierre` title 179 |

Los ids de actividad son `act-<id del slide>`. Las tres preguntas de quiz deben tener una respuesta correcta defendible sin datos externos; `points: 100`.

`docs/charla/guia-del-facilitador.md`: el documento original adaptado — qué hace la app y qué sigue siendo externo, agenda con minuto y slide, cómo operar el panel en cada bloque, moderación (cuándo conviene encender «Aprobar textos automáticamente»), hoja del jurado con la rúbrica de 20 puntos para imprimir, contingencias (sin internet, sin una herramienta), lista de preparación (importar el JSON en `https://geek-slides.web.app`, ensayo con 2–3 teléfonos, proyector en pantalla completa) y lo que sigue por definir.

- [ ] **Step 1: prueba que falla** (`charla.test.ts`)

```ts
const file = JSON.parse(readFileSync("presentaciones/ia-en-tus-manos.json", "utf8"));
it("es una presentación válida", () => { const r = parsePresentation(file); expect(r.ok, r.ok ? "" : r.issues.join("\n")).toBe(true); });
it("la agenda cubre 0–180 sin retroceder", () => { /* plannedMinute definido en todos, no decreciente, primero 0, último ≤ 180 */ });
it("marca cada bloque de la agenda", () => { for (const m of [0, 10, 20, 35, 55, 70, 80, 90, 115, 140, 156, 165]) expect(minutes).toContain(m); });
it("usa todos los tipos de actividad y 8 equipos", () => {});
it("todos los enlaces son https y cada slide tiene notas", () => {});
```

- [ ] **Step 2:** escribir el JSON y la guía. **Step 3:** `test:unit` en verde. **Step 4:** commit `feat: presentación «IA en tus manos» y guía del facilitador`.

---

### Task 17: Recorrido completo y README

**Files:**
- Create: `tests/e2e/taller.spec.ts`
- Modify: `tests/e2e/helpers.ts`, `README.md`

- [ ] **Step 1:** e2e con `presentaciones/ia-en-tus-manos.json` (presentador + 2 teléfonos en contextos separados): importar y crear sesión → sala de espera con QR en el proyector → unirse → iniciar → el teléfono muestra título y enlace del slide → cronómetro visible en proyector y teléfono → nube de palabras: enviar, aprobar en el panel, publicar, verla en el proyector → quiz: responder, publicar, el teléfono ve «¡Correcto!» o «La respuesta era …» → formar equipos: cada teléfono ve su equipo → entrega de un equipo, aprobar, galería → voto: el equipo propio está deshabilitado → tabla de puntos → finalizar → el reporte muestra los tipos nuevos y el CSV termina la cabecera en `equipo`. Saltar entre slides con el navegador de slides del panel.
- [ ] **Step 2:** los dos e2e anteriores siguen pasando (ajustar selectores si el tema los rompió, sin debilitar aserciones).
- [ ] **Step 3:** README: sección de la Entrega 3 (tipos nuevos, cronómetro, equipos, tema, la charla), tabla de campos nuevos del JSON, y resultados de validación reales de esta rama.
- [ ] **Step 4:** `npm run typecheck && npm run test:unit && npm run test:emu && METADATA_SERVER_DETECTION=none npm run test:e2e && npm run build` todo en verde. **Step 5:** commit `test: recorrido completo del taller y README de la entrega 3`.
