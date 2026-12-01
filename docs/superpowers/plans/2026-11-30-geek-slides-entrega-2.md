# Geek Slides — Entrega 2 (completar el MVP) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Texto libre moderado y escala usables de punta a punta, reportes con exportación CSV/JSON, lista «Mis sesiones», y retención de 30 días con borrado manual y programado.

**Architecture:** Sobre la Entrega 1 (`master` @ `7bcdf89`). La agregación pasa a recibir *registros* de respuesta (`{id, value, moderation, updatedAtMs}`) para que una sola función compartida filtre los textos aprobados en servidor y proyector. Moderación como campo en la respuesta + callable `moderateResponse`; exportación y borrado como callables nuevas; limpieza diaria con `onSchedule` cuya rutina se prueba directo.

**Tech Stack:** el de la Entrega 1 (React 19, react-router 8, Vite 8, TS 7, Tailwind 4, Firebase JS 13, firebase-admin 14, firebase-functions 7 incl. `firebase-functions/v2/scheduler`, Zod 4, Vitest 5, Playwright 1.65). Sin dependencias nuevas.

**Spec:** `docs/superpowers/specs/2026-11-30-geek-slides-entrega-2-design.md` (aprobado), sobre `docs/superpowers/specs/2026-11-30-geek-slides-entrega-1-design.md` y `docs/paquete-especificacion/ESPECIFICACION.md`. Leer el diseño de la Entrega 2 antes de cualquier tarea.

## Global Constraints

- Las de la Entrega 1 siguen vigentes: solo emuladores, proyecto `demo-geek-slides`, nunca `firebase deploy`/`login`; UI en español; táctiles ≥ 44 px, foco visible, no depender solo del color, `prefers-reduced-motion`; ningún cliente escribe Firestore; handlers con `makeCallable(schema, handler, {name})`, errores solo vía `fail()`, lecturas antes que escrituras en transacciones, recibo con comprobación de `op`; requestId con `newRequestId()` (`src/lib/requestId.ts`).
- Nunca registrar en logs texto libre, alias, códigos ni tokens.
- Moderación: estados `"pending" | "approved" | "hidden"`; por defecto con aprobación; interruptor por sesión «Aprobar textos automáticamente»; `settings.autoApproveText` inicial; encender el automático no aprueba pendientes; un texto `hidden` sigue `hidden` aunque su autor lo edite.
- Resultados de texto libre públicos: solo `approved`, por `updatedAt` desc, máximo **30**, `id` opaco que no revela el UID, nunca alias.
- Escala en teléfono: botones si hay ≤ **11** valores; deslizador si hay más. Tope de pasos 100 con tolerancia `1e-9`.
- Exportación: participante `Participante N` por orden de `admittedAt`; CSV UTF-8 con BOM, RFC 4180, prefijo `'` en celdas que empiecen por `=`, `+`, `-`, `@`, `\t`, `\r`; columnas `actividad_id,pregunta,tipo,participante,alias,valor,moderacion,creado,actualizado`; valores de opción unidos con ` | `.
- Retención: borrar sesiones con `updatedAt` > **30 días**; recibos globales con `createdAt` > 30 días; `rateLimits` vencidos. Tarea diaria 03:00 `America/Guatemala`. Solo se borran manualmente sesiones `ended`.
- Aviso `/join` exacto: «Guardamos tu alias opcional y tus respuestas hasta 30 días después de la sesión.»

## Review Focus

1. **Sesión borrada con pantallas abiertas:** teléfonos, panel y proyector que siguen abiertos cuando se borra la sesión deben mostrar «La sesión ya no existe» (no quedarse en «Conectando…» ni romperse). → Task 9 (`usePublicState` con documento inexistente).
2. **Texto libre con HTML, emojis o 2000 caracteres:** se muestra como texto plano en teléfono, panel, proyector y reporte, y en el CSV queda entrecomillado sin romper filas. → Task 5 (CSV) y Task 8 (render).
3. **Doble clic en Aprobar/Ocultar:** una sola llamada en curso por texto, botones deshabilitados, resultado idempotente. → Task 10.
4. **Exportación con miembros que nunca respondieron o respuestas sin miembro:** las etiquetas `Participante N` son estables y no hay filas vacías ni errores. → Task 5.
5. **Escala con paso decimal (0.5) o rango negativo (−2..2):** botones/deslizador muestran el valor exacto y envían el número exacto. → Task 9.

---

## File Structure

