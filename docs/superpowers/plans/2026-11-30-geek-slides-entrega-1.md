# Geek Slides — Entrega 1 (recorrido vertical) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Construir el recorrido completo de Geek Slides (importar presentación → sesión con código/QR → móviles se unen → panel navega → proyector Reveal sigue → opción múltiple → resultados publicados/en vivo → finalizar) corriendo contra Firebase Emulator Suite.

**Architecture:** Monorepo con workspaces npm: SPA React en la raíz (`src/`), lógica pura compartida en `shared/` (esquemas Zod, registro de interacciones, máquina de estados de sesión) y Cloud Functions callable en `functions/` (empaquetadas con esbuild, que incorpora `shared`). Firestore es autoridad y canal de difusión: cada comando reescribe `sessions/{id}` y `sessions/{id}/public/state` en la misma transacción. RTDB solo guarda presencia y el espejo de admisión que la autoriza.

**Tech Stack:** React 19.3 + react-router 8, Vite 8, TypeScript 7 (fallback `^5.9` si alguna herramienta no lo soporta; anotarlo en el README), Tailwind CSS 4 (`@tailwindcss/vite`), Reveal.js 6, Firebase JS SDK 13, firebase-admin 14, firebase-functions 7 (2.ª gen, Node 22), Zod 4, Vitest 5 (+ jsdom, @testing-library/react), @firebase/rules-unit-testing 6, Playwright 1.65, esbuild 0.28, marked 18, DOMPurify 3, qrcode 1.5. Versiones consultadas en npm el 2026-11-30; fijar con `^` en esa línea mayor.

**Spec:** `docs/superpowers/specs/2026-11-30-geek-slides-entrega-1-design.md` (diseño aprobado), que se apoya en `docs/paquete-especificacion/ESPECIFICACION.md`. Leer ambos antes de empezar cualquier tarea.

## Global Constraints

- Solo emuladores. ID de proyecto `demo-geek-slides` (el prefijo `demo-` impide tocar recursos reales). Nunca ejecutar `firebase deploy`, `firebase login` ni crear proyectos.
- Toda la UI en español. Objetivos táctiles ≥ 44 px, foco visible, etiquetas accesibles, no depender solo del color, respetar `prefers-reduced-motion`.
- El alias nunca aparece en `public/state`, en el proyector ni en resultados.
- Ningún cliente escribe en Firestore; en RTDB solo `liveSessions/{sid}/presence/{uid}/{connId}` propio.
- No registrar en logs texto libre de respuestas, alias, tokens ni códigos en claro.
- Códigos de error estables (de `shared/src/errors.ts`): `UNAUTHENTICATED`, `FORBIDDEN`, `INVALID_ARGUMENT`, `INVALID_CODE`, `SESSION_FULL`, `SESSION_ENDED`, `REVISION_CONFLICT`, `STALE_ACTIVITY`, `ACTIVITY_CLOSED`, `ALREADY_SUBMITTED`, `RATE_LIMITED`, `UNAVAILABLE`.
- Cupo de sesión 300 miembros. Límite de código: 10 fallos por UID en 10 min. Código: 6 caracteres del alfabeto `ABCDEFGHJKLMNPQRSTUVWXYZ23456789`, guardado como SHA-256, caduca a las 12 h o al finalizar. Alias: recortado, máx. 40 caracteres.
- `requestId`: `/^[A-Za-z0-9_-]{8,64}$/`. IDs de slide/actividad/opción: `/^[A-Za-z0-9_-]{1,64}$/`.
- Archivo de presentación ≤ 1 000 000 bytes (UTF-8 de `JSON.stringify`); otros cuerpos de callable ≤ 16 KB.
- Sin secretos en el repo; `.env.example` con valores de demostración.

## Review Focus

1. **Doble toque / reintento tras timeout al responder:** el reintento debe reutilizar el mismo `requestId` y mostrar una sola confirmación; nunca «guardado» sin respuesta positiva. → Task 11 (`callFunction` reutiliza `requestId`) y Task 13 (botón deshabilitado mientras envía).
2. **Teléfono que pierde conexión a mitad de la actividad:** debe mostrar «Reconectando…», conservar lo último visto y deshabilitar el envío hasta recibir un snapshot del servidor (no de caché). → Task 13 (prueba con `fromCache: true`).
3. **Presentador que pulsa «Siguiente» dos veces rápido o tiene dos pestañas:** no debe saltar dos slides por error; el segundo comando choca con `REVISION_CONFLICT`, el panel se actualiza y avisa. → Task 9 (integración) y Task 14 (botones deshabilitados mientras hay comando en curso; aviso de conflicto).
4. **Markdown malicioso en la presentación** (`<script>`, `<img onerror>`, `javascript:`): se renderiza sin ejecutar nada. → Task 15 (`renderMarkdown`).
5. **Código escrito con minúsculas, espacios o guion** (`abc 123`, `abc-123`): se acepta igual que `ABC123`; un código de sesión finalizada da `INVALID_CODE`. → Task 5 (`normalizeJoinCode`) y Task 8.

---

## File Structure

```text
package.json  tsconfig.json  vite.config.ts  vitest.config.ts  vitest.emulator.config.ts  playwright.config.ts
firebase.json  .firebaserc  firestore.rules  firestore.indexes.json  database.rules.json  storage.rules
.env.example  .gitignore  index.html  README.md
examples/presentacion-demo.json                 ejemplo del paquete + "settings": {"liveResults": true}
shared/package.json                             @geek-slides/shared, "exports": {".": "./src/index.ts"}
shared/src/index.ts                             reexporta todo
shared/src/errors.ts                            ErrorCode, ERROR_CODES
shared/src/ids.ts                               esquemas de ID y requestId
shared/src/schema/presentation.ts               tipos y parsePresentation
shared/src/interactions/{types,registry,multiple-choice,free-text,scale}.ts
shared/src/session/{types,slides,commands,public-state}.ts
functions/package.json  functions/tsconfig.json  functions/build.mjs
functions/src/index.ts                          exports onCall
functions/src/lib/{admin,callable,receipts,codes}.ts
functions/src/presentations/importPresentation.ts
functions/src/sessions/{createSession,joinSession,controlSession,results}.ts
functions/src/responses/submitResponse.ts
src/main.tsx  src/app/{App,routes}.tsx  src/styles/index.css
src/lib/{firebase,callFunction,errors,markdown,publicUrl}.ts
src/components/{Button,ErrorBanner,QrCode,Layout}.tsx
src/features/auth/{useAuthUser,signIn}.ts
src/features/presentations/PresentationsPage.tsx
src/features/sessions/{usePublicState,useSessionDoc,useVersion}.ts
src/features/participant/{JoinPage,ParticipantPage,presence}.tsx|ts
src/features/presenter/{ControlPage,usePresenceCount,useResponses}.tsx|ts
src/features/projector/{ProjectorPage,RevealDeck}.tsx
src/interactions/registry.tsx
src/interactions/multiple-choice/{MobileInput,ResultsBars}.tsx
tests/unit/{shared,functions,web}/   tests/rules/   tests/integration/   tests/e2e/
```

Convención: los handlers de Functions son funciones puras de `(ctx: CallContext, data: T)`; `functions/src/index.ts` los envuelve con `onCall`. Las pruebas de integración llaman a los handlers directamente contra los emuladores.

---

### Task 1: Andamiaje del monorepo, emuladores y scripts

**Files:**
- Create: `package.json`, `tsconfig.json`, `vite.config.ts`, `vitest.config.ts`, `vitest.emulator.config.ts`, `index.html`, `src/main.tsx`, `src/app/App.tsx`, `src/styles/index.css`, `shared/package.json`, `shared/src/index.ts`, `functions/package.json`, `functions/tsconfig.json`, `functions/build.mjs`, `functions/src/index.ts`, `firebase.json`, `.firebaserc`, `firestore.rules`, `database.rules.json`, `storage.rules`, `firestore.indexes.json`, `.env.example`, `.gitignore`, `examples/presentacion-demo.json`
- Test: `tests/unit/smoke.test.ts`, `tests/rules/smoke.test.ts`

**Interfaces:**
- Produces: scripts raíz `dev`, `build`, `typecheck`, `build:functions`, `emulators`, `test:unit`, `test:emu`, `test:e2e`; paquete `@geek-slides/shared` importable desde web, functions y tests; emuladores auth 9099, firestore 8080, database 9000, functions 5001, storage 9199, UI 4000, todos con `"host": "0.0.0.0"`.

- [ ] **Step 1: Crear `package.json` raíz** con `"private": true`, `"type": "module"`, `"workspaces": ["shared", "functions"]`, `"engines": {"node": ">=22.12"}` y scripts:
  - `dev`: `vite --host 0.0.0.0`
  - `typecheck`: `tsc --noEmit -p tsconfig.json && tsc --noEmit -p functions/tsconfig.json`
  - `build`: `npm run typecheck && vite build`
  - `build:functions`: `npm run build -w functions`
  - `emulators`: `npm run build:functions && firebase emulators:start --project demo-geek-slides`
  - `test:unit`: `vitest run --config vitest.config.ts`
  - `test:emu`: `firebase emulators:exec --project demo-geek-slides --only auth,firestore,database,storage "vitest run --config vitest.emulator.config.ts"`
  - `test:e2e`: `npm run build:functions && firebase emulators:exec --project demo-geek-slides --only auth,firestore,database,functions "playwright test"`

  Instalar las dependencias del Tech Stack (web en raíz; `firebase-admin`, `firebase-functions`, `zod` en `functions`; `zod` en `shared`; herramientas de prueba como devDependencies en raíz).
- [ ] **Step 2: Configurar Vite + Tailwind 4 + React** (`vite.config.ts` con `@vitejs/plugin-react` y `@tailwindcss/vite`; `src/styles/index.css` con `@import "tailwindcss";`). `App.tsx` muestra «Geek Slides» por ahora. `tsconfig.json` con `strict`, `noUncheckedIndexedAccess`, `jsx: react-jsx`, incluye `src`, `shared/src`, `tests`.
- [ ] **Step 3: Configurar `functions`**: `package.json` con `"main": "lib/index.js"`, `"engines": {"node": "22"}`, script `build`: `node build.mjs`. `build.mjs` usa esbuild: entrada `src/index.ts`, `bundle: true`, `platform: "node"`, `format: "cjs"`, `target: "node22"`, `external: ["firebase-admin", "firebase-functions"]`, salida `lib/index.js`. `src/index.ts` exporta vacío por ahora.
- [ ] **Step 4: Configurar Firebase**: `.firebaserc` `{"projects": {"default": "demo-geek-slides"}}`. `firebase.json`: `firestore` (rules, indexes), `database` (rules), `storage` (rules), `functions` (`source: "functions"`, `predeploy: ["npm run build -w functions"]`), `hosting` (`public: "dist"`, rewrite `** → /index.html`), `emulators` con los puertos de Interfaces y `"singleProjectMode": true`. Reglas iniciales: todo denegado en las tres.
- [ ] **Step 5: Configurar Vitest**: `vitest.config.ts` incluye `tests/unit/**/*.test.{ts,tsx}`, entorno `node`. `vitest.emulator.config.ts` incluye `tests/rules/**` y `tests/integration/**`, `fileParallelism: false`, `testTimeout: 20000`.
- [ ] **Step 6: Escribir pruebas humo**: `tests/unit/smoke.test.ts` importa `SHARED_READY` de `@geek-slides/shared` (exportar `export const SHARED_READY = true`) y comprueba que es `true`. `tests/rules/smoke.test.ts` crea `initializeTestEnvironment({projectId: "demo-geek-slides", firestore: {rules}, database: {rules}})` y comprueba con `assertFails` que un usuario autenticado no puede leer `sessions/x`.
- [ ] **Step 7: Ejecutar** `npm run test:unit` → PASS (1 prueba). `npm run test:emu` → PASS (1 prueba; los emuladores arrancan con Java). `npm run build:functions` → crea `functions/lib/index.js`. `npm run build` → OK.
- [ ] **Step 8: Crear `.env.example`** con `VITE_FIREBASE_PROJECT_ID=demo-geek-slides`, `VITE_FIREBASE_API_KEY=demo-api-key`, `VITE_USE_EMULATORS=true`, `VITE_EMULATOR_HOST=localhost`, `VITE_PUBLIC_BASE_URL=` (vacío = `window.location.origin`). `.gitignore`: `node_modules`, `dist`, `functions/lib`, `.env`, `*.log`, `test-results`, `playwright-report`. Crear `examples/presentacion-demo.json` como copia de `docs/paquete-especificacion/ejemplos/presentacion.json` con `"settings": {"liveResults": true}` y `"notes"` en `slide-02` (`"Pausa para comentar resultados"`).
- [ ] **Step 9: Commit** `chore: andamiaje monorepo, emuladores y scripts de prueba`.

---

### Task 2: Esquema de presentación y validación de importación (shared)

**Files:**
- Create: `shared/src/errors.ts`, `shared/src/ids.ts`, `shared/src/schema/presentation.ts`, `shared/src/interactions/types.ts`
- Modify: `shared/src/index.ts`
- Test: `tests/unit/shared/presentation.test.ts`

**Interfaces:**
- Produces:
  - `ERROR_CODES` (tupla const con los 12 códigos) y `type ErrorCode`.
  - `idSchema`, `requestIdSchema` (Zod).
  - Tipos `MultipleChoiceConfig {options: {id: string; label: string}[]; multiple: boolean; minSelections: number; maxSelections: number}`, `FreeTextConfig {maxLength: number}`, `ScaleConfig {min: number; max: number; step: number; minLabel: string; maxLabel: string}`.
  - `type Interaction` unión discriminada por `type: "multiple-choice" | "free-text" | "scale"` con `id, prompt, config, resultMode, revealPolicy: "presenter-controlled", allowUpdate: boolean, timeLimitSeconds: number | null`.
  - `type Slide {id; h; v; title; content: {type: "markdown"; body: string}; notes?: string; interaction: Interaction | null}`.
  - `type PresentationFile {schemaVersion: 1; presentationId; versionId; title; settings?: {liveResults?: boolean}; slides: Slide[]}`.
  - `type ParseResult<T> = {ok: true; value: T} | {ok: false; issues: string[]}`.
  - `parsePresentation(input: unknown): ParseResult<PresentationFile>`.
  - `MAX_PRESENTATION_BYTES = 1_000_000`.

- [ ] **Step 1: Escribir las pruebas que fallan**:

```ts
const demo = JSON.parse(readFileSync("examples/presentacion-demo.json", "utf8"));
test("acepta la presentación de ejemplo", () => {
  const r = parsePresentation(demo);
  expect(r.ok).toBe(true);
  if (r.ok) expect(r.value.slides).toHaveLength(4);
});
test.each([
  ["schemaVersion incompatible", (p) => { p.schemaVersion = 2; }, /schemaVersion/],
  ["ID de slide duplicado", (p) => { p.slides[1].id = "slide-01"; }, /slide-01/],
  ["posición repetida", (p) => { p.slides[1].h = 0; }, /posición/],
  ["posiciones no contiguas", (p) => { p.slides[3].h = 7; }, /contigu/],
  ["ID de actividad duplicado", (p) => { p.slides[2].interaction.id = "activity-02"; }, /activity-02/],
  ["tipo desconocido", (p) => { p.slides[1].interaction.type = "drawing"; }, /tipo/],
  ["resultMode incompatible", (p) => { p.slides[1].interaction.resultMode = "distribution"; }, /resultMode/],
  ["opción duplicada", (p) => { p.slides[1].interaction.config.options[1].id = "a"; }, /opción/],
  ["maxSelections > 1 sin multiple", (p) => { p.slides[1].interaction.config.maxSelections = 2; }, /maxSelections/],
  ["free-text maxLength 0", (p) => { p.slides[2].interaction.config.maxLength = 0; }, /maxLength/],
  ["free-text maxLength 2001", (p) => { p.slides[2].interaction.config.maxLength = 2001; }, /maxLength/],
  ["escala con paso desalineado", (p) => { p.slides[3].interaction.config.step = 3; }, /step/],
  ["revealPolicy distinta", (p) => { p.slides[1].interaction.revealPolicy = "auto"; }, /revealPolicy/],
  ["ID inseguro", (p) => { p.slides[0].id = "../x"; }, /id/i],
])("rechaza %s", (_n, mutate, msg) => {
  const p = structuredClone(demo); mutate(p);
  const r = parsePresentation(p);
  expect(r.ok).toBe(false);
  if (!r.ok) expect(r.issues.join("\n")).toMatch(msg);
});
test("rechaza entrada que no es objeto", () => expect(parsePresentation("hola").ok).toBe(false));
```

- [ ] **Step 2: Ejecutar** `npx vitest run tests/unit/shared/presentation.test.ts` → FAIL (`parsePresentation` no existe).
- [ ] **Step 3: Implementar** con Zod: esquema estructural + `superRefine` para unicidad de IDs de slide y de actividad, posición `(h,v)` única, contigüidad (`h` cubre `0..H-1`; para cada `h`, `v` cubre `0..V-1`), compatibilidad `resultMode` (`multiple-choice→bar-chart`, `free-text→moderated-list`, `scale→distribution`). Reglas de config: opciones 2–20, IDs únicos, etiquetas 1–200; `1 ≤ minSelections ≤ maxSelections ≤ options.length`; si `multiple === false` entonces `maxSelections === 1`. `maxLength` entero 1–2000. Escala: `min < max`, `step > 0`, `(max−min)/step` entero (tolerancia 1e-9), etiquetas ≤ 50. Límites: título ≤ 200, `body` ≤ 20 000, `notes` ≤ 10 000, `prompt` ≤ 500, slides 1–200, `timeLimitSeconds` null o entero 5–3600. Mensajes en español con la ruta (`slides[1].interaction.config.options[1].id: opción duplicada "a"`). Tipo desconocido: «tipo de actividad desconocido».
- [ ] **Step 4: Ejecutar** la misma prueba → PASS.
- [ ] **Step 5: Commit** `feat(shared): esquema y validación de presentaciones`.

---

### Task 3: Registro de interacciones: validación de respuestas y agregación (shared)

**Files:**
- Create: `shared/src/interactions/{registry,multiple-choice,free-text,scale}.ts`
- Modify: `shared/src/interactions/types.ts`, `shared/src/index.ts`
- Test: `tests/unit/shared/interactions.test.ts`