```text
shared/src/schema/presentation.ts            settings.autoApproveText; tolerancia del tope de pasos
shared/src/session/{types,commands}.ts       autoApproveText en SessionState; comando setAutoApprove
shared/src/interactions/types.ts             Moderation, ResponseRecord, resultados free-text nuevos
shared/src/interactions/{registry,free-text,multiple-choice,scale}.ts   aggregate(records), nextModeration, publicTextId
functions/src/sessions/{createSession,results,sessionStore}.ts           autoApproveText inicial; computeResults con registros
functions/src/responses/submitResponse.ts    moderación al enviar; tres tipos habilitados
functions/src/responses/moderateResponse.ts  NUEVO
functions/src/reports/{csv,buildExport,exportSession}.ts                 NUEVO
functions/src/retention/{deleteSessionData,deleteSession,retentionCleanup}.ts   NUEVO
functions/src/index.ts                       exporta moderateResponse, exportSession, deleteSession, retentionCleanup
firestore.rules  firestore.indexes.json      list de sesiones del dueño + índice
src/features/presenter/useResponses.ts       devuelve registros
src/interactions/free-text/{MobileInput,TextList}.tsx  src/interactions/scale/{MobileInput,ScaleResults}.tsx
src/interactions/registry.tsx                registra los tres tipos
src/features/presenter/{ControlPage,ModerationPanel}.tsx
src/features/projector/ProjectorPage.tsx     resultados vía registro
src/features/sessions/usePublicState.ts      documento inexistente
src/features/participant/{JoinPage,ParticipantPage}.tsx
src/features/reports/{ReportsPage,useAllResponses,download}.ts(x)       NUEVO
src/features/presentations/{PresentationsPage,useMySessions}.ts(x)
src/app/routes.tsx                           /reports/:sessionId
tests/...                                    según cada tarea
```

---

### Task 1: Esquema y máquina de estados: `autoApproveText`, `setAutoApprove`, tres tipos habilitados

**Files:**
- Modify: `shared/src/schema/presentation.ts`, `shared/src/session/types.ts`, `shared/src/session/commands.ts`, `shared/src/interactions/registry.ts`, `functions/src/sessions/createSession.ts`, `functions/src/sessions/sessionStore.ts`
- Test: `tests/unit/shared/presentation.test.ts`, `tests/unit/shared/session.test.ts`, `tests/integration/sessions.test.ts`, `tests/integration/controlSession.test.ts`

**Interfaces:**
- Produces: `PresentationFile.settings?: {liveResults?: boolean; autoApproveText?: boolean}`; `SessionState.autoApproveText: boolean`; `initialSessionState(liveResults: boolean, autoApproveText: boolean)`; `Command` incluye `{command: "setAutoApprove"; enabled: boolean}` (permitido en `lobby` y `live`, `recomputeResults: false`, revisión +1); `SUPPORTED_RESPONSE_TYPES = ["multiple-choice", "free-text", "scale"] as const`; el documento de sesión guarda `autoApproveText`.

- [ ] **Step 1: Escribir las pruebas que fallan**

```ts
// presentation.test.ts
expect(parsePresentation({...demo, settings: {autoApproveText: true}}).ok).toBe(true);
const p = structuredClone(demo); p.slides[3].interaction.config = {min: 0, max: 230, step: 2.3, minLabel: "a", maxLabel: "b"};
expect(parsePresentation(p).ok).toBe(true);                       // 100 pasos exactos con coma flotante
// session.test.ts
expect(initialSessionState(false, true).autoApproveText).toBe(true);
const r = applyCommand(initialSessionState(false, false), slides, {command: "setAutoApprove", enabled: true}, 1);
expect(r).toMatchObject({ok: true, recomputeResults: false, state: {autoApproveText: true, revision: 1}});
expect(applyCommand(ended, slides, {command: "setAutoApprove", enabled: true}, 1)).toMatchObject({ok: false, code: "SESSION_ENDED"});
// sessions.test.ts: importar demo con settings.autoApproveText=true → sesión creada con autoApproveText true; sin settings → false
// controlSession.test.ts: setAutoApprove cambia autoApproveText en el documento de sesión e incrementa revision
```

- [ ] **Step 2: Ejecutar** `npm run test:unit` y `npm run test:emu` → FAIL en las nuevas.
- [ ] **Step 3: Implementar.** Tope de pasos: `steps > 100 + 1e-9`. `createSession` toma `settings?.autoApproveText === true`. `sessionStateFromDoc` lee `autoApproveText ?? false` (sesiones antiguas). Actualizar llamadores de `initialSessionState`.
- [ ] **Step 4: Ejecutar** las mismas suites → PASS; `npm run typecheck` limpio.
- [ ] **Step 5: Commit** `feat(shared): autoApproveText, setAutoApprove y tres tipos habilitados`.

---

### Task 2: Agregación por registros, resultados de texto libre y regla de moderación (shared)

**Files:**
- Modify: `shared/src/interactions/{types,registry,free-text,multiple-choice,scale}.ts`, `shared/src/index.ts`
- Test: `tests/unit/shared/interactions.test.ts`