**Interfaces:**
- Consumes: `Interaction`, `ParseResult` (Task 2).
- Produces:
  - `type ResponseValue = {optionIds: string[]} | {text: string} | {value: number}`.
  - `type ActivityResults = {type: "multiple-choice"; respondents: number; counts: Record<string, number>} | {type: "free-text"; respondents: number} | {type: "scale"; respondents: number; distribution: Record<string, number>; mean: number | null}`.
  - `validateResponse(interaction: Interaction, value: unknown): ParseResult<ResponseValue>` (devuelve valor **normalizado**: `optionIds` ordenados, texto recortado).
  - `sameResponse(a: ResponseValue, b: ResponseValue): boolean`.
  - `aggregate(interaction: Interaction, values: ResponseValue[]): ActivityResults`.
  - `toPublicActivity(interaction: Interaction): PublicActivity` (copia solo `id, type, prompt, config, resultMode, revealPolicy, allowUpdate, timeLimitSeconds`).
  - `SUPPORTED_RESPONSE_TYPES = ["multiple-choice"] as const` (tipos que aceptan envíos en esta entrega).

- [ ] **Step 1: Escribir las pruebas que fallan** (usar las interacciones de `examples/presentacion-demo.json`; `mc` = activity-02, `ft` = activity-03, `sc` = activity-04; `mcMulti` = `mc` con `multiple: true, minSelections: 1, maxSelections: 2`):

```ts
expect(validateResponse(mc, {optionIds: ["a"]})).toEqual({ok: true, value: {optionIds: ["a"]}});
expect(validateResponse(mc, {optionIds: ["z"]}).ok).toBe(false);          // inexistente
expect(validateResponse(mc, {optionIds: []}).ok).toBe(false);             // bajo mínimo
expect(validateResponse(mc, {optionIds: ["a", "b"]}).ok).toBe(false);     // sobre máximo
expect(validateResponse(mcMulti, {optionIds: ["b", "a"]})).toEqual({ok: true, value: {optionIds: ["a", "b"]}});
expect(validateResponse(mcMulti, {optionIds: ["a", "a"]}).ok).toBe(false); // repetidas
expect(validateResponse(mc, {optionIds: ["a"], extra: 1}).ok).toBe(false); // claves extra
expect(validateResponse(ft, {text: "  hola  "})).toEqual({ok: true, value: {text: "hola"}});
expect(validateResponse(ft, {text: "   "}).ok).toBe(false);
expect(validateResponse(ft, {text: "x".repeat(501)}).ok).toBe(false);
expect(validateResponse(sc, {value: 3}).ok).toBe(true);
for (const v of [0, 6, 2.5, NaN, Infinity, "3"]) expect(validateResponse(sc, {value: v}).ok).toBe(false);
expect(sameResponse({optionIds: ["a", "b"]}, {optionIds: ["a", "b"]})).toBe(true);
expect(sameResponse({optionIds: ["a"]}, {optionIds: ["b"]})).toBe(false);
expect(aggregate(mc, [{optionIds: ["a"]}, {optionIds: ["a"]}, {optionIds: ["c"]}]))
  .toEqual({type: "multiple-choice", respondents: 3, counts: {a: 2, b: 0, c: 1}});
expect(aggregate(mcMulti, [{optionIds: ["a", "b"]}, {optionIds: ["a"]}]).counts).toEqual({a: 2, b: 1, c: 0});
expect(aggregate(sc, [{value: 1}, {value: 5}, {value: 3}]))
  .toEqual({type: "scale", respondents: 3, distribution: {"1": 1, "2": 0, "3": 1, "4": 0, "5": 1}, mean: 3});
expect(aggregate(sc, []).mean).toBeNull();
expect(aggregate(ft, [{text: "a"}, {text: "b"}])).toEqual({type: "free-text", respondents: 2}); // nunca textos
expect(Object.keys(toPublicActivity(mc)).sort()).toEqual(
  ["allowUpdate", "config", "id", "prompt", "resultMode", "revealPolicy", "timeLimitSeconds", "type"]);
```

- [ ] **Step 2: Ejecutar** `npx vitest run tests/unit/shared/interactions.test.ts` → FAIL.
- [ ] **Step 3: Implementar** un módulo por tipo con la forma `InteractionModule {type; validateResponse(config, value); aggregate(config, values)}` y `registry.ts` como mapa `Record<Interaction["type"], InteractionModule>`; tipo no registrado → `{ok: false, issues: ["tipo de actividad desconocido"]}`. Esquemas de valor `.strict()`. La media de escala se redondea a 2 decimales.
- [ ] **Step 4: Ejecutar** → PASS.
- [ ] **Step 5: Commit** `feat(shared): registro de interacciones, validación y agregación`.

---

### Task 4: Máquina de estados de sesión y estado público (shared)

**Files:**
- Create: `shared/src/session/{types,slides,commands,public-state}.ts`
- Modify: `shared/src/index.ts`
- Test: `tests/unit/shared/session.test.ts`

**Interfaces:**
- Consumes: `Slide`, `Interaction`, `ActivityResults`, `toPublicActivity`, `ErrorCode`.
- Produces:
  - `type SessionStatus = "lobby" | "live" | "ended"`; `type ActivityPhase = "none" | "open" | "closed"`.
  - `interface SessionState {status; currentSlideId: string | null; h: number; v: number; fragmentIndex: -1; activityId: string | null; phase: ActivityPhase; openedAtMs: number | null; revision: number; resultsVisible: boolean; liveResults: boolean}`.
  - `initialSessionState(liveResults: boolean): SessionState` (lobby, `currentSlideId: null`, `h: 0, v: 0`, fase `none`, revisión 0).
  - `type Command = {command: "start"} | {command: "navigate"; targetSlideId: string} | {command: "openActivity"} | {command: "closeActivity"} | {command: "publishResults"} | {command: "hideResults"} | {command: "refreshResults"} | {command: "setLiveResults"; enabled: boolean} | {command: "end"}` y `commandSchema` (Zod).
  - `orderSlides(slides: Slide[]): Slide[]` (por `h`, luego `v`); `neighborSlideId(slides, currentId, dir: "prev" | "next"): string | null`.
  - `applyCommand(state: SessionState, slides: Slide[], cmd: Command, nowMs: number): {ok: true; state: SessionState; recomputeResults: boolean} | {ok: false; code: ErrorCode; message: string}`.
  - `isActivityOpen(state: SessionState, interaction: Interaction, nowMs: number): boolean`.
  - `interface PublicState` con la forma de `ejemplos/estado-publico.json` más `liveResults: boolean`: `{sessionId, status, currentSlideId, horizontalIndex, verticalIndex, fragmentIndex, activityId, activityPhase, revision, resultsVisible, liveResults, activity: PublicActivity | null, results: ActivityResults | null, updatedAt: string}`.
  - `buildPublicState(sessionId: string, state: SessionState, slides: Slide[], results: ActivityResults | null, updatedAtIso: string): PublicState` (`results` solo si `resultsVisible`, si no `null`).

- [ ] **Step 1: Escribir las pruebas que fallan** (slides del ejemplo; `t = 1_000`):

```ts
const s0 = initialSessionState(false);
const start = applyCommand(s0, slides, {command: "start"}, t);
expect(start).toMatchObject({ok: true, state: {status: "live", currentSlideId: "slide-01", phase: "none", activityId: null, revision: 1}});
const s2 = ok(applyCommand(ok(start), slides, {command: "navigate", targetSlideId: "slide-02"}, t));
expect(s2).toMatchObject({h: 1, v: 0, activityId: "activity-02", phase: "open", openedAtMs: t, revision: 2, resultsVisible: false});
const pub = applyCommand(s2, slides, {command: "publishResults"}, t);
expect(pub).toMatchObject({ok: true, recomputeResults: true, state: {resultsVisible: true}});
const s3 = ok(applyCommand(ok(pub), slides, {command: "navigate", targetSlideId: "slide-03"}, t));
expect(s3).toMatchObject({activityId: "activity-03", phase: "open", resultsVisible: false});   // cambia actividad → oculta
const back = ok(applyCommand(s3, slides, {command: "navigate", targetSlideId: "slide-02"}, t + 5));
expect(back).toMatchObject({activityId: "activity-02", phase: "open", openedAtMs: t + 5}); // reabre la misma actividad
const closed = applyCommand(back, slides, {command: "closeActivity"}, t);
expect(closed).toMatchObject({ok: true, recomputeResults: false, state: {phase: "closed", currentSlideId: "slide-02"}});
expect(applyCommand(s0, slides, {command: "navigate", targetSlideId: "slide-02"}, t)).toMatchObject({ok: false, code: "INVALID_ARGUMENT"});
expect(applyCommand(ok(start), slides, {command: "openActivity"}, t)).toMatchObject({ok: false, code: "INVALID_ARGUMENT"}); // slide sin actividad
expect(applyCommand(ok(start), slides, {command: "navigate", targetSlideId: "nope"}, t)).toMatchObject({ok: false, code: "INVALID_ARGUMENT"});
expect(applyCommand(ok(start), slides, {command: "navigate", targetSlideId: "slide-01"}, t)).toMatchObject({ok: false, code: "INVALID_ARGUMENT"});
const ended = ok(applyCommand(s2, slides, {command: "end"}, t));
expect(ended).toMatchObject({status: "ended", phase: "closed"});
expect(applyCommand(ended, slides, {command: "start"}, t)).toMatchObject({ok: false, code: "SESSION_ENDED"});
expect(ok(applyCommand(s0, slides, {command: "setLiveResults", enabled: true}, t)).liveResults).toBe(true);
expect(applyCommand(s2, slides, {command: "hideResults"}, t)).toMatchObject({ok: false, code: "INVALID_ARGUMENT"});
expect(neighborSlideId(slides, "slide-02", "next")).toBe("slide-03");
expect(neighborSlideId(slides, "slide-01", "prev")).toBeNull();
const mcTimed = {...mc, timeLimitSeconds: 10};
expect(isActivityOpen({...s2, openedAtMs: 0}, mcTimed, 9_999)).toBe(true);
expect(isActivityOpen({...s2, openedAtMs: 0}, mcTimed, 10_000)).toBe(false);
const ps = buildPublicState("s1", s2, slides, {type: "multiple-choice", respondents: 1, counts: {a: 1, b: 0, c: 0}}, "2026-11-30T18:00:00Z");
expect(ps.results).toBeNull();                       // no publicados
expect(JSON.stringify(ps)).not.toContain("notes");
expect(JSON.stringify(ps)).not.toContain("Comparte una idea"); // ni contenido de otros slides
```

  (`ok(r)` es un helper de la prueba que falla si `r.ok` es false y devuelve `r.state`.)