**Interfaces:**
- Produces:
  - `type Moderation = "pending" | "approved" | "hidden"`.
  - `interface ResponseRecord {id: string; value: ResponseValue; moderation: Moderation | null; updatedAtMs: number}` (`id` = ID del documento `{activityId}__{uid}`).
  - Resultados de texto libre: `{type: "free-text"; respondents: number; approvedCount: number; items: {id: string; text: string}[]}`.
  - `aggregate(interaction: Interaction, records: ResponseRecord[]): ActivityResults` — **reemplaza** la firma anterior (valores). `InteractionModule.aggregate(config, records)`.
  - `FREE_TEXT_PUBLIC_LIMIT = 30`.
  - `publicTextId(responseId: string): string` — 16 hex deterministas, sin dependencias de Node (p. ej. dos FNV-1a de 32 bits con semillas distintas concatenados).
  - `nextModeration(prev: Moderation | null, autoApprove: boolean, textChanged: boolean): Moderation`.

- [ ] **Step 1: Escribir las pruebas que fallan** (helper `rec(id, value, moderation, t)`):

```ts
const ft = demoInteraction("activity-03");
const out = aggregate(ft, [
  rec("activity-03__u1", {text: "a"}, "approved", 10),
  rec("activity-03__u2", {text: "b"}, "pending", 30),
  rec("activity-03__u3", {text: "c"}, "hidden", 40),
  rec("activity-03__u4", {text: "d"}, "approved", 20),
]);
expect(out).toEqual({type: "free-text", respondents: 4, approvedCount: 2,
  items: [{id: publicTextId("activity-03__u4"), text: "d"}, {id: publicTextId("activity-03__u1"), text: "a"}]});
expect(JSON.stringify(out)).not.toMatch(/u1|u4|"b"|"c"/);
const many = Array.from({length: 35}, (_, i) => rec(`activity-03__u${i}`, {text: `t${i}`}, "approved", i));
const big = aggregate(ft, many) as Extract<ActivityResults, {type: "free-text"}>;
expect(big.items).toHaveLength(30); expect(big.items[0].text).toBe("t34"); expect(big.approvedCount).toBe(35);
expect(publicTextId("x__abc")).toMatch(/^[0-9a-f]{16}$/);
expect(publicTextId("x__abc")).toBe(publicTextId("x__abc"));
expect(publicTextId("x__abc")).not.toBe(publicTextId("x__abd"));
// opción múltiple y escala siguen igual con registros (moderation null)
expect(aggregate(mc, [rec("a__1", {optionIds: ["a"]}, null, 1)])).toMatchObject({counts: {a: 1, b: 0, c: 0}});
// nextModeration
expect(nextModeration(null, false, true)).toBe("pending");
expect(nextModeration(null, true, true)).toBe("approved");
expect(nextModeration("approved", false, true)).toBe("pending");   // editado en modo con aprobación
expect(nextModeration("approved", false, false)).toBe("approved"); // reenvío idéntico
expect(nextModeration("hidden", true, true)).toBe("hidden");        // oculto sigue oculto
expect(nextModeration("pending", true, false)).toBe("pending");    // encender automático no aprueba pendientes
```

- [ ] **Step 2: Ejecutar** `npx vitest run tests/unit/shared/interactions.test.ts` → FAIL.
- [ ] **Step 3: Implementar.** Texto libre: filtrar `moderation === "approved"`, ordenar por `updatedAtMs` desc (empate por `id`), cortar a 30. Opción múltiple y escala ignoran `moderation`. Actualizar las pruebas existentes de `aggregate` a registros.
- [ ] **Step 4: Ejecutar** `npm run test:unit` → PASS (los consumidores web/functions se adaptan en Tasks 3 y 8; si `npm run typecheck` falla solo por esos llamadores, adáptalos mínimamente aquí convirtiendo valores en registros, sin cambiar comportamiento).
- [ ] **Step 5: Commit** `feat(shared): agregación por registros y moderación de texto libre`.

---

### Task 3: Servidor: resultados con registros y moderación al enviar

**Files:**
- Modify: `functions/src/sessions/results.ts`, `functions/src/responses/submitResponse.ts`
- Test: `tests/integration/submitResponse.test.ts`, `tests/integration/controlSession.test.ts`

**Interfaces:**
- Consumes: Task 1, Task 2.
- Produces: `recordFromDoc(doc: DocumentSnapshot): ResponseRecord` (exportada desde `results.ts`, `updatedAtMs` desde `updatedAt.toMillis()`); `computeResults(tx, sessionId, interaction)` usa registros. Respuestas de texto libre guardan `moderation` y `moderatedAt: null`.

- [ ] **Step 1: Escribir las pruebas que fallan**
  - Texto libre en `slide-03` con `autoApproveText=false` → documento con `moderation: "pending"`; con `true` → `"approved"`.
  - `allowUpdate` (activity-03 lo tiene): texto aprobado y luego editado en modo con aprobación → `"pending"`; texto `hidden` (sembrado con Admin SDK) editado con automático encendido → sigue `"hidden"`; reenvío idéntico conserva el estado.
  - Escala en `slide-04`: `{value: 4}` aceptado; `{value: 2.5}` → `INVALID_ARGUMENT`.
  - `publishResults` en texto libre con un pendiente y un aprobado → `public/state.results.items` contiene solo el aprobado y `JSON.stringify(publicState)` no contiene el texto pendiente.
- [ ] **Step 2: Ejecutar** `npm run test:emu` → FAIL.
- [ ] **Step 3: Implementar** con `nextModeration(previous?.moderation ?? null, state.autoApproveText, !sameResponse(...))` solo para `free-text`; `textChanged` es verdadero en la primera respuesta.
- [ ] **Step 4: Ejecutar** `npm run test:emu` y `npm run typecheck` → PASS.
- [ ] **Step 5: Commit** `feat(functions): moderación al enviar y resultados por registros`.

---

### Task 4: `moderateResponse`

**Files:**
- Create: `functions/src/responses/moderateResponse.ts`
- Modify: `functions/src/index.ts`
- Test: `tests/integration/moderateResponse.test.ts`

**Interfaces:**
- Consumes: `readSession`, `loadVersionSlides`, `computeResults`, `buildPublicState`, `sessionReceiptRef`, `makeCallable`, `fail`.
- Produces: `handleModerateResponse(ctx, {requestId, sessionId, responseId, decision: "approve" | "hide"}): Promise<{responseId: string; moderation: Moderation; revision: number; publicState: PublicState | null}>`; callable `moderateResponse`.

- [ ] **Step 1: Escribir las pruebas que fallan** (sesión en `slide-03`, alice envía con aprobación pendiente):
  - Dueño aprueba → documento `moderation: "approved"`, `moderatedAt` fijado; sin resultados visibles → `publicState: null`, revisión de sesión sin cambio, `updatedAt` de sesión actualizado.
  - Con resultados publicados: aprobar → revisión +1 y `public/state.results.items` incluye el texto; ocultar → lo quita y revisión +1.
  - Aprobar algo ya aprobado → éxito sin incrementar revisión.
  - Mismo `requestId` → mismo resultado; recibo con otro `op` → `INVALID_ARGUMENT`.
  - Participante `alice` → `FORBIDDEN`; sesión inexistente → `FORBIDDEN`; `responseId` inexistente o de opción múltiple → `INVALID_ARGUMENT`.
  - Moderar una respuesta de una actividad que no es la actual con resultados visibles → `publicState: null` y revisión sin cambio.
- [ ] **Step 2: Ejecutar** `npm run test:emu` → FAIL.
- [ ] **Step 3: Implementar** según diseño §6.3. `responseId` validado con `/^[A-Za-z0-9_-]{1,64}__[A-Za-z0-9_-]{1,128}$/`. La interacción se deduce del `activityId` del documento.
- [ ] **Step 4: Ejecutar** → PASS; `npm run build:functions` OK.
- [ ] **Step 5: Commit** `feat(functions): moderateResponse`.

---

### Task 5: `exportSession` (CSV y JSON)

**Files:**
- Create: `functions/src/reports/csv.ts`, `functions/src/reports/buildExport.ts`, `functions/src/reports/exportSession.ts`
- Modify: `functions/src/index.ts`
- Test: `tests/unit/functions/csv.test.ts`, `tests/integration/exportSession.test.ts`

**Interfaces:**
- Produces:
  - `csvCell(value: string): string` (escape de fórmulas + RFC 4180); `toCsv(rows: string[][]): string` (BOM `﻿`, separador `,`, fin de línea `\r\n`).
  - `buildExport(input: {session: SessionDocLike; presentationTitle: string; versionLabel: string; slug: string; slides: Slide[]; members: {uid: string; alias: string | null; admittedAtMs: number}[]; responses: (ResponseRecord & {createdAtMs: number})[]}): {rows: string[][]; json: ExportJson; baseName: string}` — pura.
  - `handleExportSession(ctx, {sessionId, format: "csv" | "json"}): Promise<{filename: string; contentType: string; content: string}>`; callable `exportSession` (`maxBytes` por defecto).

- [ ] **Step 1: Escribir las pruebas que fallan**