- [ ] **Step 2: Ejecutar** `npx vitest run tests/unit/shared/session.test.ts` → FAIL.
- [ ] **Step 3: Implementar** según §8 del diseño. Reglas que la prueba no fija del todo: `start` solo desde `lobby` y abre la actividad del primer slide si la tiene; en `lobby` solo se aceptan `start`, `setLiveResults` y `end`; `openActivity` solo si la fase es `closed`; `closeActivity` solo si es `open` y devuelve `recomputeResults = resultsVisible`; `publishResults` requiere `activityId` y `resultsVisible === false`; `refreshResults` requiere `resultsVisible`; `end` deja la fase en `closed` si hay actividad (si no, `none`) y `recomputeResults = resultsVisible`; cada comando válido hace `revision + 1`.
- [ ] **Step 4: Ejecutar** → PASS.
- [ ] **Step 5: Commit** `feat(shared): máquina de estados de sesión y estado público`.

---

### Task 5: Infraestructura de Functions: callable, recibos y códigos

**Files:**
- Create: `functions/src/lib/{admin,callable,receipts,codes}.ts`
- Test: `tests/unit/functions/codes.test.ts`, `tests/unit/functions/callable.test.ts`

**Interfaces:**
- Consumes: `ErrorCode`, `requestIdSchema`.
- Produces:
  - `admin.ts`: `db: Firestore`, `rtdb: Database`, `Timestamp`, `FieldValue`. Inicializa con `projectId` de `GCLOUD_PROJECT` o `demo-geek-slides` y `databaseURL` = `http://127.0.0.1:9000?ns=demo-geek-slides-default-rtdb` cuando `FIREBASE_DATABASE_EMULATOR_HOST` está definido.
  - `callable.ts`: `interface CallContext {uid: string; isAnonymous: boolean}`; `class AppFailure extends Error {code: ErrorCode; details?: Record<string, unknown>}`; `fail(code: ErrorCode, message: string, details?): never`; `toHttpsError(e: unknown): HttpsError` (mapa: `UNAUTHENTICATED→unauthenticated`, `FORBIDDEN→permission-denied`, `INVALID_ARGUMENT|INVALID_CODE→invalid-argument`, `SESSION_FULL|RATE_LIMITED→resource-exhausted`, `SESSION_ENDED|REVISION_CONFLICT|STALE_ACTIVITY|ACTIVITY_CLOSED|ALREADY_SUBMITTED→failed-precondition`, `UNAVAILABLE→unavailable`, cualquier otro error → `internal` con `details.code = "UNAVAILABLE"`; siempre `details.code`); `makeCallable<S extends ZodType, R>(schema: S, handler: (ctx: CallContext, data: z.infer<S>) => Promise<R>, opts?: {maxBytes?: number})` que devuelve `onCall(...)`: sin `request.auth` → `UNAUTHENTICATED`; tamaño > `maxBytes` (por defecto 16 384) → `INVALID_ARGUMENT`; esquema inválido → `INVALID_ARGUMENT`; `isAnonymous = request.auth.token.firebase.sign_in_provider === "anonymous"`.
  - `receipts.ts`: `receiptId(uid: string, requestId: string): string` → `` `${uid}__${requestId}` ``; `globalReceiptRef(uid, requestId)` → `receipts/{id}`; `sessionReceiptRef(sessionId, uid, requestId)` → `sessions/{sid}/receipts/{id}`. Documento: `{op: string, result: object, createdAt}`.
  - `codes.ts`: `JOIN_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"`; `generateJoinCode(): string` (6 caracteres con `crypto.randomInt`); `normalizeJoinCode(input: string): string` (mayúsculas, quita espacios y guiones); `hashJoinCode(code: string): string` (SHA-256 hex del código normalizado); `isWellFormedJoinCode(code: string): boolean`.

- [ ] **Step 1: Escribir las pruebas que fallan**:

```ts
const c = generateJoinCode();
expect(c).toMatch(/^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/);
expect(new Set(Array.from({length: 200}, generateJoinCode)).size).toBeGreaterThan(195);
expect(normalizeJoinCode(" abc-12 3 ")).toBe("ABC123");
expect(hashJoinCode("abc 123")).toBe(hashJoinCode("ABC123"));
expect(hashJoinCode("ABC123")).toMatch(/^[0-9a-f]{64}$/);
expect(isWellFormedJoinCode("ABC1O0")).toBe(false); // 1, O y 0 no están en el alfabeto
// callable.test.ts
expect(toHttpsError(new AppFailure("REVISION_CONFLICT", "x", {currentRevision: 4})))
  .toMatchObject({code: "failed-precondition", details: {code: "REVISION_CONFLICT", currentRevision: 4}});
expect(toHttpsError(new Error("boom"))).toMatchObject({code: "internal", details: {code: "UNAVAILABLE"}});
```

- [ ] **Step 2: Ejecutar** `npx vitest run tests/unit/functions` → FAIL.
- [ ] **Step 3: Implementar** los cuatro módulos. `makeCallable` registra errores inesperados con `logger.error` incluyendo solo el nombre de la operación y el código, nunca `data`.
- [ ] **Step 4: Ejecutar** → PASS.
- [ ] **Step 5: Commit** `feat(functions): infraestructura callable, recibos y códigos de ingreso`.

---

### Task 6: Reglas de seguridad de Firestore, RTDB y Storage

**Files:**
- Modify: `firestore.rules`, `database.rules.json`, `storage.rules`
- Test: `tests/rules/firestore.rules.test.ts`, `tests/rules/database.rules.test.ts`, `tests/rules/storage.rules.test.ts` (eliminar `tests/rules/smoke.test.ts`)

**Interfaces:**
- Produces: permisos de lectura que usan las Tasks 12–15: el dueño lee `presentations/{pid}`, `versions`, `sessions/{sid}`, `public/state`, `members`, `responses` (incluidas consultas `where("activityId", "==", x)`); un miembro lee `public/state`, `members/{suUid}` y `responses/{activityId}__{suUid}` (aunque no exista). RTDB: el dueño (`liveSessions/{sid}/hostId === uid`) lee `presence`; un miembro (`members/{uid} === true`) escribe `presence/{uid}/{connId}` con `{connectedAt: number}`.

- [ ] **Step 1: Escribir las pruebas que fallan.** Sembrar con `withSecurityRulesDisabled`: presentación `p1` de `host`, versión `v1` con `notes`, sesión `s1` (`hostId: "host"`), `public/state`, miembro `alice`, respuestas `activity-02__alice` y `activity-02__bob`; en RTDB `liveSessions/s1/hostId = "host"`, `members/alice = true`. Casos (`assertSucceeds` / `assertFails`):

```text
host:  get presentations/p1 ✓, get versions/v1 ✓, get sessions/s1 ✓, get public/state ✓,
       query responses where activityId == "activity-02" ✓, get members/alice ✓
other-host (autenticado, no dueño): get presentations/p1 ✗, get sessions/s1 ✗, get versions/v1 ✗
alice: get public/state ✓, get members/alice ✓, get responses/activity-02__alice ✓,
       get responses/activity-04__alice (no existe) ✓,
       get sessions/s1 ✗ (privado), get versions/v1 ✗ (notas), get members/bob ✗,
       get responses/activity-02__bob ✗, list responses ✗, list members ✗
eve (autenticada, no miembro): get public/state ✗
sin auth: get public/state ✗
escrituras cliente (host y alice): set sessions/s1 ✗, set public/state ✗, set responses/activity-02__alice ✗,
       set members/alice ✗, set presentations/p2 ✗, set joinCodes/x ✗, set receipts/x ✗
RTDB: host lee liveSessions/s1/presence ✓; alice lee presence ✗;
      alice escribe presence/alice/c1 {connectedAt: ServerValue.TIMESTAMP} ✓;
      alice escribe presence/bob/c1 ✗; eve escribe presence/eve/c1 ✗;
      alice escribe presence/alice/c1 {connectedAt: "x"} ✗; alice escribe presence/alice/c1 {connectedAt: 1, extra: 1} ✗;
      alice escribe members/alice ✗; alice escribe hostId ✗; nadie lee liveSessions/s1/members ✗ salvo su propio nodo
Storage: lectura y escritura en cualquier ruta ✗
```