```ts
expect(csvCell("=SUM(A1)")).toBe("'=SUM(A1)");
expect(csvCell("+1")).toBe("'+1"); expect(csvCell("-1")).toBe("'-1"); expect(csvCell("@x")).toBe("'@x");
expect(csvCell("\tx")).toBe("'\tx");
expect(csvCell('di "hola", ok')).toBe('"di ""hola"", ok"');
expect(csvCell("línea1\nlínea2")).toBe('"línea1\nlínea2"');
expect(toCsv([["a", "b"]])).toBe("﻿a,b\r\n");
```

  Integración: sesión con alice (alias «Ali»), bob (sin alias) y carol (unida pero sin responder); respuestas de opción múltiple (alice «a», bob «b»), texto libre de alice `<b>=1+1</b>` pendiente, escala de bob 4.
  - CSV: cabecera exacta `actividad_id,pregunta,tipo,participante,alias,valor,moderacion,creado,actualizado`; alice es `Participante 1`, bob `Participante 2` (por `admittedAt`); valor de opción múltiple es la etiqueta («Educación»); fila de texto libre con `moderacion` `pending` y valor sin ejecutar; carol no genera filas; ninguna celda contiene un UID.
  - JSON: `activities` en orden de slides con `results` agregados (texto libre solo aprobados) y `responses` con `participant`, `alias`, `moderation`.
  - Respuesta cuyo miembro no existe → `participant: "Participante ?"` sin error.
  - Participante o sesión inexistente → `FORBIDDEN`.
- [ ] **Step 2: Ejecutar** `npm run test:unit` y `npm run test:emu` → FAIL.
- [ ] **Step 3: Implementar.** `filename`: `geek-slides-${slug}-${YYYY-MM-DD}.csv|json`; `contentType`: `text/csv;charset=utf-8` / `application/json`. Fechas ISO 8601 UTC.
- [ ] **Step 4: Ejecutar** → PASS.
- [ ] **Step 5: Commit** `feat(functions): exportSession CSV/JSON con escape de fórmulas`.

---

### Task 6: Retención: `deleteSessionData`, `deleteSession`, `retentionCleanup`

**Files:**
- Create: `functions/src/retention/deleteSessionData.ts`, `functions/src/retention/deleteSession.ts`, `functions/src/retention/retentionCleanup.ts`
- Modify: `functions/src/index.ts`
- Test: `tests/integration/retention.test.ts`

**Interfaces:**
- Produces:
  - `RETENTION_MS = 30 * 24 * 3600_000`.
  - `deleteSessionData(sessionId: string): Promise<{sessionDocs: number; rtdb: boolean; joinCode: boolean}>` — `db.recursiveDelete(sessions/{sid})` (contando documentos borrados con un `BulkWriter` o contando antes), borra `joinCodes/{joinCodeHash}` si su `sessionId` coincide, `rtdb.ref("liveSessions/{sid}").remove()`. Idempotente.
  - `handleDeleteSession(ctx, {requestId, sessionId}): Promise<{deleted: true; counts}>`; callable `deleteSession`. Recibo global `receipts/{uid}__{requestId}` (op `deleteSession`). Sesión no `ended` → `INVALID_ARGUMENT` con mensaje «Finaliza la sesión antes de borrarla.».
  - `runRetentionCleanup(nowMs: number): Promise<{sessions: number; receipts: number; rateLimits: number}>` — por lotes de 50.
  - `retentionCleanup = onSchedule({schedule: "0 3 * * *", timeZone: "America/Guatemala"}, () => runRetentionCleanup(Date.now()))`.

- [ ] **Step 1: Escribir las pruebas que fallan**
  - `deleteSession` sobre sesión finalizada con miembros, respuestas, recibos y nodos RTDB → todo eliminado (consultas de subcolecciones vacías, `liveSessions/{sid}` nulo, código eliminado); repetir con el mismo `requestId` → mismo resultado; `deleteSessionData` dos veces → no falla.
  - Sesión `live` → `INVALID_ARGUMENT`; participante → `FORBIDDEN`; sesión inexistente sin recibo → `FORBIDDEN`.
  - `joinCodes/{hash}` que apunta a otra sesión → no se borra.
  - `runRetentionCleanup(now)`: sesión con `updatedAt` = now − 31 días se borra; con now − 29 días se conserva; recibo global con `createdAt` viejo se borra y uno reciente no; `rateLimits` con ventana vencida se borra.
- [ ] **Step 2: Ejecutar** `npm run test:emu` → FAIL.
- [ ] **Step 3: Implementar.** Consultas de una sola condición de rango (`updatedAt <`, `createdAt <`, `windowStartMs <`), sin índices compuestos.
- [ ] **Step 4: Ejecutar** → PASS; `npm run build:functions` OK (el bundle exporta `retentionCleanup`).
- [ ] **Step 5: Commit** `feat(functions): borrado de sesiones y retención de 30 días`.

---

### Task 7: Reglas e índice para «Mis sesiones»

**Files:**
- Modify: `firestore.rules`, `firestore.indexes.json`
- Test: `tests/rules/firestore.rules.test.ts`

**Interfaces:**
- Produces: el dueño puede ejecutar `query(collection(db,"sessions"), where("hostId","==",uid), orderBy("createdAt","desc"))`; índice compuesto `sessions (hostId ASC, createdAt DESC)`.

- [ ] **Step 1: Escribir las pruebas que fallan:** `host` lista sus sesiones con esa consulta ✓; `other-host` con `where hostId == "host"` ✗; `alice` (miembro) lista sesiones ✗; las pruebas de `get` existentes siguen pasando.
- [ ] **Step 2: Ejecutar** `npm run test:emu` → FAIL.
- [ ] **Step 3: Implementar** en `match /sessions/{sid}`: separar `allow get: if isHost(sid);` y `allow list: if isSignedIn() && resource.data.hostId == request.auth.uid;`. Añadir el índice.
- [ ] **Step 4: Ejecutar** → PASS.
- [ ] **Step 5: Commit** `feat: reglas e índice para listar sesiones del dueño`.

---

### Task 8: Resultados de texto libre y escala en panel y proyector

**Files:**
- Create: `src/interactions/free-text/TextList.tsx`, `src/interactions/scale/ScaleResults.tsx`
- Modify: `src/interactions/registry.tsx`, `src/features/presenter/useResponses.ts`, `src/features/presenter/ControlPage.tsx`, `src/features/projector/ProjectorPage.tsx`
- Test: `tests/unit/web/TextList.test.tsx`, `tests/unit/web/ScaleResults.test.tsx`, `tests/unit/web/ProjectorPage.test.tsx`, `tests/unit/web/ControlPage.test.tsx`

**Interfaces:**
- Consumes: `aggregate(interaction, records)`, `ResponseRecord`.
- Produces: `useResponses(sessionId, activityId)` → `{records: ResponseRecord[]; error; loaded; retry}` (reemplaza `responses`); `registry.tsx` registra `Results` para los tres tipos (`TextList`, `ScaleResults`); panel y proyector renderizan resultados con `getInteractionUi(type)?.Results`.

- [ ] **Step 1: Escribir las pruebas que fallan**
  - `TextList` con `items` `[{id:"1", text:"<img src=x onerror=alert(1)> 😀"}]` → el texto aparece literal y no existe ningún `<img>` en el DOM; con `items: []` → «Todavía no hay textos aprobados»; muestra «N aprobados de M respuestas».
  - Un texto de 2000 caracteres se muestra completo con ajuste de línea (clase `break-words`).
  - `ScaleResults` para escala 1–5 con distribución `{"1":0,"2":1,"3":0,"4":2,"5":0}`, `respondents: 3`, `mean: 3.33` → cinco filas con conteo y porcentaje como texto y «3 respuestas · media 3,33».
  - Proyector con texto libre en vivo y registros con un `pending` → el texto pendiente **no** está en el DOM; el aprobado sí.
  - Panel: opción múltiple sigue mostrando barras privadas (regresión).
- [ ] **Step 2: Ejecutar** `npm run test:unit` → FAIL.
- [ ] **Step 3: Implementar.** `useResponses` construye registros con `id: d.id`, `moderation: d.data().moderation ?? null`, `updatedAtMs: d.data().updatedAt?.toMillis() ?? 0`. Formato numérico con `toLocaleString("es")`. En el panel, para texto libre, el área de resultados privados la ocupa el `ModerationPanel` (Task 10); hasta entonces muestra `TextList`.
- [ ] **Step 4: Ejecutar** `npm run test:unit` y `npm run typecheck` → PASS.
- [ ] **Step 5: Commit** `feat(web): resultados de texto libre y escala en panel y proyector`.

---

### Task 9: Teléfono: entrada de texto libre y escala, aviso de retención, sesión borrada

**Files:**
- Create: `src/interactions/free-text/MobileInput.tsx`, `src/interactions/scale/MobileInput.tsx`
- Modify: `src/interactions/registry.tsx`, `src/features/participant/JoinPage.tsx`, `src/features/sessions/usePublicState.ts`, `src/features/participant/ParticipantPage.tsx`, `src/features/presenter/ControlPage.tsx`, `src/features/projector/ProjectorPage.tsx`
- Test: `tests/unit/web/FreeTextInput.test.tsx`, `tests/unit/web/ScaleInput.test.tsx`, `tests/unit/web/JoinPage.test.tsx`, `tests/unit/web/usePublicState.test.ts`, `tests/unit/web/ParticipantPage.test.tsx`

**Interfaces:**
- Consumes: `MobileInputProps` (`{activity, disabled, onSubmit}`).
- Produces: `MobileInput` registrado para `free-text` y `scale`; `usePublicState` con documento inexistente devuelve `error.code === "SESSION_ENDED"` y `state: null`, y las tres pantallas muestran «La sesión ya no existe».