- [ ] **Step 2: Ejecutar** `npm run test:emu` → FAIL (las reglas niegan todo).
- [ ] **Step 3: Escribir las reglas.** Firestore: helpers `isSignedIn()`, `isHost(sid)` (`get(/databases/$(database)/documents/sessions/$(sid)).data.hostId == request.auth.uid`), `isMember(sid)` (`exists(.../sessions/$(sid)/members/$(request.auth.uid))`); respuesta propia por ID del documento (funciona aunque no exista): `rid.matches('^[A-Za-z0-9_-]+__' + request.auth.uid + '$')`; `allow write: if false` en todo; versiones leídas vía `get` de la presentación padre. RTDB: según Interfaces, con `"$other": {".validate": false}` bajo cada conexión. Storage: `allow read, write: if false`.
- [ ] **Step 4: Ejecutar** `npm run test:emu` → PASS.
- [ ] **Step 5: Commit** `feat: reglas de seguridad cerradas con pruebas en emuladores`.

---

### Task 7: `importPresentation`

**Files:**
- Create: `functions/src/presentations/importPresentation.ts`, `tests/integration/helpers.ts`
- Modify: `functions/src/index.ts`
- Test: `tests/integration/importPresentation.test.ts`

**Interfaces:**
- Consumes: `parsePresentation`, `MAX_PRESENTATION_BYTES`, `CallContext`, `fail`, `globalReceiptRef`, `db`.
- Produces:
  - `importPresentationSchema` = `{requestId, presentation: unknown}`.
  - `handleImportPresentation(ctx: CallContext, data): Promise<{presentationId: string; versionId: string}>`.
  - `presentationDocId(ownerUid: string, slug: string): string` → `"p_" + sha256(ownerUid + "\n" + slug).slice(0, 24)`.
  - Documentos: `presentations/{id} {ownerId, slug, title, createdAt, latestVersionId}`, `versions/{autoId} {schemaVersion, label, title, settings, slides, publishedAt}`.
  - `tests/integration/helpers.ts`: `clearEmulators(): Promise<void>` (DELETE `http://127.0.0.1:8080/emulator/v1/projects/demo-geek-slides/databases/(default)/documents` y `rtdb.ref("/").remove()`), `loadDemo(): PresentationFile`, `rid(): string` (requestId aleatorio), `host = {uid: "host", isAnonymous: false}`, `anon(uid)`.

- [ ] **Step 1: Escribir las pruebas que fallan** (`beforeEach(clearEmulators)`):

```ts
const r = await handleImportPresentation(host, {requestId: rid(), presentation: loadDemo()});
const p = (await db.doc(`presentations/${r.presentationId}`).get()).data();
expect(p).toMatchObject({ownerId: "host", slug: "demo-ia", title: "IA en la educación", latestVersionId: r.versionId});
const v = (await db.doc(`presentations/${r.presentationId}/versions/${r.versionId}`).get()).data();
expect(v).toMatchObject({schemaVersion: 1, label: "v1"}); expect(v.slides).toHaveLength(4);
// reimportar el mismo archivo crea versión nueva en la misma presentación
const r2 = await handleImportPresentation(host, {requestId: rid(), presentation: loadDemo()});
expect(r2.presentationId).toBe(r.presentationId); expect(r2.versionId).not.toBe(r.versionId);
// otro dueño con el mismo slug no choca
const r3 = await handleImportPresentation({uid: "host2", isAnonymous: false}, {requestId: rid(), presentation: loadDemo()});
expect(r3.presentationId).not.toBe(r.presentationId);
// mismo requestId → mismo resultado, sin versión extra
const req = rid();
const a = await handleImportPresentation(host, {requestId: req, presentation: loadDemo()});
const b = await handleImportPresentation(host, {requestId: req, presentation: loadDemo()});
expect(b).toEqual(a);
// anónimo → FORBIDDEN; inválida → INVALID_ARGUMENT con issues
await expect(handleImportPresentation(anon("u1"), {requestId: rid(), presentation: loadDemo()})).rejects.toMatchObject({code: "FORBIDDEN"});
await expect(handleImportPresentation(host, {requestId: rid(), presentation: {schemaVersion: 2}}))
  .rejects.toMatchObject({code: "INVALID_ARGUMENT", details: {issues: expect.any(Array)}});
```

- [ ] **Step 2: Ejecutar** `npm run test:emu` → FAIL.
- [ ] **Step 3: Implementar** en una transacción: leer recibo global (si existe, devolver `result`); comprobar tamaño (`Buffer.byteLength(JSON.stringify(presentation))`); validar; leer presentación por `presentationDocId`; si existe con otro `ownerId` → `FORBIDDEN` (defensa; no debería ocurrir por el hash); crear/actualizar presentación y crear versión; escribir recibo `{op: "importPresentation", result}`. Exportar en `index.ts` como `importPresentation = makeCallable(schema, handler, {maxBytes: 1_100_000})`.
- [ ] **Step 4: Ejecutar** → PASS.
- [ ] **Step 5: Commit** `feat(functions): importPresentation con versiones inmutables`.

---

### Task 8: `createSession` y `joinSession`

**Files:**
- Create: `functions/src/sessions/{createSession,joinSession}.ts`
- Modify: `functions/src/index.ts`
- Test: `tests/integration/sessions.test.ts`

**Interfaces:**
- Consumes: Task 4 (`initialSessionState`, `buildPublicState`), Task 5, Task 7 (`handleImportPresentation`, helpers).
- Produces:
  - `handleCreateSession(ctx, {requestId, presentationId, versionId}): Promise<{sessionId: string; joinCode: string; expiresAt: string}>`.
  - `handleJoinSession(ctx, {requestId, code, alias?}): Promise<{sessionId: string; role: "participant"}>`.
  - Documento de sesión: campos de `SessionState` (con `openedAt: Timestamp | null` en vez de `openedAtMs`) + `hostId, presentationId, versionId, joinCode, joinCodeHash, createdAt, updatedAt`.
  - Constantes exportadas `SESSION_CAPACITY = 300`, `JOIN_CODE_TTL_MS = 12 * 3600_000`, `JOIN_FAILURE_LIMIT = 10`, `JOIN_FAILURE_WINDOW_MS = 10 * 60_000`.
  - `readSession(tx, sessionId)` y `loadVersionSlides(presentationId, versionId): Promise<Slide[]>` (caché en memoria por `versionId`; las versiones son inmutables), exportadas para Tasks 9–10.

- [ ] **Step 1: Escribir las pruebas que fallan**:

```ts
const {presentationId, versionId} = await importDemo(host);
const s = await handleCreateSession(host, {requestId: rid(), presentationId, versionId});
expect(s.joinCode).toMatch(/^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/);
expect((await db.doc(`sessions/${s.sessionId}`).get()).data()).toMatchObject({hostId: "host", status: "lobby", revision: 0, liveResults: true});
expect((await db.doc(`sessions/${s.sessionId}/public/state`).get()).data()).toMatchObject({status: "lobby", revision: 0, results: null});
expect((await rtdb.ref(`liveSessions/${s.sessionId}/hostId`).get()).val()).toBe("host");
await expect(handleCreateSession({uid: "intruso", isAnonymous: false}, {requestId: rid(), presentationId, versionId}))
  .rejects.toMatchObject({code: "FORBIDDEN"});
// unirse: minúsculas y espacios aceptados; alias recortado; idempotente
const j = await handleJoinSession(anon("alice"), {requestId: rid(), code: s.joinCode.toLowerCase().replace(/(...)/, "$1 "), alias: "  Alice  "});
expect(j).toEqual({sessionId: s.sessionId, role: "participant"});
expect((await db.doc(`sessions/${s.sessionId}/members/alice`).get()).data()).toMatchObject({alias: "Alice", role: "participant"});
expect((await rtdb.ref(`liveSessions/${s.sessionId}/members/alice`).get()).val()).toBe(true);
expect(await handleJoinSession(anon("alice"), {requestId: rid(), code: s.joinCode})).toEqual(j);
await expect(handleJoinSession(anon("bob"), {requestId: rid(), code: s.joinCode, alias: "x".repeat(41)})).rejects.toMatchObject({code: "INVALID_ARGUMENT"});
// código inválido y límite de intentos
await expect(handleJoinSession(anon("eve"), {requestId: rid(), code: "ZZZZZZ"})).rejects.toMatchObject({code: "INVALID_CODE"});
for (let i = 1; i < 10; i++) await handleJoinSession(anon("eve"), {requestId: rid(), code: "ZZZZZZ"}).catch(() => {});
await expect(handleJoinSession(anon("eve"), {requestId: rid(), code: s.joinCode})).rejects.toMatchObject({code: "RATE_LIMITED"});
// código caducado → INVALID_CODE
await db.doc(`joinCodes/${hashJoinCode(s.joinCode)}`).update({expiresAt: Timestamp.fromMillis(Date.now() - 1)});
await expect(handleJoinSession(anon("carol"), {requestId: rid(), code: s.joinCode})).rejects.toMatchObject({code: "INVALID_CODE"});
```

  Prueba aparte: con `SESSION_CAPACITY` sustituido por 2 mediante `vi.mock` o parámetro de prueba, el tercer miembro recibe `SESSION_FULL`. Prueba aparte: una sesión con `status: "ended"` y el código todavía presente → `SESSION_ENDED`.
- [ ] **Step 2: Ejecutar** `npm run test:emu` → FAIL.
- [ ] **Step 3: Implementar `handleCreateSession`**: transacción con recibo global; verificar que la presentación existe y `ownerId === ctx.uid` (si no, `FORBIDDEN` en ambos casos) y que la versión existe (si no, `INVALID_ARGUMENT`); hasta 5 intentos de código cuyo `joinCodes/{hash}` no exista o haya caducado (si no, `UNAVAILABLE`); escribir sesión, `public/state` (vía `buildPublicState`), `joinCodes/{hash} {sessionId, expiresAt}` y recibo. Después de confirmar, `rtdb.ref("liveSessions/{sid}/hostId").set(uid)`; también al responder desde recibo (idempotente). Si RTDB falla → `UNAVAILABLE`.
- [ ] **Step 4: Implementar `handleJoinSession`**: leer `rateLimits/{uid}` (si `failures ≥ 10` dentro de la ventana → `RATE_LIMITED`); transacción: `joinCodes/{hash}` inexistente o caducado → registrar fallo y lanzar `INVALID_CODE` (el registro del fallo se escribe en una transacción separada que se confirma antes de lanzar); sesión `ended` → `SESSION_ENDED`; miembro existente → éxito sin cambios; si no, `tx.get(members.count())` ≥ capacidad → `SESSION_FULL` (cupo aproximado bajo concurrencia; anotar en el README); crear miembro `{alias: string | null, admittedAt, role: "participant"}`. Tras confirmar: `rtdb.ref("liveSessions/{sid}/members/{uid}").set(true)`, verificar leyendo y devolver. El alias vacío tras recortar es `null`.
- [ ] **Step 5: Ejecutar** → PASS.
- [ ] **Step 6: Commit** `feat(functions): createSession y joinSession con códigos, cupo y límite de intentos`.

---

### Task 9: `controlSession` y recálculo de resultados

**Files:**
- Create: `functions/src/sessions/{controlSession,results}.ts`
- Modify: `functions/src/index.ts`
- Test: `tests/integration/controlSession.test.ts`

**Interfaces:**
- Consumes: `applyCommand`, `commandSchema`, `buildPublicState`, `aggregate`, `readSession`, `loadVersionSlides`, `sessionReceiptRef`.
- Produces:
  - `handleControlSession(ctx, {requestId, sessionId, expectedRevision: number} & Command): Promise<{revision: number; publicState: PublicState}>`.
  - `computeResults(tx: Transaction, sessionId: string, interaction: Interaction): Promise<ActivityResults>` (consulta `responses where activityId == interaction.id` dentro de la transacción).
  - Helper de prueba `startedSession()` en `helpers.ts`: importa, crea sesión, une a `alice` y `bob` y devuelve `{sessionId, joinCode}`.

- [ ] **Step 1: Escribir las pruebas que fallan**:

```ts
const {sessionId} = await startedSession();
const ctl = (cmd, rev) => handleControlSession(host, {requestId: rid(), sessionId, expectedRevision: rev, ...cmd});
expect((await ctl({command: "start"}, 0)).revision).toBe(1);
const nav = await ctl({command: "navigate", targetSlideId: "slide-02"}, 1);
expect(nav.publicState).toMatchObject({revision: 2, activityId: "activity-02", activityPhase: "open", horizontalIndex: 1});
expect((await db.doc(`sessions/${sessionId}/public/state`).get()).data()).toEqual(nav.publicState);
// revisión obsoleta
await expect(ctl({command: "closeActivity"}, 1)).rejects.toMatchObject({code: "REVISION_CONFLICT", details: {currentRevision: 2}});
// dos comandos simultáneos con la misma revisión esperada: exactamente uno gana
const both = await Promise.allSettled([ctl({command: "navigate", targetSlideId: "slide-03"}, 2), ctl({command: "closeActivity"}, 2)]);
expect(both.filter((x) => x.status === "fulfilled")).toHaveLength(1);
// no propietario, miembro participante
await expect(handleControlSession(anon("alice"), {requestId: rid(), sessionId, expectedRevision: 3, command: "end"})).rejects.toMatchObject({code: "FORBIDDEN"});
// mismo requestId → mismo resultado sin incrementar revisión
// publicar resultados recalcula desde respuestas (sembrar 2 respuestas a activity-02 con Admin SDK)
// cerrar con resultados visibles recalcula; ocultar → results null; navegar → resultsVisible false
// end: status ended, fase closed, joinCodes/{hash} eliminado
```

  Escribir cada comentario como su propia prueba con aserciones explícitas: `results` igual a `{type: "multiple-choice", respondents: 2, counts: {a: 1, b: 1, c: 0}}` tras publicar; `null` tras ocultar; `exists === false` para el código tras `end`.
- [ ] **Step 2: Ejecutar** `npm run test:emu` → FAIL.
- [ ] **Step 3: Implementar**: cargar slides (fuera de la transacción); transacción: recibo de sesión → devolver; sesión inexistente o `hostId !== uid` → `FORBIDDEN`; `revision !== expectedRevision` → `REVISION_CONFLICT` con `currentRevision`; `applyCommand` (error → `fail(code)`); resultados: si `recomputeResults`, `computeResults`; si `resultsVisible` sigue verdadero y la actividad no cambió, conservar `results` previos de `public/state`; si no, `null`. Escribir sesión (`openedAt` como `Timestamp`), `public/state` y recibo; en `end` borrar `joinCodes/{joinCodeHash}`. Hacer todas las lecturas de la transacción antes de las escrituras.
- [ ] **Step 4: Ejecutar** → PASS.
- [ ] **Step 5: Commit** `feat(functions): controlSession con revisión esperada y resultados recalculados`.

---

### Task 10: `submitResponse` con serialización frente al cierre

**Files:**
- Create: `functions/src/responses/submitResponse.ts`
- Modify: `functions/src/index.ts`
- Test: `tests/integration/submitResponse.test.ts`

**Interfaces:**
- Consumes: `validateResponse`, `sameResponse`, `isActivityOpen`, `SUPPORTED_RESPONSE_TYPES`, `readSession`, `loadVersionSlides`, `sessionReceiptRef`, `startedSession`, `handleControlSession`.
- Produces: `handleSubmitResponse(ctx, {requestId, sessionId, expectedActivityId, value}): Promise<{activityId: string; value: ResponseValue; createdAt: string; updatedAt: string}>`. Documento `responses/{activityId}__{uid} {activityId, uid, value, requestId, createdAt, updatedAt}`.

- [ ] **Step 1: Escribir las pruebas que fallan** (sesión iniciada y en `slide-02`; `send(uid, value, extra?)` es un helper):

```ts
const r = await send("alice", {optionIds: ["a"]});
expect(r).toMatchObject({activityId: "activity-02", value: {optionIds: ["a"]}});
expect(await send("alice", {optionIds: ["a"]})).toMatchObject({value: {optionIds: ["a"]}});        // idéntico → éxito previo
await expect(send("alice", {optionIds: ["b"]})).rejects.toMatchObject({code: "ALREADY_SUBMITTED"}); // allowUpdate=false
const req = rid();
const [x, y] = await Promise.all([send("bob", {optionIds: ["c"]}, {requestId: req}), send("bob", {optionIds: ["c"]}, {requestId: req})]);
expect(x).toEqual(y);
await expect(send("alice", {optionIds: ["a"]}, {expectedActivityId: "activity-04"})).rejects.toMatchObject({code: "STALE_ACTIVITY"});
await expect(send("eve", {optionIds: ["a"]})).rejects.toMatchObject({code: "FORBIDDEN"});          // no miembro
await expect(send("alice", {optionIds: ["zz"]})).rejects.toMatchObject({code: "INVALID_ARGUMENT"});
// cerrada → ACTIVITY_CLOSED; finalizada → SESSION_ENDED; lobby → ACTIVITY_CLOSED
// free-text en slide-03 → INVALID_ARGUMENT (tipo aún no soportado en esta entrega)
// allowUpdate=true (activity-02 con allowUpdate parcheado en la versión de prueba) → reemplaza y updatedAt > createdAt
```

  Prueba de concurrencia: unir 20 miembros; lanzar sus 20 envíos y un `closeActivity` con `Promise.allSettled` a la vez. Afirmar: el cierre se confirma; cada envío rechazado tiene código `ACTIVITY_CLOSED` y no tiene documento en `responses`; cada envío aceptado tiene su documento; el número de documentos en `responses` es igual al número de envíos aceptados; un envío posterior al cierre siempre da `ACTIVITY_CLOSED`.
- [ ] **Step 2: Ejecutar** `npm run test:emu` → FAIL.
- [ ] **Step 3: Implementar** en una transacción que lea, en este orden, recibo, sesión, miembro y respuesta previa: recibo → leer la respuesta y devolverla; sesión inexistente o miembro inexistente → `FORBIDDEN`; `ended` → `SESSION_ENDED`; `activityId !== expectedActivityId` → `STALE_ACTIVITY`; actividad no abierta según `isActivityOpen(state, interaction, Date.now())` → `ACTIVITY_CLOSED`; tipo fuera de `SUPPORTED_RESPONSE_TYPES` → `INVALID_ARGUMENT`; `validateResponse` → `INVALID_ARGUMENT`; reglas de `allowUpdate` del diseño §8; escribir respuesta (`Timestamp.now()`) y recibo `{op: "submitResponse", result: {activityId}}`.
- [ ] **Step 4: Ejecutar** → PASS.
- [ ] **Step 5: Commit** `feat(functions): submitResponse idempotente y serializado con el cierre`.

---

### Task 11: Cliente web base: Firebase, autenticación, llamadas y rutas

**Files:**
- Create: `src/lib/{firebase,callFunction,errors,publicUrl}.ts`, `src/features/auth/{useAuthUser,signIn}.ts`, `src/app/routes.tsx`, `src/components/{Button,ErrorBanner,Layout}.tsx`
- Modify: `src/app/App.tsx`, `src/main.tsx`
- Test: `tests/unit/web/callFunction.test.ts`, `tests/unit/web/publicUrl.test.ts`