- [ ] **Step 1: Escribir las pruebas que fallan**
  - Texto libre: `<textarea>` con etiqueta = `prompt`, contador «N/500» (de `config.maxLength`), «Enviar» deshabilitado con solo espacios, `onSubmit({text: "hola"})`; no se puede escribir más de `maxLength` (`maxLength` en el textarea).
  - Escala 1–5 paso 1 → 5 radios etiquetados «1»…«5» con `minLabel`/`maxLabel` visibles; elegir 4 y enviar → `onSubmit({value: 4})`.
  - Escala −2..2 paso 0.5 (9 valores) → radios «-2», «-1,5», …, «2»; elegir «-1,5» → `onSubmit({value: -1.5})`.
  - Escala 0..100 paso 5 (21 valores) → un `input[type=range]` con `min=0 max=100 step=5`, valor visible como texto; enviar → número exacto.
  - `JoinPage` muestra exactamente «Guardamos tu alias opcional y tus respuestas hasta 30 días después de la sesión.».
  - `usePublicState`: snapshot con `exists() === false` (no de caché) → `error.code` `SESSION_ENDED`; `ParticipantPage` con ese error → «La sesión ya no existe».
  - `ParticipantPage` con actividad `free-text` abierta ya no muestra «disponible pronto».
- [ ] **Step 2: Ejecutar** `npm run test:unit` → FAIL.
- [ ] **Step 3: Implementar.** Generar los valores de la escala como `min + i*step` redondeados a 10 decimales. Mismo flujo de envío que opción múltiple (requestId estable por valor, confirmación tras respuesta del servidor). Panel y proyector muestran «La sesión ya no existe» ante `SESSION_ENDED` de `usePublicState` (además de su manejo actual de `useSessionDoc`).
- [ ] **Step 4: Ejecutar** → PASS.
- [ ] **Step 5: Commit** `feat(web): texto libre y escala en el teléfono; aviso de retención`.

---

### Task 10: Panel de moderación e interruptor de aprobación automática

**Files:**
- Create: `src/features/presenter/ModerationPanel.tsx`
- Modify: `src/features/presenter/ControlPage.tsx`
- Test: `tests/unit/web/ModerationPanel.test.tsx`, `tests/unit/web/ControlPage.test.tsx`

**Interfaces:**
- Consumes: `useResponses` → `records`; `callFunction("moderateResponse", {sessionId, responseId, decision})` → `{publicState}`; `apply()` de `usePublicState`; `controlSession` `setAutoApprove`.
- Produces: `ModerationPanel({sessionId, records, onApplied(publicState: PublicState | null)})`.

- [ ] **Step 1: Escribir las pruebas que fallan**
  - Tres secciones con encabezados y contadores: «Pendientes (2)», «Aprobados (1)», «Ocultos (1)» (Ocultos plegada con `<details>`).
  - Pendiente: botones «Aprobar» y «Ocultar»; aprobado: «Ocultar»; oculto: «Aprobar».
  - Clic en «Aprobar» → una llamada con `{responseId, decision: "approve"}`; mientras está pendiente, los botones de **ese** texto están deshabilitados y un segundo clic no genera otra llamada; al resolver se llama `onApplied(publicState)`.
  - Error → `ErrorBanner` con el mensaje y botones rehabilitados.
  - Textos renderizados como texto plano (HTML literal).
  - `ControlPage`: en slide de texto libre se muestra el `ModerationPanel` y el interruptor «Aprobar textos automáticamente», cuyo estado viene de `session.autoApproveText`; al cambiarlo llama `controlSession` con `{command: "setAutoApprove", enabled}` y la revisión actual.
- [ ] **Step 2: Ejecutar** → FAIL.
- [ ] **Step 3: Implementar.** Orden dentro de cada lista: más recientes primero. `onApplied` en `ControlPage` llama `apply(publicState)` si no es `null`.
- [ ] **Step 4: Ejecutar** `npm run test:unit` → PASS.
- [ ] **Step 5: Commit** `feat(web): moderación de texto libre en el panel`.

---

### Task 11: `/reports/:sessionId` con descargas y borrado

**Files:**
- Create: `src/features/reports/ReportsPage.tsx`, `src/features/reports/useAllResponses.ts`, `src/features/reports/download.ts`
- Modify: `src/app/routes.tsx`, `src/pages/pages.tsx` (si hace falta enlazar), `src/features/presenter/ControlPage.tsx` (enlace «Ver reporte» cuando `status === "ended"`)
- Test: `tests/unit/web/ReportsPage.test.tsx`, `tests/unit/web/download.test.ts`

**Interfaces:**
- Consumes: `useSessionDoc`, `useVersion`, `aggregate`, `getInteractionUi`, `callFunction("exportSession" | "deleteSession")`.
- Produces: `useAllResponses(sessionId)` → `{records: (ResponseRecord & {activityId: string})[]; error; loaded; retry}` (lista toda la subcolección; regla del dueño ya lo permite); `downloadText(filename: string, contentType: string, content: string): void` (Blob + enlace temporal + `URL.revokeObjectURL`).