**Interfaces:**
- Consumes: `ErrorCode`, `ERROR_CODES`.
- Produces:
  - `firebase.ts`: `app`, `auth`, `db`, `rtdb`, `functions`; conecta emuladores si `VITE_USE_EMULATORS !== "false"` con host `VITE_EMULATOR_HOST ?? "localhost"`.
  - `class AppError extends Error {code: ErrorCode; details?: Record<string, unknown>}`; `messageFor(code: ErrorCode): string` (mensajes en español para los 12 códigos, p. ej. `INVALID_CODE` → «Ese código no es válido o ya caducó.», `ACTIVITY_CLOSED` → «La actividad ya se cerró.», `STALE_ACTIVITY` → «El presentador cambió de actividad. Te mostramos la nueva.», `REVISION_CONFLICT` → «La sesión cambió en otra pestaña. Actualizamos el panel.»).
  - `callFunction<TIn extends object, TOut>(name: string, data: TIn, opts?: {requestId?: string; retries?: number; call?: (name: string, payload: unknown) => Promise<{data: unknown}>}): Promise<TOut>` — añade `requestId` (`crypto.randomUUID()` sin guiones si no se da), reintenta hasta `retries` (por defecto 2) **con el mismo `requestId`** ante `unavailable`, `deadline-exceeded` o error de red, y convierte errores en `AppError` leyendo `details.code`.
  - `joinUrl(code: string, base?: string): string` → `` `${base ?? import.meta.env.VITE_PUBLIC_BASE_URL || location.origin}/join?code=${code}` `` sin doble barra.
  - `useAuthUser(): {user: User | null; loading: boolean}`; `signInPresenter(): Promise<User>` (Google, popup); `ensureAnonymous(): Promise<User>` (reutiliza el usuario actual si existe).
  - Rutas: `/`, `/join`, `/s/:sessionId`, `/presentations`, `/present/:sessionId`, `/control/:sessionId`, `/editor/:presentationId` (página «Próximamente»), `*` (404). Las rutas de presentador piden iniciar sesión con Google si el usuario es anónimo o no hay usuario.

- [ ] **Step 1: Escribir las pruebas que fallan**:

```ts
const calls: unknown[] = [];
const flaky = async (_n: string, p: unknown) => {
  calls.push(p);
  if (calls.length < 3) throw Object.assign(new Error("x"), {code: "functions/unavailable"});
  return {data: {ok: 1}};
};
await expect(callFunction("submitResponse", {a: 1}, {call: flaky})).resolves.toEqual({ok: 1});
expect(new Set(calls.map((c: any) => c.requestId)).size).toBe(1);          // mismo requestId en los reintentos
const denied = async () => { throw Object.assign(new Error("x"), {code: "functions/failed-precondition", details: {code: "ACTIVITY_CLOSED"}}); };
await expect(callFunction("submitResponse", {}, {call: denied})).rejects.toMatchObject({code: "ACTIVITY_CLOSED", message: "La actividad ya se cerró."});
expect(joinUrl("ABC123", "http://192.168.1.20:5173/")).toBe("http://192.168.1.20:5173/join?code=ABC123");
```

- [ ] **Step 2: Ejecutar** `npm run test:unit` → FAIL.
- [ ] **Step 3: Implementar** los módulos y las rutas. La página de inicio tiene dos botones grandes: «Unirme a una sesión» (`/join`) y «Mis presentaciones» (`/presentations`). `Button` con `min-h-11` y anillo de foco visible.
- [ ] **Step 4: Ejecutar** `npm run test:unit` y `npm run build` → PASS / OK.
- [ ] **Step 5: Commit** `feat(web): cliente Firebase, autenticación, llamadas con reintento y rutas`.

---

### Task 12: Biblioteca `/presentations`: importar y crear sesión

**Files:**
- Create: `src/features/presentations/PresentationsPage.tsx`
- Test: `tests/unit/web/PresentationsPage.test.tsx`

**Interfaces:**
- Consumes: `callFunction`, `parsePresentation`, `MAX_PRESENTATION_BYTES`, `useAuthUser`, `db`.
- Produces: tras crear una sesión, navega a `/control/{sessionId}`.

- [ ] **Step 1: Escribir las pruebas que fallan** (jsdom; `callFunction` y la consulta de Firestore simulados): al elegir un archivo con JSON inválido se muestra «El archivo no es JSON válido» y no se llama a `importPresentation`; con `schemaVersion: 2` se listan los `issues` de `parsePresentation`; con el ejemplo se llama `importPresentation` con `{presentation}`; un archivo de más de 1 000 000 bytes muestra «El archivo supera 1 MB».
- [ ] **Step 2: Ejecutar** → FAIL.
- [ ] **Step 3: Implementar**: lista en vivo `presentations where ownerId == uid` (título, etiqueta de la última versión); input de archivo accesible con etiqueta; validación local previa con `parsePresentation` (el servidor revalida); errores del servidor (`details.issues`) en una lista; botón «Crear sesión» por presentación que llama `createSession` con `latestVersionId`.
- [ ] **Step 4: Ejecutar** → PASS.
- [ ] **Step 5: Commit** `feat(web): biblioteca de presentaciones con importación y creación de sesión`.

---

### Task 13: Participante: `/join`, `/s/:sessionId`, opción múltiple y presencia

**Files:**
- Create: `src/features/participant/{JoinPage,ParticipantPage}.tsx`, `src/features/participant/presence.ts`, `src/features/sessions/usePublicState.ts`, `src/interactions/registry.tsx`, `src/interactions/multiple-choice/{MobileInput,ResultsBars}.tsx`
- Test: `tests/unit/web/usePublicState.test.ts`, `tests/unit/web/ParticipantPage.test.tsx`, `tests/unit/web/JoinPage.test.tsx`

**Interfaces:**
- Consumes: `PublicState`, `ActivityResults`, `callFunction`, `ensureAnonymous`, `db`, `rtdb`.
- Produces:
  - `usePublicState(sessionId: string): {state: PublicState | null; connection: "connecting" | "live" | "offline"; error: AppError | null}` — `onSnapshot` con `includeMetadataChanges: true`; aplica un snapshot solo si `revision` > la última aplicada o es el primero; `connection = "offline"` si `metadata.fromCache`; `permission-denied` → `error.code = "FORBIDDEN"`; elimina el listener al desmontar. Exportar también la función pura `reducePublicState(prev: PublicState | null, next: PublicState): PublicState` para las pruebas.
  - `startPresence(sessionId: string, uid: string): () => void` (`.info/connected` → `push` en `presence/{uid}` con `{connectedAt: serverTimestamp()}` y `onDisconnect().remove()`; la función devuelta limpia).
  - `getInteractionUi(type: string): {MobileInput?: ComponentType<MobileInputProps>; Results?: ComponentType<{results: ActivityResults; activity: PublicActivity}>} | undefined`; `MobileInputProps = {activity: PublicActivity; disabled: boolean; onSubmit(value: ResponseValue): void}`.
  - `ResultsBars` (lo reutilizan panel y proyector): por opción, etiqueta, barra, número y porcentaje sobre `respondents` (sin 0/0: «Sin respuestas todavía»); se renderiza como lista con texto (etiqueta, número, porcentaje) y la barra es decorativa (`aria-hidden`); transición de ancho desactivada con `motion-reduce:transition-none`.

- [ ] **Step 1: Escribir las pruebas que fallan**:
  - `reducePublicState(s(5), s(4))` devuelve `s(5)` (revisión menor ignorada); `reducePublicState(s(5), s(9))` devuelve `s(9)` (salto resuelto desde el snapshot).
  - `ParticipantPage` con estado simulado: `status: "lobby"` → «Esperando a que empiece la presentación»; slide sin actividad → «Mira la pantalla principal»; actividad `open` → botones de opción y «Enviar» deshabilitado hasta elegir; tras enviar, el botón queda deshabilitado mientras la promesa está pendiente y luego aparece «Respuesta recibida» solo cuando `callFunction` resuelve; si rechaza con `ACTIVITY_CLOSED` se muestra el mensaje de `messageFor` y no aparece «Respuesta recibida»; con `connection: "offline"` aparece «Reconectando…» y «Enviar» está deshabilitado; `phase: "closed"` → «La actividad se cerró»; `results` presentes → `ResultsBars`; `status: "ended"` → «La sesión terminó. ¡Gracias por participar!»; tipo `free-text` → «Este tipo de actividad estará disponible pronto».
  - Al cambiar `activityId` en el estado simulado, la selección local se borra.
  - `JoinPage`: `?code=abc123` prellena `ABC123`; muestra el aviso «Solo guardamos tu alias opcional y tus respuestas»; con éxito navega a `/s/{sessionId}`; `INVALID_CODE` muestra su mensaje y conserva lo escrito.
- [ ] **Step 2: Ejecutar** `npm run test:unit` → FAIL.
- [ ] **Step 3: Implementar.** `JoinPage`: `ensureAnonymous()` y luego `joinSession`. `ParticipantPage`: lee su respuesta previa (`responses/{activityId}__{uid}`) para mostrar «Ya respondiste» al volver; lanza `startPresence` al montar; ante `FORBIDDEN` (no admitido) redirige a `/join`. Opción múltiple: radio buttons si `multiple === false`, casillas si no, con `fieldset`/`legend` = `prompt`.
- [ ] **Step 4: Ejecutar** → PASS.
- [ ] **Step 5: Commit** `feat(web): flujo móvil del participante con opción múltiple y presencia`.