- [ ] **Step 1: Escribir las pruebas que fallan**
  - Por cada actividad en orden de slides: pregunta, tipo y «N respuestas»; opción múltiple y escala con su componente de resultados; texto libre con **todos** los textos agrupados «Pendientes», «Aprobados», «Ocultos»; ningún alias en el DOM.
  - «Descargar CSV» llama `exportSession` con `{sessionId, format: "csv"}` y luego `downloadText(filename, contentType, content)`; igual JSON.
  - «Borrar sesión» deshabilitado si `status !== "ended"` (con texto «Finaliza la sesión para poder borrarla»); con `ended`, pide `window.confirm`, llama `deleteSession` y navega a `/presentations`.
  - `downloadText` crea un `Blob` con el tipo dado y hace clic en un `<a download=filename>`.
- [ ] **Step 2: Ejecutar** → FAIL.
- [ ] **Step 3: Implementar.** Ruta `/reports/:sessionId` dentro de `PresenterGate`.
- [ ] **Step 4: Ejecutar** `npm run test:unit`, `npm run typecheck` → PASS.
- [ ] **Step 5: Commit** `feat(web): reportes con exportación y borrado de sesión`.

---

### Task 12: «Mis sesiones» en `/presentations`

**Files:**
- Create: `src/features/presentations/useMySessions.ts`
- Modify: `src/features/presentations/PresentationsPage.tsx`
- Test: `tests/unit/web/PresentationsPage.test.tsx`

**Interfaces:**
- Consumes: consulta de Task 7.
- Produces: `useMySessions(uid: string | null)` → `{sessions: {id: string; presentationId: string; joinCode: string; status: SessionStatus; createdAtMs: number}[]; error; loaded; retry}` (sin suscripción si `uid` es null).

- [ ] **Step 1: Escribir las pruebas que fallan:** sección «Mis sesiones» con una fila por sesión: título de la presentación (cruzado con `usePresentations`), código, estado en español («En espera», «En vivo», «Finalizada»), fecha; enlaces «Panel» → `/control/{id}` y «Reporte» → `/reports/{id}`; sin sesiones → «Todavía no has creado sesiones»; error → `ErrorBanner` + «Reintentar».
- [ ] **Step 2: Ejecutar** → FAIL.
- [ ] **Step 3: Implementar.**
- [ ] **Step 4: Ejecutar** → PASS.
- [ ] **Step 5: Commit** `feat(web): lista de sesiones del presentador`.

---

### Task 13: Extremo a extremo, README y validación final

**Files:**
- Modify: `tests/e2e/flujo.spec.ts` (o crear `tests/e2e/entrega2.spec.ts`), `README.md`

- [ ] **Step 1: Escribir el flujo** (reutilizando los helpers del spec existente): presentador crea sesión; alice y bob se unen; navegar a texto libre; alice envía «Me gusta» y bob envía «<b>malo</b>»; publicar resultados → el proyector muestra «Todavía no hay textos aprobados»; aprobar «Me gusta» en el panel → aparece en el proyector y en el teléfono de alice tras publicar; ocultar no hace falta para el de bob (sigue pendiente y nunca aparece); encender «Aprobar textos automáticamente»; carol se une y envía «Automático» → aparece sin acción; navegar a escala; alice elige 4 y bob 2 → publicar → «2 respuestas · media 3»; finalizar; abrir «Mis sesiones» → «Reporte»; descargar CSV (`page.waitForEvent("download")`) y comprobar que el contenido empieza con BOM + cabecera exacta y contiene «Me gusta» y la fila pendiente de bob; borrar sesión (aceptar `confirm`) → vuelve a `/presentations` y la sesión ya no está; el teléfono de alice muestra «La sesión ya no existe».
- [ ] **Step 2: Ejecutar** `METADATA_SERVER_DETECTION=none npm run test:e2e` → PASS.
- [ ] **Step 3: Actualizar README:** moderación (modos, ocultos que siguen ocultos), escala, `/reports` y exportación (columnas, escape), retención (regla de `updatedAt`, tarea programada que no corre en emuladores y cómo invocar `runRetentionCleanup` en pruebas), aviso de `/join`, diferencias §13 del diseño, y «Resultados de validación» con salida real y fecha.
- [ ] **Step 4: Validación final:** `npm run typecheck`, `npm run test:unit`, `npm run test:emu`, `METADATA_SERVER_DETECTION=none npm run test:e2e`, `npm run build` — todo PASS; copiar resultados al README.
- [ ] **Step 5: Commit** `test: flujo e2e de la entrega 2 y README`.