---

### Task 14: Panel del presentador `/control/:sessionId`

**Files:**
- Create: `src/features/presenter/ControlPage.tsx`, `src/features/presenter/{usePresenceCount,useResponses}.ts`, `src/features/sessions/{useSessionDoc,useVersion}.ts`, `src/components/QrCode.tsx`
- Test: `tests/unit/web/ControlPage.test.tsx`

**Interfaces:**
- Consumes: `usePublicState`, `neighborSlideId`, `aggregate`, `ResultsBars`, `joinUrl`, `callFunction`, `messageFor`.
- Produces:
  - `useSessionDoc(sessionId)` → documento privado de la sesión (incluye `joinCode`, `presentationId`, `versionId`).
  - `useVersion(presentationId, versionId)` → `{slides: Slide[]; title: string} | null` (lectura única; es inmutable).
  - `useResponses(sessionId, activityId | null)` → `ResponseValue[]` en vivo (consulta `where activityId ==`).
  - `usePresenceCount(sessionId)` → número de UIDs con ≥ 1 conexión.
  - `QrCode({value, label})`: `<img>` con `alt` = `label`, generado con `qrcode.toDataURL`.

- [ ] **Step 1: Escribir las pruebas que fallan** (hooks simulados): muestra el código en grande y un QR cuyo `alt` contiene la URL de `joinUrl`; muestra el título del slide actual y del siguiente y las notas privadas del actual; «Siguiente» llama `controlSession` con `{command: "navigate", targetSlideId: <siguiente>, expectedRevision: <revisión actual>}`; mientras la llamada está pendiente todos los botones de comando están deshabilitados; si rechaza con `REVISION_CONFLICT` se muestra «La sesión cambió en otra pestaña. Actualizamos el panel.» y los botones se rehabilitan; «Finalizar» pide confirmación (`window.confirm`) antes de llamar `end`; muestra «Conectados (aprox.): 2» y «Respuestas: 3»; el interruptor «Resultados en vivo en el proyector» llama `setLiveResults` con el valor contrario; en `lobby` solo están habilitados «Iniciar» y «Finalizar».
- [ ] **Step 2: Ejecutar** → FAIL.
- [ ] **Step 3: Implementar.** Distribución: columna principal (actual + siguiente, notas, controles), lateral (código, QR, conectados, respuestas, resultados privados con `ResultsBars` y `aggregate` sobre `useResponses`). Botones: Iniciar, Anterior, Siguiente, Abrir/Cerrar actividad, Publicar/Ocultar resultados, Actualizar resultados (solo con resultados visibles), interruptor de resultados en vivo, Finalizar. Enlace «Abrir proyector» a `/present/{sessionId}` en pestaña nueva. Usar la revisión de `public/state` como `expectedRevision`.
- [ ] **Step 4: Ejecutar** → PASS.
- [ ] **Step 5: Commit** `feat(web): panel del presentador`.

---

### Task 15: Proyector `/present/:sessionId` con Reveal.js y resultados en vivo

**Files:**
- Create: `src/lib/markdown.ts`, `src/features/projector/{ProjectorPage,RevealDeck}.tsx`
- Test: `tests/unit/web/markdown.test.ts`, `tests/unit/web/ProjectorPage.test.tsx`

**Interfaces:**
- Consumes: `useVersion`, `useSessionDoc`, `usePublicState`, `useResponses`, `aggregate`, `ResultsBars`, `QrCode`, `joinUrl`.
- Produces:
  - `renderMarkdown(md: string): string` — `marked` + `DOMPurify` con lista permitida (`h1–h4, p, ul, ol, li, strong, em, code, pre, blockquote, a, img, br, hr`); `a[href]` solo `http:`, `https:`, `mailto:`; `img[src]` solo `https:`; enlaces con `rel="noopener noreferrer"`.
  - `RevealDeck({slides, h, v})`: renderiza `<section>` por slide (pilas verticales anidadas según `(h,v)`), inicializa Reveal con `{keyboard: false, controls: false, progress: false, touch: false, hash: false, history: false, embedded: false}` y llama `deck.slide(h, v)` cuando cambian; nunca escucha `slidechanged` para emitir comandos. Destruye la instancia al desmontar.

- [ ] **Step 1: Escribir las pruebas que fallan**:

```ts
const out = renderMarkdown('# Hola\n<script>alert(1)</script>\n<img src=x onerror="alert(1)">\n[a](javascript:alert(1)) [b](https://ok.test)');
expect(out).toContain("<h1");
expect(out).not.toMatch(/<script|onerror|javascript:/i);
expect(out).toContain('href="https://ok.test"');
```

  `ProjectorPage` con hooks simulados (y `RevealDeck` simulado para jsdom): con actividad abierta se ve «Entra en <joinUrl> con el código ABC123» y el QR; no aparece el texto de `notes`; con `resultsVisible: true, liveResults: false` usa `state.results`; con `resultsVisible: true, liveResults: true` usa `aggregate` sobre `useResponses` (con respuestas simuladas distintas de `state.results`, se muestran las de `useResponses`); con `resultsVisible: false` no se muestran barras; con `status: "ended"` muestra «Gracias».
- [ ] **Step 2: Ejecutar** → FAIL.
- [ ] **Step 3: Implementar.** El proyector requiere usuario dueño (la regla de Firestore lo exige; ante `FORBIDDEN` mostrar «Abre el proyector con la cuenta del presentador»). Superposición de instrucción/QR en una franja inferior con contraste AA. Resultados en un panel sobre el slide. Importar `reveal.js/reveal.css` y un tema.
- [ ] **Step 4: Ejecutar** `npm run test:unit` → PASS; `npm run build` → OK.
- [ ] **Step 5: Commit** `feat(web): proyector Reveal.js con resultados publicados y en vivo`.

---

### Task 16: Flujo extremo a extremo, README y validación final

**Files:**
- Create: `playwright.config.ts`, `tests/e2e/flujo.spec.ts`, `README.md`
- Modify: `functions/src/index.ts` (verificar que exporta las cinco callables)

**Interfaces:**
- Consumes: todo lo anterior.

- [ ] **Step 1: Configurar Playwright**: proyecto `chromium` de escritorio y `Pixel 7` para móviles; `webServer: {command: "npx vite --port 5173", url: "http://localhost:5173", reuseExistingServer: true}`; `baseURL` `http://localhost:5173`. Instalar el navegador con `npx playwright install chromium`. Si falla por dependencias del sistema en WSL, anotar el error exacto y el comando `sudo npx playwright install-deps chromium` como paso manual en el README, y continuar con el Step 4.
- [ ] **Step 2: Escribir `tests/e2e/flujo.spec.ts`**: contexto presentador (inicia sesión en el popup de Google del emulador de Auth: «Add new account» → «Auto-generate user information» → «Sign in with Google.com»; verificar los textos reales del emulador), importa `examples/presentacion-demo.json`, crea sesión y lee el código; página proyector en el mismo contexto; dos contextos móviles (`alice`, `bob`) se unen con el código. Afirmaciones: tras «Iniciar» el móvil muestra «Mira la pantalla principal»; tras «Siguiente» ambos móviles ven la pregunta y el proyector muestra el código; alice elige «Educación» y ve «Respuesta recibida»; el panel muestra «Respuestas: 1»; un tercer contexto `carol` se une tarde y ve la pregunta actual; «Publicar resultados» → el proyector muestra «Educación» con 1; con resultados en vivo activos, bob responde «Trabajo» y el proyector muestra «Trabajo» con 1 sin pulsar nada; se apaga el interruptor, carol responde y el proyector no cambia hasta «Actualizar resultados»; «Cerrar actividad» → el móvil muestra «La actividad se cerró»; «Finalizar» → los móviles muestran «La sesión terminó».
- [ ] **Step 3: Ejecutar** `npm run test:e2e` → PASS (o bloqueo documentado según el Step 1).
- [ ] **Step 4: Escribir `README.md`** en español con: requisitos (Node ≥ 22.12, Java ≥ 21, Firebase CLI), instalación, `.env`, `npm run emulators` + `npm run dev`, recorrido manual de demostración, todos los scripts de prueba, cómo probar con teléfonos reales desde WSL2 (`networkingMode=mirrored` en `.wslconfig` o `netsh interface portproxy` + reglas de firewall para 5173, 9099, 8080, 9000, 5001; `VITE_EMULATOR_HOST` y `VITE_PUBLIC_BASE_URL` con la IP de la red local), pasos de despliegue futuros (proyecto real, plan Blaze, Google como proveedor, dominios autorizados) **no ejecutados**, decisiones y diferencias respecto a la especificación (copiar §14 del diseño, más: cupo aproximado bajo concurrencia; sin script de semilla porque la importación por UI y la prueba e2e cubren ese uso; TypeScript usado), pasos manuales pendientes, y una sección «Resultados de validación» con la salida resumida real de cada comando del Step 5 y la fecha.
- [ ] **Step 5: Validación final** — ejecutar y copiar resultados al README: `npm run typecheck`, `npm run test:unit`, `npm run test:emu`, `npm run test:e2e`, `npm run build`. Todo debe pasar; cualquier fallo o bloqueo se documenta con su salida, sin afirmar que pasó.
- [ ] **Step 6: Commit** `test: flujo extremo a extremo y README operativo`.
