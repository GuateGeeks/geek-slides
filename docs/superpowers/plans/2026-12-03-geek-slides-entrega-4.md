# Geek Slides — Entrega 4 (Geeky, color y movimiento) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. Este plan se ejecuta con **varios agentes a la vez sobre un solo árbol de trabajo**: antes de tocar nada, lee «Reglas de ejecución» y la sección de tu tarea. Tu tarea es dueña exclusiva de sus archivos; todo lo demás es de solo lectura.

**Goal:** Geek Slides gana a Geeky como compañero (splash, esperas, confirmaciones, veredictos, errores, cierre), el sistema visual «Tablero» con tokens y movimiento acotado, e interactividad nueva (reacciones, estado rápido, Aplausómetro, «Celebrar», tabla en el teléfono), y la charla «IA en tus manos» lo usa.

**Architecture:** Sobre `entrega-4` @ `1f5cafb`. El patrón no cambia: lógica pura en `shared/` (esquema Zod, comandos), `controlSession` como único escritor de Firestore, clientes que solo leen. Lo efímero (reacciones, estado rápido, aplausos) va por RTDB con un nodo por persona y reglas campo a campo; el Aplausómetro y «Celebrar» son marcas en el estado público comparadas con reloj de servidor. Geeky entra por un único envoltorio React que pinta primero el SVG estático del paquete y carga Geeky Live en un chunk diferido; un director puro (eventos de sala → señal) decide qué hace. Todo el aspecto sale de tokens Tailwind 4 en `src/styles/theme.css` (herramienta clara por defecto, `.theme-dark` = escenario).

**Tech Stack:** el existente (React 19, react-router 8, Vite 8, TypeScript 7, Tailwind 4.3, Firebase JS 13, firebase-admin 14, firebase-functions 7, Zod 4, Vitest 5 + jsdom 31, Playwright 1.65). **Una** dependencia nueva: `@guategeeks/geeky` 1.2.0 por git (Tarea 0).

**Spec:** `docs/superpowers/specs/2026-12-03-geek-slides-entrega-4-design.md`. Cada tarea lista las secciones exactas que su implementador debe leer **antes** de escribir; el plan no las repite. Los anexos B (frases), C (reglas RTDB) y D (esqueleto de `theme.css`) son normativos y se copian tal cual.

**Material de apoyo (solo lectura, sin versionar; la spec manda cuando difiere):** maqueta y capturas en `.superpowers/e4/design/final/` (`mock.html`, `shots/*.png`, `tokens.mjs`, `contrast.mjs`); prototipos de Geeky ya compilados con el TypeScript del repo en `.superpowers/e4/design/tmp/ts/src/`; prototipos de interactividad en `.superpowers/e4/design/tmp-interactivity/` (`shared/src`, `web/src/lib`, `database.rules.json`); inventarios del código actual en `.superpowers/e4/understand/*.md`.

## Global Constraints

Copiadas de la spec (secciones 3, 4, 5, 7.1, 7.9, 8.1, 9, 11.5, 14, 15, 19) con sus valores exactos. Valen para todas las tareas.

- **Dependencias:** solo `"@guategeeks/geeky": "github:GuateGeeks/geeky-animation#v1.2.0"` (etiqueta = commit `cb81b2dd0aac8f1eea5492fc51cb5127d1637e3b`), solo en el espacio de trabajo raíz; `functions/` y `shared/` nunca lo importan. Sin librería de animación ni de gráficas. three.js y `createGeekyAssistant`: 0 bytes. No se añade `declare module "three"`.
- **Frontera de Geeky:** el único módulo que importa código de `@guategeeks/geeky` es `src/components/geeky/geekyLive.ts` (`export { createGeekyLive } from "@guategeeks/geeky";`); `GeekyStill.tsx` importa solo `@guategeeks/geeky/assets/static/Geeky.svg?raw`. Ningún archivo de Geeky se copia al repo.
- **Datos:** `schemaVersion` sigue en 1; solo campos opcionales y valores por defecto al leer (`state.reactionsEnabled ?? true`, `state.cheer ?? null`, `state.effect ?? null`, `state.slide?.geeky ?? null`). Sin migración. Nunca se escribe `undefined`.
- **Escrituras:** solo las funciones escriben en Firestore. Los cinco comandos nuevos van por `controlSession`: sin invocable nuevo, sin código de error nuevo, sin cambios en `firestore.rules`, índices ni `storage.rules`.
- **RTDB:** tres rutas nuevas (`reactions/{uid}`, `status/{uid}`, `claps/{uid}`), un nodo por persona; solo enteros y las cuatro cadenas `"pregunta" | "perdido" | "listo" | "ninguno"`. Ningún alias, texto libre ni id de respuesta llega a RTDB, a un log, a una animación ni al globo de Geeky. Los `uid` no salen de los ganchos que los leen.
- **Tokens:** componentes solo con tokens: ni hex ni clases de la paleta por defecto de Tailwind (`slate-*`, `amber-*`, `red-*`, `emerald-*`, `violet-*`, `indigo-*`, `white`) en `src/`. Hex permitido únicamente en `src/styles/theme.css`, `src/lib/teamColors.ts`, `src/components/geeky/prepareGeekySvg.ts`, `src/build/geekySplash.ts`, `src/assets/**` y, por la spec 7.9, `src/components/brand/prepareLogoSvg.ts` y `src/components/brand/BrandLogo.tsx`; `bg-white` solo en `QrCode.tsx`.
- **Movimiento:** las únicas duraciones son `--duration-instant` / `-fast` / `-base` / `-slow` / `-epic` = `100ms` / `150ms` / `240ms` / `420ms` / `900ms`; curvas `--ease-standard` `cubic-bezier(.4,0,.2,1)`, `-responsive` `(.2,0,0,1)`, `-enter` `(0,0,0,1)`, `-exit` `(.3,0,1,1)`, `-spring` `(.34,1.56,.64,1)`; `--stagger` `100ms`, índice topado en 4. Nunca `duration-200` ni `delay-150`: se escribe `duration-(--duration-*)`. Solo se animan `transform` / `translate` / `scale` / `opacity` (más `background-color` en un cambio de estado y `width` en barras). **Ningún bucle infinito.** Toda clase de animación o transición lleva el prefijo `motion-safe:`. Sin desenfoques, filtros, `backdrop-filter`, grano ni sombras difusas.
- **Movimiento desde JavaScript:** todo consulta `prefersReducedMotion()` por su cuenta; con movimiento reducido nada se mueve (poses quietas, discos y confeti quietos 900 ms, sin vibración).
- **Geeky:** uno por pantalla; decorativo (`aria-hidden`) salvo el de la sala de espera del teléfono; siempre termina en reposo; nunca `<img>`; nunca `role="img"` en el proyector; nunca dentro de un slide de Reveal, de `ErrorBanner`, `Countdown`, un `role="status"` / `role="timer"`, un componente de resultados o una entrada; ningún movimiento automático dura más de 5 s; una frase nunca es la única portadora de un mensaje.
- **Layout:** ningún envoltorio con `transform`, `filter`, `will-change` u `overflow: hidden` alrededor de `<Outlet />`; no hay transición de ruta.
- **Textos:** ninguno de los textos que hoy se comprueban cambia (ni «Enviar» ni «Respuesta recibida»). Los textos nuevos son exactamente los de la sección 11.6 y las 122 frases del Anexo B.
- **Contratos de pruebas:** T1–T22 (`.superpowers/e4/understand/surface.md` §5.1) siguen valiendo salvo las aserciones de la tabla 15.1. Ganchos de prueba nuevos con roles y `data-*` (`role="meter"`, `data-reactions`, `data-reaction-lane`, `data-reaction`, `data-effect`, `data-geeky`, `data-size`, `data-own`); **sin `data-testid`**.
- **e2e:** `tests/e2e/flujo.spec.ts`, `entrega2.spec.ts` y `taller.spec.ts` **no se editan** y deben pasar; todo e2e corre con `reducedMotion: "reduce"` salvo `geeky-motion.spec.ts`.
- **Presupuesto:** chunk de Geeky Live ≤ 46 000 B gzip; chunk de entrada ≤ 424 000 B gzip y sin `geeky-live-`; `dist/index.html` ≤ 20 000 B; ningún `.js` contiene `precision highp float` ni `What would you like to do`.
- **Accesibilidad:** texto ≥ 4.5:1, gráficos, bordes de control y foco ≥ 3:1 en los dos contextos; objetivos táctiles ≥ 44 px; el color nunca es el único canal; foco con la utilidad `focus-ring`.
- **Operación:** solo emuladores (`demo-geek-slides`). Nunca `firebase deploy` ni `firebase login`. No tocar ni versionar `geek-slides.zip`, `IA-en-tus-manos-GuateGeeks.md` ni `.env.production.local`. Shell no interactiva: anteponer `export PATH=$HOME/.nvm/versions/node/v22.23.4/bin:$PATH; node -v >/dev/null 2>&1;` a todo comando de node/npm/npx.
- **Idioma:** interfaz, comentarios y nombres de prueba en español.
- **No objetivos (spec 3):** no se construye nada de esa lista: dibujo libre, preguntas del público con votos, subir imágenes, sonido, 3D / three.js, `createGeekyAssistant`; instalar el sistema de diseño de GuateGeeks; puntos propios acumulados en el teléfono ni fila individual propia en la tabla; enviar o guardar el pico del Aplausómetro; reacciones en la sala de espera, con texto o fuera del conjunto fijo; que Geeky siga el puntero o mire a un elemento (`followPointer`, `lookAt`, `anchor`); Geeky dentro de los slides de Reveal, como fondo o animado en las herramientas del presentador; temas configurables, modo claro para el escenario, editor visual; sincronizar el cronómetro con el reloj del servidor.
- **Queda a criterio de quien implementa (spec 19):** estructura interna de componentes y nombres de archivos no fijados en la spec ni en este plan; los valores exactos de `clamp()` que reproducen en `vw` los tamaños dados a 1920 px; las posiciones de bloques y confeti de escenografía dentro de las reglas de 7.5; la lista fija de trayectorias del confeti; la forma de los iconos SVG; y el detalle de cualquier animación dentro de las duraciones, curvas y propiedades de la sección 8. Todo lo demás está decidido.

## Review Focus

Entradas o fallos que la spec implica y que ninguna prueba de 15.2 ejercita; cada uno queda clavado por una prueba dentro de la tarea dueña.

1. **El chunk de Geeky Live no llega o llega tarde** (Wi-Fi de la sede): la pantalla sigue con el Geeky estático, sin rechazo de promesa sin manejar, y se reintenta al volver a verse. → A3a (`Geeky.test.tsx`).
2. **Textos largos o raros en las piezas nuevas:** equipo de 40 caracteres en la pegatina, `say` de 90 caracteres sin espacios o con HTML, emoji al borde del corte, rótulo de opción de 80 caracteres sin espacios: se recortan o parten, se pintan como texto y no empujan el cronómetro ni «Enviar». → A3a (`clipLine`, globo), A2a (`overflow-wrap` del globo), B1a (`TeamBadge.test.tsx`), B4a (ficha de opción), A2b (`Scoreboard`).
3. **Navegador sin lo opcional:** `sessionStorage` que lanza (modo privado), sin `requestIdleCallback`, `navigator.vibrate` que lanza: el medidor, Geeky y el envío siguen funcionando. → A4b (`useCheerMeter`), A3a (`Geeky`, `haptics`).
4. **Ir y volver, y recargar a mitad:** volver a un slide donde la persona marcó «Me perdí» lo muestra pulsado otra vez (lo que cuenta el panel); recargar con un estado rápido marcado lo conserva; recargar no repite veredicto ni confeti. → B1a (`QuickStatusRow.test.tsx`), B1b (`ParticipantPage.test.tsx`).
5. **`/join` en un teléfono bajo con el teclado abierto:** el tamaño de Geeky se decide una vez al montar; que la altura cambie después no lo recrea ni mueve el campo del código. → B1a (`JoinPage.test.tsx`).

---

## Mapa de tareas

**El orden lo da solo «Depende de»** (`dependsOn` en el índice): una tarea arranca cuando todas sus dependencias están terminadas y confirmadas, y dos tareas pueden correr a la vez solo si ninguna depende de la otra, ni directa ni transitivamente. «Ola» es la etiqueta del grupo al que pertenece la tarea (`0`, `A`, `A4`, `B`, `C`) y **no** es un criterio para lanzar: dentro de una misma ola hay dependencias (A1b espera a A1a, B1b a B1a, C2 a C1) y C1 puede correr mucho antes que C2. «Paso» es el nivel de la tarea en el grafo: las de un mismo paso son las que pueden lanzarse juntas.

| Paso | Ola | Tarea | Depende de | Emuladores | Visual |
|---|---|---|---|---|---|
| 0 | 0 | **0** Preparación transversal | — | no | no |
| 1 | A | **A1a** Reglas RTDB y constantes en vivo | 0 | **sí** | no |
| 1 | A | **A2a** Tokens, tema y movimiento CSS | 0 | no | sí |
| 1 | A | **A3a** Geeky: cuerpo, controlador y guardas de movimiento | 0 | no | no |
| 2 | A | **A1b** Estado, comandos, esquema y funciones | A1a | **sí** | no |
| 2 | A | **A2b** Componentes base | A2a, A3a | no | sí |
| 2 | A | **A3c** Splash, logo, arranque y presupuesto | A2a, A3a | no | sí |
| 3 | A | **A3b** Geeky: director, cola, eventos y frases | A1b, A3a | no | no |
| 3 | A4 | **A4a** Librería en vivo: reloj, predicados y efectos | A1b | no | no |
| 3 | C | **C1** Contenido (deck, demo, guía y README) | A1b | no | no |
| 4 | A4 | **A4b** Librería en vivo: emisores y lectores | A4a | no | no |
| 5 | B | **B1a** Teléfono: /join y piezas | toda A y A4 | no | sí |
| 5 | B | **B2** Proyector | toda A y A4 | no | sí |
| 5 | B | **B3a** Panel del presentador | toda A y A4 | no | sí |
| 5 | B | **B3b** Páginas compartidas, reportes y marca | toda A y A4 | no | sí |
| 5 | B | **B4a** Interacciones: entradas | toda A y A4 | no | sí |
| 6 | B | **B1b** Teléfono: página en vivo | toda A y A4, B1a | no | sí |
| 6 | B | **B4b** Interacciones: resultados y gráficas | toda A y A4, B4a | no | sí |
| 7 | C | **C2** Extremo a extremo | B1a, B1b, B2, B3a, B3b, B4a, B4b, C1 | **sí** | no |

«toda A y A4» = A1a, A1b, A2a, A2b, A3a, A3b, A3c, A4a, A4b. A3a no tiene pantalla propia: se ve al montarlo (A3c, B1a, B1b, B2). Nunca corren a la vez dos tareas con emuladores: A1a → A1b → … → C2 están en cadena. La ola B no tiene dependencias cruzadas entre familias (B1, B2, B3, B4): mientras B4a y B4b reescriben las interacciones, las pruebas de página de B1b, B2 y B3a las cargan; qué hacer si eso las pone en rojo está en la regla 3.

## Propiedad de archivos

Cada archivo de `src/` y cada prueba de `tests/unit/web` tiene **un dueño final**. Cuando una tarea anterior (nunca simultánea) lo toca antes, se indica en «Toque previo» con el alcance exacto; fuera de ese alcance no lo edita. El índice repite ese alcance en el campo `priorTouch` de la tarea que hace el toque.

| Archivos | Dueño final | Toque previo |
|---|---|---|
| `package.json`, `package-lock.json`, `vite.config.ts`, `playwright.config.ts`, `tsconfig.json` (sin cambios), `vitest.config.ts` (solo si el paso 6 de la Tarea 0 lo exige), `tests/unit/helpers/**`, `tests/unit/fixtures/**`, `tests/unit/smoke.test.ts` (sin cambios), `shared/src/geeky.ts`, `tests/unit/shared/geeky.test.ts`, `tests/unit/web/geekyPackage.test.ts`, `src/assets/brand/**` | 0 | — |
| `database.rules.json`, `shared/src/live.ts`, `tests/rules/**`, `tests/unit/shared/live.test.ts` | A1a | — |
| `shared/src/**` (salvo `geeky.ts` y `live.ts`), `functions/src/**`, `tests/integration/**`, `tests/unit/functions/**`, `tests/unit/shared/**` (salvo `geeky.test.ts`, `live.test.ts` y `charla.test.ts`), `tests/unit/web/usePublicState.test.ts` | A1b | En `shared/src/index.ts`: 0 añade la línea de `./geeky` y A1a la de `./live` |
| `src/styles/index.css`, `src/styles/theme.css`, `src/interactions/charts/palette.ts`, `src/lib/teamColors.ts`, `tests/unit/web/themeContrast.test.ts`, `themeCss.test.ts`, `teamColors.test.ts` | A2a | — |
| `tests/unit/web/theme-scan-pending/{A2b,B1a,B1b,B2,B3a,B3b,B4a,B4b}.txt` | la tarea que da nombre al archivo (lo **borra**) | A2a los crea |
| `src/components/Button.tsx`, `Card.tsx`, `Countdown.tsx`, `ErrorBanner.tsx`, `QrCode.tsx`, `RoomClock.tsx`, `TimerFuse.tsx`, `SubmitBar.tsx`, `Confetti.tsx`, `Ribbon.tsx`, `Chip.tsx`, `Scenery.tsx`; **`src/features/projector/Scoreboard.tsx`** (pasa del proyector a los componentes base: lo usan tres superficies); `tests/unit/web/Button.test.tsx`, `Countdown.test.tsx`, `TimerFuse.test.tsx`, `SubmitBar.test.tsx`, `Confetti.test.tsx`, `Scoreboard.test.tsx`, `baseComponents.test.tsx` | A2b | — |
| `src/lib/motion.ts`, `src/lib/haptics.ts`, `src/components/geeky/**`; `tests/unit/web/motion.test.ts`, `haptics.test.ts`, `prepareGeekySvg.test.ts`, `geekyController.test.ts`, `Geeky.test.tsx`, `geekyActions.test.ts`, `geekyActions.dom.test.ts` | A3a | — |
| `src/lib/geeky/**`, `src/lib/useClockMoments.ts`; `tests/unit/web/geekyDirector.test.ts` (y su `__snapshots__`), `geekyCueQueue.test.ts`, `geekyRoomEvents.test.ts`, `geekyLines.test.ts`, `useGeekyDirector.test.tsx`, `useClockMoments.test.tsx` | A3b | A3a crea `src/lib/geeky/lines.ts` solo con `clipLine` |
| `index.html`, `src/build/geekySplash.ts`, `src/app/**`, `src/main.tsx`, `src/components/brand/**`, `tests/build/bundle-budget.mjs`; `tests/unit/web/geekySplash.test.ts`, `prepareLogoSvg.test.ts`, `splash.test.ts`, `bundleBudget.test.ts`, `projectorRoute.test.tsx` | A3c | 0 crea `src/build/geekySplash.ts` solo como esqueleto (firma final, sin `transformIndexHtml`) |
| `src/lib/live.ts`, `serverClock.ts`, `roomFeatures.ts`, `useCheerRunning.ts`, `roomEffects.ts`, `useRoomEffect.ts`, `cheerMeter.ts` y el resto de `src/lib/*.ts` no citado en otra fila (custodia sin cambios: `callFunction`, `errors`, `firebase`, `markdown`, `pickClock`, `publicUrl`, `requestId`, `useNow`); `tests/unit/web/liveConstants.test.ts`, `serverClock.test.ts`, `roomFeatures.test.ts`, `useCheerRunning.test.tsx`, `roomEffects.test.ts`, `useRoomEffect.test.tsx`, `cheerMeter.test.ts`, `callFunction.test.ts`, `markdown.test.ts`, `pickClock.test.ts`, `publicUrl.test.ts`, `requestId.test.ts` | A4a | — |
| **`src/features/participant/presence.ts`, `reactions.ts`, `quickStatus.ts`, `claps.ts`**; **`src/features/projector/useReactionStream.ts`, `useCheerMeter.ts`**; **`src/features/presenter/usePresenceCount.ts`, `quickStatusCounts.ts`, `useQuickStatusCounts.ts`, `liveCleanup.ts`**; `tests/unit/web/presence.test.ts`, `reactions.test.ts`, `claps.test.ts`, `quickStatus.test.tsx`, `useReactionStream.test.tsx`, `useCheerMeter.test.tsx`, `quickStatusCounts.test.ts`, `useQuickStatusCounts.test.tsx`, `usePresenceCount.test.tsx`, `liveCleanup.test.ts` | A4b | — |
| `src/features/participant/JoinPage.tsx`, `TeamBadge.tsx`, `PhoneLinks.tsx`, `useOwnMember.ts`, `ReactionBar.tsx`, `QuickStatusRow.tsx`, `ClapCard.tsx`; `tests/unit/web/JoinPage.test.tsx`, `useOwnMember.test.tsx`, `ReactionBar.test.tsx`, `QuickStatusRow.test.tsx`, `ClapCard.test.tsx`, `TeamBadge.test.tsx`, `PhoneLinks.test.tsx` | B1a | — |
| `src/features/participant/ParticipantPage.tsx`, `WaitingRoom.tsx`, `LiveView.tsx`, `ActivityView.tsx`, `SlideCard.tsx`, `usePhoneGeeky.ts`, `useOwnResponse.ts`; `tests/unit/web/ParticipantPage.test.tsx`, `usePhoneGeeky.test.tsx` | B1b | A1b: fixtures de `ParticipantPage.test.tsx` |
| El resto de `src/features/projector/**` (`ProjectorPage.tsx`, `Lobby.tsx`, `JoinBar.tsx`, `ClockChip.tsx`, `ResultsPanel.tsx`, `RevealDeck.tsx`, `projector.css`, `useProjectorGeeky.ts`, `geekySlot.ts`, `useDeckGutter.ts`, `ReactionLane.tsx`, `CheerMeter.tsx`); `tests/unit/web/ProjectorPage.test.tsx`, `RevealDeck.test.tsx`, `geekySlot.test.ts`, `useDeckGutter.test.tsx`, `useProjectorGeeky.test.tsx`, `ReactionLane.test.tsx`, `CheerMeter.test.tsx` | B2 | A1b: fixtures de `ProjectorPage.test.tsx` |
| El resto de `src/features/presenter/**` (`ControlPage.tsx`, `ModerationPanel.tsx`, `PaceClock.tsx`, `ScoreboardPreview.tsx`, `SlideNavigator.tsx`, `TeamsCard.tsx`, `TimerControls.tsx`, `MomentsControls.tsx`, `QuickStatusCounts.tsx`, `ConnectedCount.tsx`, `textGroups.ts`, `useMembers.ts`, `useQuizResponses.ts`, `useResponses.ts`); `tests/unit/web/ControlPage.test.tsx`, `MomentsControls.test.tsx`, `QuickStatusCounts.test.tsx`, `ConnectedCount.test.tsx`, `ModerationPanel.test.tsx`, `SlideNavigator.test.tsx`, `TeamsCard.test.tsx`, `TimerControls.test.tsx`, `useMembers.test.tsx`, `useQuizResponses.test.tsx`, `useResponses.test.tsx` | B3a | A1b: fixtures de `ControlPage.test.tsx` |
| `src/features/reports/**`, `src/features/presentations/**`, `src/features/auth/**`, `src/features/sessions/**`, `src/pages/pages.tsx`, **`src/components/Layout.tsx`**; `tests/unit/web/themeTokens.test.tsx`, `Layout.test.tsx`, `PresentationsPage.test.tsx`, `ReportsPage.test.tsx`, `download.test.ts`, `useMySessions.test.tsx` | B3b | A3c: efecto `dismissSplash` en `Layout.tsx` y crea `Layout.test.tsx`. A2b: parte `themeTokens.test.tsx` |
| Los ocho `src/interactions/*/MobileInput.tsx`, `src/interactions/pin/Plane.tsx`, `src/interactions/registry.tsx`, `typeLabels.ts`, `scale/values.ts`; `tests/unit/web/ScaleInput.test.tsx`, `FreeTextInput.test.tsx`, `WordCloudInput.test.tsx`, `MultipleChoiceInput.test.tsx`, `themeTokensInputs.test.tsx` | B4a | A2b: `answered?` en `MobileInputProps` (`registry.tsx`) y crea `themeTokensInputs.test.tsx` |
| `src/interactions/multiple-choice/ResultsBars.tsx`, `quiz/QuizResults.tsx`, `scale/ScaleResults.tsx`, `free-text/TextList.tsx`, `word-cloud/WordCloud.tsx`, `pin/PinResults.tsx`, `team-vote/TeamVoteResults.tsx`, `team-link/TeamGallery.tsx`, `charts/Donut.tsx`, `charts/Histogram.tsx`; `tests/unit/web/ResultsBars.test.tsx`, `Donut.test.tsx`, `ScaleResults.test.tsx`, `TextList.test.tsx`, `WordCloud.test.tsx`, `Quiz.test.tsx`, `Pin.test.tsx`, `TeamVote.test.tsx`, `TeamLink.test.tsx` | B4b | B4a: los `describe` de `MobileInput` de `Quiz`, `Pin`, `TeamVote` y `TeamLink.test.tsx`. A2a: dos aserciones de `WordCloud.test.tsx` |
| `presentaciones/ia-en-tus-manos.json`, `examples/presentacion-demo.json`, `docs/charla/guia-del-facilitador.md`, `README.md`, `tests/unit/shared/charla.test.ts` | C1 | — |
| `tests/e2e/interactividad.spec.ts`, `tests/e2e/geeky-motion.spec.ts`, `tests/e2e/helpers.ts` | C2 | — |

## Reglas de ejecución

1. **Un árbol, varios agentes.** No hay worktrees. Solo creas o editas los archivos de «Archivos propios» de tu tarea. Si necesitas un cambio en un archivo ajeno, **no lo hagas**: detente, descríbelo en tu informe final (archivo, cambio, motivo) y deja tu parte lista contra la interfaz escrita en este plan. Lo mismo si una interfaz «Consume» no existe o no coincide.
2. **Git y npm.** Nunca ejecutes comandos de git que cambien estado (`add`, `commit`, `checkout`, `stash`, `restore`, `reset`…); el coordinador confirma al terminar cada lote de tareas con el mensaje sugerido en cada una. Nunca ejecutes `npm install` ni `npm ci`. **Solo la Tarea 0** cambia `package.json`, el lockfile y la configuración de herramientas (`vite.config.ts`, `vitest.config.ts`, `playwright.config.ts`, `tsconfig*.json`): sin excepciones.
3. **Verificación propia.** `npm run typecheck` y `npm run test:unit` completos pueden estar en rojo por archivos de otra tarea en curso. Verifica así:
   - Pruebas: `npx vitest run --config vitest.config.ts <tus archivos de prueba>` → todo en verde.
   - Tipos: `npx tsc --noEmit -p tsconfig.json 2>&1 | grep -E "^(<tus rutas separadas por |>)"` → **sin líneas**. Si tocas `functions/`, también `npx tsc --noEmit -p functions/tsconfig.json 2>&1 | grep -E "^(functions/src|shared/src)/"` (`tsc` imprime las rutas relativas al directorio de trabajo, no al `tsconfig`).
   - Barrido de tokens sobre tus archivos de `src/` (salvo los que admiten hex: `src/styles/theme.css`, `src/lib/teamColors.ts`, `src/components/geeky/prepareGeekySvg.ts`, `src/build/geekySplash.ts`, `src/components/brand/prepareLogoSvg.ts`, `src/components/brand/BrandLogo.tsx`, `src/assets/**`): `grep -nE '#[0-9a-fA-F]{3,8}\b|\b(slate|amber|red|emerald|violet|indigo)-[0-9]{2,3}\b|\b(bg|ring|text|border)-white\b|\b(duration|delay)-[0-9]+\b|ring-secondary|focus-visible:outline-none|animate-pulse|backdrop-blur' <tus archivos>` → **sin líneas** (en `src/components/QrCode.tsx` se admite la línea de `bg-white`).
   - **Rojo ajeno.** Tus comandos ejecutan a veces pruebas o código de otra tarea que está escribiendo a la vez (las pruebas de página cargan componentes de otras tareas; los barridos de `themeContrast.test.ts` y `geekyLines.test.ts` leen todo `src/` y todo `tests/`). Si una prueba de tu lista falla y el primer marco del error, o el archivo que nombra el barrido, **no es tuyo**, no lo toques: termina tu trabajo, repite el comando al final y, si sigue en rojo, anótalo en el informe con el archivo y su tarea dueña (tabla «Propiedad de archivos»); no es un fallo de tu tarea. Las pruebas ajenas que tu comando ejecuta son solo de lectura. Si el archivo que nombra el barrido **es tuyo** (por ejemplo, un localizador tuyo que choca con una frase del banco), corrígelo tú (regla 7).
   - El coordinador ejecuta las suites completas cada vez que confirma un lote: `typecheck` y `test:unit` siempre (ahí se ven las pruebas de página que consumen componentes recién cambiados); `test:emu` tras A1b, tras C1 (cambia un fixture que leen las pruebas de integración) y al final; `build` cuando termina A3c; `build` + `check:bundle` cuando termina la ola B y al final (antes de la ola B no existe el chunk de Geeky Live).
4. **Emuladores y Playwright.** Solo A1a, A1b y C2 arrancan emuladores de Firebase (los puertos son globales). Solo C2 ejecuta Playwright. Nadie ejecuta `npm run build` ni `vite build` (el árbol puede estar a medias): las comprobaciones que necesitan un build o un navegador están en «Hecho cuando» como **comprobación del coordinador**.
5. **Pruebas primero.** Cada paso de pruebas se escribe y se ve fallar antes del código que lo hace pasar. Los nombres de prueba y sus aserciones son los de la tarea; añade las que falten para un comportamiento que escribas, nunca quites una de la lista.
6. **jsdom.** No hay `setupFiles` ni simulaciones globales (spec 15): sin `IntersectionObserver` no hay Geeky Live y las pruebas de pantalla ven el Geeky estático. Las pruebas que necesitan `matchMedia`, `IntersectionObserver`, `ResizeObserver` o `Element.animate` los instalan **dentro de la prueba** con `tests/unit/helpers/domShims.ts` (Tarea 0) y los restauran en `afterEach`. El entorno por defecto de Vitest es `node` (`vitest.config.ts`): todo archivo de prueba que use `window`, `document` o una ayuda de `domShims` empieza con `// @vitest-environment jsdom`, sea `.ts` o `.tsx`; los demás corren en node.
7. **Geeky y textos cortos en las pruebas.** A Geeky se le comprueba por atributos (`[data-geeky]`, `data-action`, `data-size`) y por pertenencia del texto del globo a `GEEKY_LINES[momento]`; **nunca** con `getByText("…")` de una frase literal del banco. `geekyLines.test.ts` (A3b) barre los localizadores de texto de `tests/e2e` y `tests/unit/web` y falla si una frase del banco **contiene** la cadena de uno. Por eso «Listo», «puntos», «Celebrar», «Recargar» y los fragmentos «Quedan» y «Mientras tanto» (cada uno es subcadena de alguna frase del Anexo B) **nunca** van solos en `getByText` / `getAllByText` / `findByText` / `queryByText` / `toHaveText` / `toContainText` / `toHaveTextContent` / `hasText`, ni como expresión regular que case con una frase: se comprueban por rol y nombre (`getByRole("button", { name: "Listo" })`) o con `textContent`. El texto completo sí vale («Quedan 7 s», «Mientras tanto, toca a Geeky.», «Listo: 1»). La misma cautela vale para cualquier palabra suelta que no sea de esa lista: «equipo», por ejemplo, también está dentro de frases del banco. Toda tarea que escribe pruebas en `tests/unit/web` o `tests/e2e` después de A3b ejecuta `tests/unit/web/geekyLines.test.ts` en su verificación.
8. **Módulos que tocan Firebase.** Todo módulo nuevo que importe `rtdb` se simula en las pruebas de página con `vi.mock` (lista exacta en B1b, B2 y B3a), igual que hoy `presence` y `usePresenceCount`.
9. **CSS compartido.** `src/styles/theme.css` es de A2a. Si en la ola B te falta un valor, usa utilidades arbitrarias con tokens (`rounded-(--radius-key)`, `bg-(--option-color)`, `[rotate:-2.5deg]`); no edites el tema.
10. **Lista de pendientes del barrido.** `tests/unit/web/themeContrast.test.ts` prohíbe hex, clases de paleta y duraciones sueltas en `src/`, pero omite las rutas listadas en `tests/unit/web/theme-scan-pending/<tarea>.txt`. Cada tarea con archivo propio ahí lo **borra** como último paso (y ejecuta `rmdir tests/unit/web/theme-scan-pending 2>/dev/null || true`, que solo hace algo si era la última lista): desde ese momento el barrido cubre sus archivos. El barrido trata una carpeta vacía o inexistente como «sin pendientes».
11. **Informe final de cada tarea:** archivos tocados, salida de sus comandos de verificación, decisiones tomadas dentro de «a criterio de quien implementa», cualquier rojo ajeno (regla 3) y cualquier cambio ajeno que haga falta.

---

### Tarea 0: Preparación transversal

**Ola:** 0 · **Depende de:** — · **Emuladores:** no
**Secciones de la spec:** 9.1, 9.2 (solo el punto «`src/build/geekySplash.ts` (plugin de Vite…)»: nombre y ubicación del módulo), 9.9 (solo el bloque `shared/src/geeky.ts`), 7.9 (solo el primer párrafo: origen y procedencia del logo), 14 (párrafo de `check:bundle`), 15 (primer párrafo), 15.5 (primer párrafo).
**Archivos propios:**
- Crear: `shared/src/geeky.ts`, `src/assets/brand/guategeeks-logo.svg`, `src/assets/brand/PROCEDENCIA.md`, `tests/unit/helpers/domShims.ts`, `src/build/geekySplash.ts` (**solo el esqueleto** de «Produce»; el cuerpo lo escribe A3c)
- Modificar: `package.json`, `package-lock.json`, `vite.config.ts` (queda en su forma final), `playwright.config.ts`, `shared/src/index.ts` (solo añadir la línea de exportación de `./geeky`)
- Pruebas: `tests/unit/shared/geeky.test.ts`, `tests/unit/web/geekyPackage.test.ts`, `tests/unit/helpers/domShims.test.tsx`
- Solo si el paso 6 lo exige: `vitest.config.ts`, `tests/unit/fixtures/geeky-still.ts`
- Custodia sin cambios: `tsconfig.json`, `tests/unit/smoke.test.ts`

**Solo lectura que necesita:** `~/projects/socrates.app/public/branding/guategeeks-logo.svg`.

**Interfaces:**
- Consume: nada.
- Produce:
  - Dependencia instalada `@guategeeks/geeky` 1.2.0 (importable como `@guategeeks/geeky`, `@guategeeks/geeky/actions`, `@guategeeks/geeky/brain` y `@guategeeks/geeky/assets/static/Geeky.svg?raw`).
  - `shared/src/geeky.ts`: `GEEKY_SLIDE_ACTIONS` (38 ids, `as const`, en el orden de la spec 9.9), `type GeekySlideAction`, `GEEKY_SAY_MAX = 90`, `type SlideGeeky = { action: GeekySlideAction; say?: string }`; los cuatro exportados desde `@geek-slides/shared`.
  - `src/assets/brand/guategeeks-logo.svg` (6 018 B, byte a byte) y `PROCEDENCIA.md`.
  - Guion `"check:bundle": "node tests/build/bundle-budget.mjs"` (el archivo lo crea A3c).
  - **Configuración de Vite, en su forma final** (ninguna otra tarea toca `vite.config.ts`) y el esqueleto del plugin que registra:

    ```ts
    // vite.config.ts
    import react from "@vitejs/plugin-react";
    import tailwindcss from "@tailwindcss/vite";
    import { defineConfig } from "vite";
    import { geekySplash } from "./src/build/geekySplash";

    export default defineConfig({
      plugins: [react(), tailwindcss(), geekySplash()],
      optimizeDeps: { include: ["@guategeeks/geeky"] },
    });

    // src/build/geekySplash.ts — esqueleto. A3c escribe el cuerpo sin cambiar ni la firma ni el nombre del plugin
    import type { Plugin } from "vite";
    export function geekySplash(): Plugin {
      return { name: "geek-slides:geeky-splash" };   // sin transformIndexHtml: index.html no se toca hasta A3c
    }
    ```
  - `playwright.config.ts` con `use.reducedMotion: "reduce"`.
  - **Decisión de TypeScript:** no se cambia `tsconfig.json` (`skipLibCheck: true` ya cubre los tipos del paquete que citan `three`; `vite/client` ya tipa `?raw`). No se crea ningún `*.d.ts`.
  - **Decisión de entorno de pruebas:** sin `setupFiles`. `tests/unit/helpers/domShims.ts`, de uso explícito por prueba:

    ```ts
    export const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";
    export const SHORT_VIEWPORT_QUERY = "(max-height: 700px)";
    /** window.matchMedia: `initial[query]` fija `matches` (lo no listado vale false); `set` cambia el valor y dispara "change". */
    export function installMatchMedia(initial?: Record<string, boolean>): { set(query: string, matches: boolean): void; restore(): void };
    /** IntersectionObserver global: nada es visible hasta `setIntersecting(true)`; sin `target` avisa a todos los observados. */
    export function installIntersectionObserver(): { targets(): Element[]; setIntersecting(isIntersecting: boolean, target?: Element): void; restore(): void };
    export function installResizeObserver(): { notify(target?: Element): void; restore(): void };
    /** Element.prototype.animate: registra la llamada y devuelve { cancel(), finished: promesa que nunca se resuelve }. */
    export function installAnimate(): { calls: { target: Element; keyframes: unknown; options: unknown }[]; restore(): void };
    ```
    Cada `restore()` deja `window` y los prototipos exactamente como estaban (propiedad borrada si no existía).

**Pasos:**

- [ ] **Paso 1: pruebas que fallan.** Los tres archivos de abajo. `tests/unit/helpers/domShims.ts` se escribe a continuación, con las firmas de «Produce», hasta que `domShims.test.tsx` pase; los otros dos siguen en rojo hasta los pasos 2–4.

```ts
// tests/unit/shared/geeky.test.ts
import { GEEKY_SLIDE_ACTIONS, GEEKY_SAY_MAX } from "../../../shared/src/index";
it("el catálogo tiene 38 ids únicos y solo crece", () => {
  expect(GEEKY_SLIDE_ACTIONS).toHaveLength(38);
  expect(new Set(GEEKY_SLIDE_ACTIONS).size).toBe(38);
  expect(GEEKY_SLIDE_ACTIONS.slice(0, 9)).toEqual(["greet", "waving", "thinking", "idea", "searching", "review", "look-around", "writing", "listen"]);
  expect(GEEKY_SLIDE_ACTIONS.slice(-2)).toEqual(["gg-mentor", "gg-certificate"]);
  expect(GEEKY_SLIDE_ACTIONS).toMatchInlineSnapshot(); // la lista completa: quitar o reordenar un id rompe decks guardados
});
it("no incluye las acciones internas ni las excluidas", () => {
  for (const id of ["idle", "adjust", "polish", "running-right", "running-left", "bicycle", "goodbye", "waiting", "sleep", "wake", "sad", "reading"]) expect(GEEKY_SLIDE_ACTIONS).not.toContain(id);
});
it("GEEKY_SAY_MAX es 90", () => expect(GEEKY_SAY_MAX).toBe(90));

// tests/unit/web/geekyPackage.test.ts (entorno node)
import raw from "@guategeeks/geeky/assets/static/Geeky.svg?raw";
import logo from "../../../src/assets/brand/guategeeks-logo.svg?raw";
import type { GeekyActor, GeekyLiveOptions } from "@guategeeks/geeky";
it("paquete fijado a 1.2.x, sin dependencias y sin three instalado", () => {
  const pkg = JSON.parse(readFileSync("node_modules/@guategeeks/geeky/package.json", "utf8"));
  expect(pkg.version).toMatch(/^1\.2\.\d+$/);
  expect(pkg.dependencies ?? {}).toEqual({});
  expect(existsSync("node_modules/three")).toBe(false);
  expect(readFileSync("package-lock.json", "utf8")).toContain("cb81b2dd0aac8f1eea5492fc51cb5127d1637e3b");
  expect(JSON.parse(readFileSync("package.json", "utf8")).dependencies["@guategeeks/geeky"]).toBe("github:GuateGeeks/geeky-animation#v1.2.0");
});
// la configuración (Playwright, Vite, check:bundle) no se prueba leyendo su texto: la comprueba el paso 5 cargándola
it("el SVG estático llega como texto con ?raw", () => {
  expect(raw.match(/<svg[\s>]/g)).toHaveLength(1);
  expect(raw.match(/#34314f/gi)).toHaveLength(11);
});
it("el logo es la copia byte a byte", () => {
  expect(Buffer.byteLength(logo)).toBe(6018);
  expect(logo.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true);
  expect(logo).toContain('viewBox="0 0 193.48 39.77"');
  expect(readFileSync("src/assets/brand/PROCEDENCIA.md", "utf8")).toContain("no modificar colores ni proporciones");
});
it("los tipos del paquete resuelven con skipLibCheck", () => {
  const options = { renderer: "svg", frameColor: "currentColor", shadow: false } satisfies GeekyLiveOptions;
  const actor: GeekyActor | null = null;
  expect([options.renderer, actor]).toEqual(["svg", null]);
});

// tests/unit/helpers/domShims.test.tsx (// @vitest-environment jsdom)
it("installMatchMedia: valor inicial, cambio con evento y restauración", () => { /* matchMedia(REDUCED_MOTION_QUERY).matches === true con initial; set(q,false) llama al oyente "change"; tras restore, "matchMedia" in window === false */ });
it("installIntersectionObserver: nada visible hasta setIntersecting(true)", () => { /* observe(el) → targets() = [el]; el callback recibe [{ target: el, isIntersecting: true }] */ });
it("installResizeObserver e installAnimate registran y se restauran", () => { /* tras restore, typeof ResizeObserver === "undefined" y "animate" in Element.prototype === false */ });
```

- [ ] **Paso 2: dependencia.** Añadir a `dependencies` de `package.json` la línea exacta `"@guategeeks/geeky": "github:GuateGeeks/geeky-animation#v1.2.0"` y a `scripts` `"check:bundle": "node tests/build/bundle-budget.mjs"`. Ejecutar `npm install` (única tarea que lo hace; necesita llegar a GitHub). Comprobar: `grep -c cb81b2dd0aac8f1eea5492fc51cb5127d1637e3b package-lock.json` ≥ 1 y `ls node_modules/@guategeeks/geeky/assets/static/Geeky.svg`. Si el lockfile cambia algo más que la entrada de Geeky, revertir esos otros cambios a mano antes de seguir.
- [ ] **Paso 3:** `shared/src/geeky.ts` con el bloque de la spec 9.9 tal cual, y en `shared/src/index.ts` la línea `export { GEEKY_SLIDE_ACTIONS, GEEKY_SAY_MAX, type GeekySlideAction, type SlideGeeky } from "./geeky";`. Rellenar la instantánea en línea con `npx vitest run --config vitest.config.ts tests/unit/shared/geeky.test.ts -u` y revisar a mano que sean los 38 ids de 9.9 en su orden.
- [ ] **Paso 4: logo.** `mkdir -p src/assets/brand && cp ~/projects/socrates.app/public/branding/guategeeks-logo.svg src/assets/brand/` y `cmp` de los dos archivos → sin salida. `PROCEDENCIA.md`: origen (`socrates.app/public/branding/guategeeks-logo.svg`), fecha de copia (2026-12-03), y la frase «logotipo de GuateGeeks, copiado del producto Socrates de la misma organización; no modificar colores ni proporciones».
- [ ] **Paso 5: configuración.** `src/build/geekySplash.ts` y `vite.config.ts` exactamente como en «Produce». `playwright.config.ts`: `reducedMotion: "reduce"` dentro de `use`. `tsconfig.json` no se toca. Ni `tsc` ni Vitest leen `vite.config.ts`, así que se comprueba cargándolo (no construye nada):

```bash
export PATH=$HOME/.nvm/versions/node/v22.23.4/bin:$PATH; node -v >/dev/null 2>&1;
node --input-type=module -e "const { loadConfigFromFile } = await import('vite'); const r = await loadConfigFromFile({ command: 'build', mode: 'production' }, 'vite.config.ts'); const names = r.config.plugins.flat(Infinity).filter(Boolean).map((p) => p.name); if (!names.includes('geek-slides:geeky-splash') || !r.config.optimizeDeps.include.includes('@guategeeks/geeky')) process.exit(1); console.log('ok');"
grep -c 'reducedMotion: "reduce"' playwright.config.ts
grep -c '"check:bundle": "node tests/build/bundle-budget.mjs"' package.json
```
  Esperado: `ok`, `1` y `1`.
- [ ] **Paso 6: `?raw` bajo Vitest.** Ejecutar `geekyPackage.test.ts`. Si la importación `…/Geeky.svg?raw` falla al resolver (y solo entonces): crear `tests/unit/fixtures/geeky-still.ts` (`export default` con el contenido literal del SVG del paquete) y en `vitest.config.ts` un `resolve.alias` de `@guategeeks/geeky/assets/static/Geeky.svg?raw` a ese archivo; la prueba debe seguir pasando sin cambios. Anotar en el informe cuál de los dos caminos quedó.
- [ ] **Paso 7: verificación completa (esta tarea corre sola).** `npm run typecheck` → 0 errores. `npm run test:unit` → todo verde (las pruebas existentes no cambian). `git status --short` (solo lectura) muestra únicamente los archivos propios, además de las tres rutas que ya estaban sin seguimiento antes de empezar: `IA-en-tus-manos-GuateGeeks.md`, `docs/superpowers/plans/2026-12-03-geek-slides-entrega-4.md` y `geek-slides.zip`.

**Hecho cuando:** los tres archivos de prueba pasan; el comando del paso 5 imprime `ok`; `typecheck` y `test:unit` completos en verde; `node_modules/three` no existe; el informe dice si hizo falta el alias de `?raw`.
**Commit sugerido (coordinador):** `chore: dependencia de Geeky, catálogo de acciones por slide, logo, configuración de Vite y utilidades de prueba`.

---

### Tarea A1a: Reglas RTDB y constantes en vivo

**Ola:** A · **Depende de:** 0 · **Emuladores:** sí
**Secciones de la spec:** 10 (tabla inicial y principios), 10.1 (árbol de `liveSessions/{sid}` y bloque `shared/src/live.ts`), 10.9 completa, 15.2 (fila `tests/unit/shared/…`: solo la guarda de deriva), 15.3 completa, 17 (riesgos 2, 7 y 19), Anexo C completo.
**Archivos propios:**
- Crear: `shared/src/live.ts`, `tests/unit/shared/live.test.ts`
- Modificar: `database.rules.json`, `shared/src/index.ts` (**solo** añadir la línea `export * from "./live";`)
- Pruebas: `tests/rules/database.rules.test.ts`
- Custodia sin cambios: `tests/rules/setup.ts`, `tests/rules/firestore.rules.test.ts`, `tests/rules/storage.rules.test.ts`

**Solo lectura que necesita:** `tests/rules/setup.ts`, `firebase.json`; prototipo `.superpowers/e4/design/tmp-interactivity/database.rules.json` (más antiguo que la spec: seis reacciones; **no copiar valores de ahí**, la fuente es el Anexo C).

**Interfaces:**
- Consume: nada.
- Produce (exportado desde `@geek-slides/shared`):
  - `shared/src/live.ts`: `REACTION_COUNT = 5`, `QUICK_STATUSES = ["pregunta", "perdido", "listo"] as const`, `type QuickStatus`, `type QuickStatusValue = QuickStatus | "ninguno"`, `REACTION_RULE_GAP_MS = 700`, `STATUS_RULE_GAP_MS = 1000`, `CLAP_RULE_GAP_MS = 300`, `CLAP_MAX_PER_WRITE = 8`, `CHEER_MIN_SECONDS = 5`, `CHEER_MAX_SECONDS = 30`.
  - RTDB: rutas `liveSessions/{sid}/reactions/{uid} = { e, at }`, `status/{uid} = { s, h, v, at }`, `claps/{uid} = { c, n, at }` con las reglas del Anexo C; `presence/{uid}/{connId}` exige `connId` de dos hexadecimales en minúscula.
  - Hecho comprobado en el emulador para A4b: «al suscribirse, los `child_added` de los hijos ya guardados llegan antes que el primer `value`» (paso 3, prueba `orden de eventos`).

**Pasos:**

- [ ] **Paso 1: reglas.** Sustituir `database.rules.json` por el JSON del Anexo C, carácter por carácter (comprobar con `node -e 'JSON.parse(require("fs").readFileSync("database.rules.json","utf8"))'`).
- [ ] **Paso 2: pruebas de reglas (15.3), antes de cualquier otro código.** En `tests/rules/database.rules.test.ts`, tras el `describe("presencia")` existente (que no cambia). Sembrar con las reglas desactivadas `liveSessions/s1/hostId = "host"`, `liveSessions/s2/hostId = "host2"`, y `members/<uid> = true` para **un uid distinto por prueba** (en `s1`; `otra` solo en `s2`). Ayudas:

```ts
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const own = (uid: string, route: "reactions" | "status" | "claps", sid = "s1") => ref(dbOf(uid), `liveSessions/${sid}/${route}/${uid}`);
const reaction = (e: unknown = 0) => ({ e, at: serverTimestamp() });
const status = (s: unknown = "perdido", h: unknown = 0, v: unknown = 0) => ({ s, h, v, at: serverTimestamp() });
const clap = (c: unknown = 1, n: unknown = 1) => ({ c, n, at: serverTimestamp() });
```

  Un `test` por cada frase de 15.3 y por cada fila X1–X10, con estos nombres de bloque: `describe("reacciones")`, `describe("estado rápido")`, `describe("aplausos")`, `describe("ataques X1–X10")`, `describe("orden de eventos")`. Aserciones que fijan valores:

```ts
test("reacción válida pasa; la segunda inmediata falla; a los 800 ms pasa", async () => {
  await assertSucceeds(set(own("r1", "reactions"), reaction(0)));
  await assertFails(set(own("r1", "reactions"), reaction(1)));
  await wait(800);
  await assertSucceeds(set(own("r1", "reactions"), reaction(1)));
});
test("e fuera de 0..4, no entero, cadena o ausente falla", async () => { /* -1, 5, 1.5, "0", y { at } solo */ });
test("sellos del cliente fallan", async () => { /* at: Date.now(), 0, Date.now() + 60_000, "x" */ });
test("borrar el nodo propio falla y no reinicia el límite", async () => { /* set ok → remove falla → set inmediato falla */ });
test("estado rápido: los cuatro valores de s y ninguno más; h y v en 0..199", async () => { /* "pregunta","perdido","listo","ninguno" pasan (con wait(1100) entre escrituras); "otro" falla; h -1, 200, 1.5 fallan; v igual */ });
test("el anfitrión borra status entero; no escribe valores ni borra un solo hijo; tras el borrado el miembro escribe sin esperar", async () => {});
test("el miembro lee solo su nodo de status; el anfitrión lee los tres padres; el miembro no lee reactions ni claps", async () => {});
test("aplausos: n de 0, 9 y 1.5 y c de 0, -1, 1.5 y 1000000001 fallan; separación de 300 ms", async () => {});
test("X4: una actualización desde la raíz que escribe los tres nodos propios pasa", async () => { /* update(ref(db), { "liveSessions/s1/reactions/x4": reaction(), "…/status/x4": status(), "…/claps/x4": clap() }) */ });
test("X10: presence/alice/zz9 y una clave de 21 caracteres fallan; c1 pasa; borrar un nodo viejo de 20 caracteres pasa; prioridad en el nodo o en connectedAt falla", async () => {});
test("orden de eventos: los child_added de lo ya guardado llegan antes que el primer value", async () => {
  // sembrar tres nodos en claps; como "host": onChildAdded + onChildChanged + onValue(…, { onlyOnce: true }) sobre el mismo ref
  // expect(order).toEqual(["added", "added", "added", "value"]);
});
```

  X1 y X2 se ejecutan además contra una **variante** de las reglas sin las cláusulas `getPriority() === null` y sin las `isNumber()` / `isString()` de `.write` (segundo `initializeTestEnvironment` con `projectId: "demo-geek-slides-variante"` y el JSON modificado en memoria); el resultado (¿pasaba el ataque sin la cláusula?) se deja en un comentario encima de cada prueba y en el informe. `firebase.json` tiene `singleProjectMode: true`: el emulador registrará un **aviso** de varios proyectos por la variante; es esperado y no es un fallo de la puerta (b).
- [ ] **Paso 3: ejecutar en el emulador y decidir.**

```bash
export PATH=$HOME/.nvm/versions/node/v22.23.4/bin:$PATH; node -v >/dev/null 2>&1;
npx firebase emulators:exec --project demo-geek-slides --only auth,firestore,database,storage "npx vitest run --config vitest.emulator.config.ts tests/rules/database.rules.test.ts"
```
  Esperado: todas las pruebas de reglas en verde (las de `presencia` existentes incluidas). Puertas: **(a)** si las reglas no compilan por la suma `data.child('at').val() + N <= now`, cambiar las tres a `data.child('at').val() <= now - N` y ajustar el paso 4 (guarda de deriva) a ese texto; **(b)** si una escritura válida con `serverTimestamp()` falla por `=== now`, **parar la tarea** e informar al coordinador (no añadir tolerancia: permitiría antedatar `at`); **(c)** si `orden de eventos` falla, informar: A4b necesita otro cebado para `useCheerMeter`.
- [ ] **Paso 4: `tests/unit/shared/live.test.ts` (guarda de deriva, falla hasta el paso 5).**

```ts
const rules = readFileSync("database.rules.json", "utf8");
it("las constantes coinciden con las reglas", () => {
  expect(rules).toContain(`+ ${REACTION_RULE_GAP_MS} <= now`);   // 700
  expect(rules).toContain(`+ ${STATUS_RULE_GAP_MS} <= now`);     // 1000
  expect(rules).toContain(`+ ${CLAP_RULE_GAP_MS} <= now`);       // 300
  expect(rules).toContain(`newData.val() <= ${REACTION_COUNT - 1} `);   // e <= 4
  expect(rules).toContain(`newData.val() <= ${CLAP_MAX_PER_WRITE} `);   // n <= 8
  for (const s of [...QUICK_STATUSES, "ninguno"]) expect(rules).toContain(`newData.val() === '${s}'`);
});
it("límites del aplausómetro", () => expect([CHEER_MIN_SECONDS, CHEER_MAX_SECONDS]).toEqual([5, 30]));
```
- [ ] **Paso 5: implementar.** `shared/src/live.ts`: la mitad `shared` del bloque de 10.1 (las ocho constantes y los dos tipos de «Produce», con sus comentarios). `shared/src/index.ts`: añadir `export * from "./live";` y nada más.
- [ ] **Paso 6: verificación.**

```bash
npx vitest run --config vitest.config.ts tests/unit/shared/live.test.ts tests/unit/shared/geeky.test.ts
npx tsc --noEmit -p tsconfig.json 2>&1 | grep -E "^(shared/src/(live|index)\.|tests/(rules/|unit/shared/live\.))"
npx firebase emulators:exec --project demo-geek-slides --only auth,firestore,database,storage "npx vitest run --config vitest.emulator.config.ts tests/rules"
```
  Esperado: verde; sin líneas; `tests/rules` completo en verde (las reglas de Firestore y Storage no cambian).

**Hecho cuando:** todo lo anterior en verde; `git diff --stat` (solo lectura) no toca `firestore.rules`, `storage.rules` ni índices; el informe recoge el resultado de las tres puertas del paso 3 y de las variantes X1/X2.
**Commit sugerido:** `feat: reglas RTDB de reacciones, estado rápido y aplausos, con sus constantes compartidas`.

---

### Tarea A1b: Estado, comandos, esquema y funciones

**Ola:** A · **Depende de:** A1a · **Emuladores:** sí
**Secciones de la spec:** 10 (tabla inicial y principios), 10.1 completa, 9.9 (esquema, transporte y tabla de reglas), 10.9 (párrafo de `deleteSessionData`), 15.1 (filas `session.test.ts`, fixtures tipadas y «estado público antiguo»), 15.2 (fila `tests/unit/shared/…`), 15.4 completa, 16 (tabla «Si en cambio…» y párrafo «Datos existentes»).
**Archivos propios:**
- Modificar: `shared/src/session/types.ts`, `shared/src/session/commands.ts`, `shared/src/session/public-state.ts`, `shared/src/schema/presentation.ts`, `shared/src/index.ts` (exportar los dos tipos nuevos; las líneas de la Tarea 0 y de A1a no se tocan), `functions/src/sessions/sessionStore.ts`, `functions/src/retention/deleteSessionData.ts`
- Pruebas: `tests/unit/shared/session.test.ts`, `tests/unit/shared/presentation.test.ts`, `tests/integration/controlSession.test.ts`, `formTeams.test.ts`, `moderateResponse.test.ts`, `importPresentation.test.ts`, `sessions.test.ts`, `retention.test.ts`
- Fixtures (solo lo que dice el paso 5): `tests/unit/web/ParticipantPage.test.tsx`, `ProjectorPage.test.tsx`, `ControlPage.test.tsx`, `usePublicState.test.ts`
- Custodia sin cambios: el resto de `shared/src/session/**`, `shared/src/schema/**` y `shared/src/interactions/**`; `shared/src/errors.ts`, `https-url.ts`, `ids.ts`, `locale.ts`, `teams.ts`; el resto de `functions/src/**`; `tests/unit/functions/**`; `tests/unit/shared/https-url.test.ts`, `interactions.test.ts`, `scoreboard.test.ts`, `teams.test.ts`; `tests/integration/helpers.ts`, `exportSession.test.ts`, `submitResponse.test.ts`

**Solo lectura que necesita:** `shared/src/geeky.ts` (Tarea 0), `shared/src/live.ts` (A1a); `functions/src/sessions/controlSession.ts`, `formTeams.ts`, `functions/src/responses/moderateResponse.ts` (no cambian: reconstruyen el estado desde `{ ...session.state }`); `tests/integration/helpers.ts`; `examples/presentacion-demo.json` (fixture de varias de estas pruebas; **C1 lo cambia después**: ver pasos 1 y 4); prototipo `.superpowers/e4/design/tmp-interactivity/` (más antiguo que la spec: `EFFECT_MAX_AGE_MS` distinto; **no copiar valores de ahí**).

**Interfaces:**
- Consume: `GEEKY_SLIDE_ACTIONS`, `GEEKY_SAY_MAX`, `type GeekySlideAction`, `type SlideGeeky` de `shared/src/geeky.ts` (Tarea 0); `CHEER_MIN_SECONDS`, `CHEER_MAX_SECONDS` de `shared/src/live.ts` (A1a).
- Produce (todo exportado desde `@geek-slides/shared`):
  - `shared/src/session/types.ts`: `interface CheerState { id: number; endsAtMs: number; totalSec: number }`, `interface EffectState { id: number; kind: "confetti"; atMs: number }`; `SessionState` gana `reactionsEnabled: boolean`, `cheer: CheerState | null`, `effect: EffectState | null` (iniciales `true`, `null`, `null`).
  - `commandSchema` gana `setReactions { enabled: boolean }`, `startCheer { seconds: int 5..30 }`, `stopCheer`, `clearCheer`, `celebrate` (todos `z.strictObject`).
  - `PublicState` gana `reactionsEnabled: boolean; cheer: CheerState | null; effect: EffectState | null` y `slide.geeky: { action: GeekySlideAction; say: string | null } | null`.
  - `Slide` gana `geeky?: SlideGeeky`; `parsePresentation` acepta y valida `slides[i].geeky`.

**Pasos:**

- [ ] **Paso 1: pruebas unitarias de `shared` que fallan** (`session.test.ts`, con `live` = estado tras `start` en `t`, revisión `r`):

```ts
test("estado inicial: reacciones encendidas, sin aplausómetro ni efecto", () => {
  expect(initialSessionState(false, false)).toMatchObject({ reactionsEnabled: true, cheer: null, effect: null });
});
test("setReactions vale en lobby y en vivo; repetir el valor se acepta", () => { /* lobby: ok, reactionsEnabled false, revision 1; repetir false: ok, revision 2 */ });
test("startCheer fija id, fin y total; sustituye al anterior", () => {
  // now = 5_000, seconds 10 → cheer { id: r + 1, endsAtMs: 15_000, totalSec: 10 }, recomputeResults false, recomputeScoreboard false
  // otro startCheer 20 en now = 6_000 → { id: r + 2, endsAtMs: 26_000, totalSec: 20 }
});
test("startCheer: 4 y 31 no pasan el esquema; 5, 30 sí; 10.5 no", () => { /* commandSchema.safeParse */ });
test("startCheer en lobby → «La sesión no ha iniciado»; con actividad abierta → «Cierra la actividad antes de lanzar el aplausómetro»; con actividad cerrada pasa", () => {});
test("stopCheer en curso deja endsAtMs = now y conserva id y totalSec", () => {});
test("stopCheer sobre uno vencido se acepta sin cambio de cheer y sube la revisión", () => {});
test("stopCheer y clearCheer sin aplausómetro → «No hay un aplausómetro en pantalla»; en lobby → «La sesión no ha iniciado»", () => {});
test("clearCheer lo quita", () => {});
test("navigate, openActivity y end ponen cheer en null", () => {});
test("celebrate: effect { id: revision + 1, kind: \"confetti\", atMs: now }; dos seguidos dan ids crecientes; en lobby falla", () => {});
test("effect sobrevive a navigate, openActivity y end", () => {});
test("buildPublicState copia reactionsEnabled, cheer y effect", () => {});
test("slide.geeky: null sin campo; { action, say: null } solo con acción; { action, say } con frase", () => {});
```
  Y actualizar las dos aserciones existentes de `session.test.ts:116` y `:120-125` con `geeky: null` en el objeto esperado. En `presentation.test.ts`:

```ts
it("geeky ausente, solo action y con say son válidos; vale en cualquier slide", () => {});
it("geeky.say: 90 unidades pasa y 91 falla con «no puede superar 90 caracteres»", () => {});
it("geeky.say en blanco → «no puede estar en blanco»; con salto de línea, tabulador o U+2028 → «debe ser una sola línea, sin caracteres de control»", () => {});
it("geeky.action desconocida → issue en slides[0].geeky.action con «acción de Geeky desconocida»", () => {});
it("geeky con una llave de más es inválido", () => {});
it("los 38 ids de GEEKY_SLIDE_ACTIONS son válidos", () => {});
```
  **Ninguna aserción de esta tarea puede depender de que un slide de `examples/presentacion-demo.json` no tenga `geeky`:** C1 se lo añade a `slide-01` más adelante y no puede editar estas pruebas. El caso «`geeky: null` sin campo» usa `slide-02` o un slide construido dentro de la prueba; lo mismo vale para el paso 4.
- [ ] **Paso 2: implementar `shared`.** `types.ts`: interfaces y tres campos. `commands.ts`: cinco miembros del esquema con `CHEER_MIN_SECONDS` / `CHEER_MAX_SECONDS`; añadir `cmd.command !== "setReactions"` a la puerta de `lobby` (línea 71); `enterSlide` devuelve además `cheer: null`; `openActivity` y `end` añaden `cheer: null` a su parche; cinco `case` nuevos con los mensajes exactos de la tabla de 10.1 (`recomputeResults` y `recomputeScoreboard` en `false`). `public-state.ts`: tres campos tal cual y `slide.geeky` según 9.9. `presentation.ts`: `geekySay` y `geeky` en `slideSchema` como en 9.9; `Slide.geeky?: SlideGeeky`. `index.ts`: exportar `type CheerState` y `type EffectState`.
- [ ] **Paso 3: funciones.** `sessionStore.ts`: valores por defecto de la tabla de 10.1 al leer el documento; `deleteSessionData.ts`: `hadLive` con `child("hostId").get()` (ya no lee el subárbol entero).
- [ ] **Paso 4: integración (15.4), pruebas primero.** Añadir a cada archivo los casos de 15.4, uno por frase, con estos valores: `startCheer { seconds: 10 }` → `public/state.cheer` igual al del documento de sesión y al `publicState` devuelto, con `totalSec: 10` y `endsAtMs - Date.now()` entre 9 000 y 10 500; el mismo `requestId` repetido devuelve el mismo `endsAtMs`; `celebrate` dos veces → `effect.id` creciente; sesión antigua: borrar `reactionsEnabled`, `cheer` y `effect` del documento con el SDK de administración y ejecutar `setReactions { enabled: false }` → acierta y el estado público trae `cheer: null`, `effect: null`; `importPresentation` con `geeky: { action: "nope" }` → `INVALID_ARGUMENT` cuyo mensaje contiene `slides[0].geeky.action: acción de Geeky desconocida`; `sessions.test.ts`: sesión nueva publica `reactionsEnabled: true, cheer: null, effect: null`; `retention.test.ts`: sembrar `reactions/alice`, `status/alice`, `claps/alice` y comprobar que `liveSessions/{sid}` queda vacío. Ninguna aserción nueva compara `slide.geeky` del primer slide de la demo con `null` (nota del paso 1).
- [ ] **Paso 5: fixtures de las pruebas de página (solo datos; ninguna aserción nueva).** Añadir `reactionsEnabled: true, cheer: null, effect: null` a los literales tipados `PublicState` de `ParticipantPage.test.tsx:38-58`, `ProjectorPage.test.tsx:54`, `ControlPage.test.tsx:83-103` y `usePublicState.test.ts:21-41`; `geeky: null` en los `slide` literales de `ParticipantPage.test.tsx:135,168,177,275` y `ProjectorPage.test.tsx:334`; en las pruebas «estado público antiguo» (`ParticipantPage.test.tsx:186-191`, `ProjectorPage.test.tsx:224-225`) borrar también `reactionsEnabled`, `cheer` y `effect`.
- [ ] **Paso 6: verificación.**

```bash
npx vitest run --config vitest.config.ts tests/unit/shared tests/unit/functions tests/unit/web/ParticipantPage.test.tsx tests/unit/web/ProjectorPage.test.tsx tests/unit/web/ControlPage.test.tsx tests/unit/web/usePublicState.test.ts
npx tsc --noEmit -p tsconfig.json 2>&1 | grep -E "^(shared/|tests/(integration|unit/(shared|functions))/|tests/unit/web/(ParticipantPage|ProjectorPage|ControlPage|usePublicState)\.test)"
npx tsc --noEmit -p functions/tsconfig.json
npx firebase emulators:exec --project demo-geek-slides --only auth,firestore,database,storage "npx vitest run --config vitest.emulator.config.ts"
```
  Esperado: verde; los dos `tsc` sin líneas (el segundo, sin filtro: nadie más toca `functions/`); `test:emu` completo en verde (reglas incluidas). Las tres pruebas de página importan `palette.ts` y `teamColors.ts`, que A2a puede estar editando: si fallan por eso, regla 3 («rojo ajeno»).

**Hecho cuando:** todo lo anterior en verde; `git diff --stat` (solo lectura) no toca `controlSession.ts`, `formTeams.ts`, `moderateResponse.ts`, `createSession.ts`, `importPresentation.ts`, `firestore.rules`, `storage.rules` ni índices.
**Commit sugerido:** `feat: Aplausómetro, Celebrar e interruptor de reacciones en estado y comandos; campo geeky por slide`.

---

### Tarea A2a: Tokens, tema y movimiento CSS

**Ola:** A · **Depende de:** 0 · **Emuladores:** no
**Secciones de la spec:** 7 (regla del sistema), 7.1, 7.2, 7.3, 7.4, 7.5 (filas Tablero y Pozos), 7.8, 7.10 (puntos 1–5, como referencia de nombres), 8.1, 8.2, 8.3 (último párrafo: interruptor global), 8.4 (clase de la mecha), 9.4 (párrafo «CSS global») y tabla de tamaños, 9.6 (filas Posición, Sin salto, Ancho y tipo), 15.1 (fila `WordCloud.test.tsx`), 15.2 (fila `themeContrast.test.ts`), 17 (riesgos 6 y 10), Anexo A, Anexo D.
**Archivos propios:**
- Modificar: `src/styles/theme.css`, `src/styles/index.css`, `src/interactions/charts/palette.ts`, `src/lib/teamColors.ts`
- Pruebas: crear `tests/unit/web/themeCss.test.ts`, `tests/unit/web/themeContrast.test.ts`; modificar `tests/unit/web/teamColors.test.ts`, `tests/unit/web/WordCloud.test.tsx` (solo las líneas 74–75)
- Crear: `tests/unit/web/theme-scan-pending/A2b.txt`, `B1a.txt`, `B1b.txt`, `B2.txt`, `B3a.txt`, `B3b.txt`, `B4a.txt`, `B4b.txt`

**Solo lectura que necesita:** `.superpowers/e4/design/final/tokens.mjs`, `contrast.mjs`, `color.mjs` (fuente de los pares del Anexo A), `mock.html`; `node_modules/@tailwindcss/node` (se usa desde la prueba); todo `src/` (para generar las listas de pendientes).

**Interfaces:**
- Consume: nada de otras tareas.
- Produce (nombres que el resto del plan usa tal cual):
  - **Colores** (`bg-*`, `text-*`, `border-*`, `outline-*`, `fill-*`, `stroke-*`): `ink`, `canvas`, `surface`, `surface-2`, `well`, `edge`, `line`, `line-strong`, `fg`, `muted`, `inverse`, `on-inverse`, `primary`, `on-primary`, `primary-fg`, `secondary`, `on-secondary`, `secondary-fg`, `accent`, `on-accent`, `accent-fg`, `danger`, `on-danger`, `danger-fg`, `success`, `on-success`, `success-fg`, `warning`, `on-warning`, `warning-fg`, `sky`, `on-sky`, `pink`, `on-pink`, `focus`, `geeky`, `chart-1` … `chart-8`. Valores por defecto = herramienta; `.theme-dark` redefine **todos** (también los constantes) con la columna «Escenario».
  - **En `@theme`:** `--font-display`, `--font-sans`, `--radius-key` / `-card` / `-sticker` (`rounded-key`…), las cinco curvas (`ease-standard`, `ease-responsive`, `ease-enter`, `ease-exit`, `ease-spring`), `--animate-rise`, `-drop-in`, `-stamp`, `-tick`, `-pop`, `-word-in` (`animate-rise`…) y, decisión del plan, `--animate-fuse: fuse 1s linear both` con `@keyframes fuse { to { transform: scaleX(0); } }` (la duración y el retraso los pone `TimerFuse` en línea).
  - **En `@theme inline`:** `--shadow-key`, `--shadow-key-sm`, `--shadow-sticker` (`shadow-key`, `shadow-key-sm`, `shadow-sticker`).
  - **En `:root`:** `--duration-instant|fast|base|slow|epic`, `--stagger`, `--stroke`, `--stroke-quiet`, `--drop`, `--drop-sm`, `--geeky-sm|md|lg|xl|stage|mark`, `--reaction-lane`, `--font-emoji`, `--pattern-stripes`; `--pattern-pegboard` en `:root, .theme-dark`. Uso: `duration-(--duration-base)`, `border-(length:--stroke)`, `size-(--geeky-lg)`, `[font-family:var(--font-emoji)]`, `[background-image:var(--pattern-stripes)]`.
  - **`.projector-root`** (clase que B2 pone en sus contenedores `fixed inset-0`): redefine `--stroke`, `--stroke-quiet`, `--drop`, `--drop-sm`, `--radius-key`, `--radius-card` con los valores de proyector de 7.2, el patrón del tablero a `2.2px / 3px` en rejilla de 44 px, y el globo de Geeky (`.projector-root .geeky-balloon`) a `clamp(1.5rem, 2.1vw, 2.75rem)`; `max-inline-size: 24ch` **solo** en `.projector-root .geeky-balloon--end` (sala de espera) y `max-inline-size: 100%` en `.projector-root .geeky-balloon--above` (hueco `stage`: el ancho del margen, spec 7.2).
  - **Utilidades:** `numerals` (gana `font-stretch: 88%`), `focus-ring`, y `stagger` (`animation-delay: calc(min(var(--i, 0), 4) * var(--stagger))`; se usa como `motion-safe:stagger` con `style={{ "--i": i }}`). Variante `dark-ctx:` sin cambio.
  - **Clases de componente** (`@layer components`): `.board` (fondo `canvas`, `isolation: isolate`, `::before` con `--pattern-pegboard`, `pointer-events: none`, `z-index: -1`) y sus máscaras `.board--top` (banda superior, teléfono), `.board--edges` (bordes, sala de espera del proyector), `.board--left` (banda izquierda, slides); `.geeky`, `.geeky-stage`, `.geeky-still`, `.geeky-live`, `.geeky[data-live] .geeky-still`, `.geeky:has(.geeky-balloon--below|--above)` exactamente como 9.4; `.geeky-balloon-slot` (`flex: 1; min-inline-size: 0`, reservas de 9.6), `.geeky-balloon` (`inverse` / `on-inverse`, radio 18 px, 16 px / 1.3 / 600, `max-inline-size: 26ch`, **`overflow-wrap: anywhere`**, cola = cuadrado girado, `opacity: 0; translate: 0 4px` y visible con `[data-visible="true"]`, transición `motion-safe` de entrada `base` · `enter` y salida `fast` · `exit`), `.geeky-balloon--end`, `--below`, `--above`.
  - **Reglas globales:** `[data-bar]` con `@starting-style { width: 0 }` dentro de `prefers-reduced-motion: no-preference`; interruptor de movimiento reducido con `animation-delay: 0s !important` y `transition-delay: 0s !important`.
  - `src/interactions/charts/palette.ts`: `CATEGORICAL_PALETTE = ["var(--color-chart-1)", …, "var(--color-chart-8)"]`, `seriesColor(i)` (cicla `i % 8`), `NOW_COLOR = "var(--color-chart-1)"`, `BEFORE_COLOR = "var(--color-line-strong)"`, `TEXT_ON_DARK_PALETTE` (los 8), `textColorOnDark(i)`. Sin hex ni `color-mix`.
  - `src/lib/teamColors.ts`: los ocho `{ bg, fg }` de 7.3 (`fg` siempre `#1f0d2e`); misma firma `teamColor(index): TeamColor`, sigue ciclando.
  - `src/styles/index.css` importa `@fontsource-variable/bricolage-grotesque/wdth.css` (misma familia `Bricolage Grotesque Variable`, `font-stretch: 75% 100%`).
  - `tests/unit/web/themeContrast.test.ts` exporta nada; el barrido que contiene omite las rutas de `tests/unit/web/theme-scan-pending/*.txt` (una ruta relativa al repo por línea); una carpeta vacía o inexistente cuenta como «sin pendientes» (`existsSync` antes de `readdirSync`).

**Pasos:**

- [ ] **Paso 1: prueba de mecánica de Tailwind 4 (riesgo 6), antes de escribir el tema.** `tests/unit/web/themeCss.test.ts` (entorno node) tiene dos partes. **(a) Sonda**, que debe pasar ya con el tema viejo: un `describe("mecánica de Tailwind 4")` que compila una cadena CSS mínima escrita en la propia prueba (un `@theme` con `--color-edge`, `--color-focus`, `--ease-enter`, `--radius-key` y `--animate-rise` con su `@keyframes`; un `@theme inline` con `--shadow-key: 0 var(--drop) 0 var(--color-edge)` y `--shadow-sticker: 0 0 0 2px var(--color-edge), 2px 5px 0 2px var(--color-edge)`; `:root` con `--drop`, `--duration-base`, `--stroke`, `--geeky-lg`; `@utility focus-ring`; el `@custom-variant dark-ctx`; y el bloque `[data-bar] { @starting-style { width: 0 } }` dentro de `prefers-reduced-motion: no-preference`) y hace sobre ella las cuatro primeras aserciones de abajo. Al planificar, esta sonda se compiló con Tailwind 4.3.5 y las cuatro aserciones pasan tal como están escritas abajo: `shadow-key` sale literal y **`shadow-sticker` sale con el color envuelto** (`var(--tw-shadow-color, var(--color-edge))`: Tailwind lo hace con las sombras de más de una capa y el color sigue resolviéndose en el elemento). Si en la ejecución no es así, se resuelve aquí, antes de tocar `theme.css`. **(b) Tema real**, que falla hasta el paso 3: las mismas aserciones y el resto, sobre `src/styles/theme.css`. Arnés común:

```ts
const require = createRequire(resolve("package.json"));
const { compile } = await import(require.resolve("@tailwindcss/node"));
const theme = readFileSync("src/styles/theme.css", "utf8");
const compiler = await compile(`@import "tailwindcss";\n${theme}`, { base: resolve("src/styles"), onDependency() {} });
const css: string = compiler.build(["shadow-key", "shadow-key-sm", "shadow-sticker", "focus-visible:focus-ring", "has-[:focus-visible]:focus-ring",
  "duration-(--duration-slow)", "border-(length:--stroke)", "size-(--geeky-lg)", "rounded-key", "rounded-card", "rounded-sticker", "ease-enter", "ease-spring",
  "motion-safe:animate-rise", "motion-safe:animate-drop-in", "motion-safe:animate-stamp", "motion-safe:animate-tick", "motion-safe:animate-pop", "motion-safe:animate-fuse",
  "motion-safe:stagger", "numerals", "bg-canvas", "bg-well", "text-on-primary", "border-line-strong", "text-geeky", "bg-chart-8", "dark-ctx:text-fg"]);
const rule = (selector: RegExp) => css.match(new RegExp(selector.source + "\\s*\\{[^}]*\\}"))?.[0] ?? "";   // selector exacto: `.shadow-key` no casa con `.shadow-key-sm`

it("las sombras compuestas se resuelven en el elemento (@theme inline)", () => {
  expect(rule(/\.shadow-key/)).toContain("0 var(--drop) 0 var(--color-edge)");
  expect(rule(/\.shadow-sticker/)).toMatch(/2px 5px 0 2px var\(--tw-shadow-color, var\(--color-edge\)\)/);   // color envuelto por Tailwind; no existe forma de declararlo que lo evite
});
it("focus-ring es un contorno real y admite variantes", () => {
  expect(rule(/\.focus-visible\\:focus-ring:focus-visible/)).toMatch(/outline: 3px solid var\(--color-focus\);\s*outline-offset: 3px/);
  expect(css).toContain(".has-\\[\\:focus-visible\\]\\:focus-ring:has(");
});
it("las utilidades con variable generan lo esperado", () => {
  expect(rule(/\.duration-\\\(--duration-slow\\\)/)).toContain("transition-duration: var(--duration-slow)");
  expect(rule(/\.border-\\\(length\\:--stroke\\\)/)).toContain("border-width: var(--stroke)");
  expect(rule(/\.size-\\\(--geeky-lg\\\)/)).toMatch(/width: var\(--geeky-lg\);\s*height: var\(--geeky-lg\)/);
  expect(css).toContain("animation-delay: calc(min(var(--i, 0), 4) * var(--stagger))");
});
it("keyframes y @starting-style existen", () => {
  for (const name of ["rise", "drop-in", "stamp", "tick", "pop", "word-in", "fuse"]) expect(css).toContain(`@keyframes ${name}`);
  expect(css).toMatch(/prefers-reduced-motion: no-preference[^}]*\{[^}]*@starting-style\s*\{\s*\[data-bar\]\s*\{\s*width: 0/);
});
it("valores de :root, proyector e interruptor", () => {
  for (const d of ["--duration-instant: 100ms", "--duration-fast: 150ms", "--duration-base: 240ms", "--duration-slow: 420ms", "--duration-epic: 900ms", "--stagger: 100ms",
    "--stroke: 0.1875rem", "--stroke-quiet: 0.125rem", "--drop: 0.375rem", "--drop-sm: 0.25rem",
    "--geeky-sm: 4.5rem", "--geeky-md: 6rem", "--geeky-lg: 9rem", "--geeky-xl: 11rem", "--geeky-stage: 16rem", "--geeky-mark: 1.5rem",
    "--reaction-lane: clamp(4.5rem, 6vw, 7.5rem)"]) expect(theme).toContain(d);
  const projector = Object.fromEntries([...(theme.match(/\.projector-root\s*\{([^}]*)\}/)?.[1] ?? "").matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]));
  expect(projector).toMatchObject({ "--stroke": "0.3125rem", "--stroke-quiet": "0.1875rem", "--drop": "0.75rem", "--drop-sm": "0.5rem", "--radius-key": "1.625rem", "--radius-card": "2.5rem" });   // mapa propiedad → valor: no depende del orden ni del formato
  expect(theme).toMatch(/:root,\s*\.theme-dark\s*\{[^}]*--pattern-pegboard:/);
  expect(theme).toMatch(/animation-delay: 0s !important;[\s\S]*transition-delay: 0s !important/);
  expect(theme).toMatch(/--animate-pop: pop 1s var\(--ease-responsive\) 10/);
});
it("todo color del tema claro se redefine en el escenario", () => { /* nombres --color-* de @theme ⊆ nombres --color-* del bloque .theme-dark */ });
it("lo que lee el plugin del splash existe con su formato", () => { /* en .theme-dark: --color-canvas #1f0d2e, --color-geeky #b79cff, --color-fg #fff6e9 */ });
it("clases de Geeky y del tablero", () => {
  for (const c of [".geeky-stage", ".geeky-still", ".geeky-live", ".geeky[data-live] .geeky-still", ".geeky-balloon-slot", ".geeky-balloon--end", ".geeky-balloon--below", ".geeky-balloon--above", ".board--top", ".board--edges", ".board--left"]) expect(theme).toContain(c);
  expect(theme).toMatch(/\.geeky\s*\{[^}]*display: inline-flex/);
  expect(theme).toMatch(/\.board\s*\{[^}]*isolation: isolate/);
  expect(theme).toMatch(/\.geeky-balloon\s*\{[^}]*overflow-wrap: anywhere/);   // Review Focus 2
});
```
  Si alguna mecánica no compila como se espera (por ejemplo, `shadow-key` sale como `var(--shadow-key)`), **no se sigue con el tema**: se ajusta la declaración hasta que la aserción pase y se anota en el informe qué forma quedó.
- [ ] **Paso 2: `tests/unit/web/themeContrast.test.ts` (falla).** Cuatro bloques:
  1. **Valores exactos.** Lee `@theme` (herramienta) y `.theme-dark` (escenario) de `theme.css` y compara contra dos objetos `TOOL` y `STAGE` transcritos de las tablas 7.1 y 7.3 (36 colores + `chart-1..8` por contexto; por ejemplo `STAGE.canvas === "#1f0d2e"`, `TOOL.primary === "#ef4c0f"`, `STAGE["chart-5"] === "#b6e63a"`, `TOOL["chart-8"] === "#04856f"`), y `teamColor(0..7)` contra la tabla de equipos (`#ff7a4d`, `#ffd23f`, `#4be3ae`, `#3fd0ff`, `#b6e63a`, `#b79cff`, `#ff8fc0`, `#7da2ff`; `fg` `#1f0d2e`).
  2. **Pares del Anexo A.** Portar la generación de pares de `.superpowers/e4/design/final/contrast.mjs` (si la carpeta no existe, reconstruirla de las tablas del Anexo A) leyendo los valores de `theme.css` y `teamColors.ts`: `expect(checked).toBe(262); expect(failures).toEqual([]);` y los pares justos con `toBeCloseTo(x, 2)`: herramienta `on-success`/`success` 4.56, blanco/`chart-8` 4.58, blanco/`chart-5` 4.67, `primary-fg`/`surface-2` 4.74; escenario `primary-fg`/`surface-2` 4.94, `line-strong`/`surface-2` 3.25.
  3. **Paleta.** `CATEGORICAL_PALETTE` es exactamente las ocho `var(--color-chart-N)`; `seriesColor(8) === seriesColor(0)`; `TEXT_ON_DARK_PALETTE.length === 8`; `NOW_COLOR` y `BEFORE_COLOR` con los valores de «Produce».
  4. **Barrido de `src/**/*.{ts,tsx,css}`** (menos las rutas de las listas de pendientes; carpeta vacía o inexistente = ninguna): falla con la lista `archivo:línea` de cada coincidencia de: hex `/#[0-9a-fA-F]{3,8}\b/` fuera de `src/styles/theme.css`, `src/lib/teamColors.ts`, `src/components/geeky/prepareGeekySvg.ts`, `src/build/geekySplash.ts`, `src/components/brand/prepareLogoSvg.ts`, `src/components/brand/BrandLogo.tsx` (los dos exentos por la spec 7.9), `src/assets/**`; `/\b(?:slate|amber|red|emerald|violet|indigo)-\d{2,3}\b/`; `/\b(?:bg|ring|text|border)-white\b/` fuera de `src/components/QrCode.tsx`; `/\b(?:duration|delay)-\d+\b/`; y, extensión del plan con base en 7.8, 8.1 y 14.7: `ring-secondary`, `focus-visible:outline-none`, `animate-pulse`, `backdrop-blur`.
- [ ] **Paso 3: `theme.css`** siguiendo el esqueleto del Anexo D, con todos los valores de 7.1–7.3 y 8.1–8.2 y los nombres de «Produce». `index.css`: cambiar el import de Bricolage a `…/wdth.css`.
- [ ] **Paso 4: `palette.ts` y `teamColors.ts`**; en `teamColors.test.ts` añadir `it("los ocho colores son los de la spec 7.3", …)` con los ocho hex en orden (las aserciones existentes no cambian); en `WordCloud.test.tsx:74-75` dejar `expect(TEXT_ON_DARK_PALETTE.length).toBe(8)` y quitar la aserción del literal `var(--color-secondary, #7c5cff)`.
- [ ] **Paso 5: listas de pendientes.** Ejecutar el barrido del paso 2 sin listas y escribir cada ruta con coincidencias en el archivo de su **dueño final** según «Propiedad de archivos»: `A2b.txt` (`src/components/Button.tsx`, `Countdown.tsx`, `ErrorBanner.tsx`, `QrCode.tsx`, `src/features/projector/Scoreboard.tsx`…); `B1a.txt` (`JoinPage.tsx`, `TeamBadge.tsx`, `PhoneLinks.tsx`); `B1b.txt` (`ParticipantPage.tsx`, `SlideCard.tsx`); `B2.txt` (lo demás de `src/features/projector/`, incluido `projector.css`); `B3a.txt` (lo de `src/features/presenter/`); `B3b.txt` (`src/components/Layout.tsx`, `src/pages/pages.tsx` y lo de `presentations`, `reports`, `auth` y `sessions`); `B4a.txt` (los `MobileInput.tsx`, `pin/Plane.tsx`, `registry.tsx`); `B4b.txt` (los componentes de resultados y `charts/Donut.tsx`, `Histogram.tsx`). Los ocho archivos se crean aunque alguno quede vacío. Ningún archivo cuyo dueño final sea 0, A2a, A3a, A3b, A3c, A4a o A4b puede aparecer en una lista (`Layout.tsx` va en `B3b.txt`: su dueño final es B3b); si el barrido marca un archivo que A3a está escribiendo a la vez (`src/components/geeky/*`), es rojo ajeno (regla 3) y no se lista. Con las listas, el bloque 4 pasa.
- [ ] **Paso 6: verificación.**

```bash
npx vitest run --config vitest.config.ts tests/unit/web/themeCss.test.ts tests/unit/web/themeContrast.test.ts tests/unit/web/teamColors.test.ts tests/unit/web/WordCloud.test.tsx tests/unit/web/Donut.test.tsx tests/unit/web/ScaleResults.test.tsx tests/unit/web/ResultsBars.test.tsx
npx tsc --noEmit -p tsconfig.json 2>&1 | grep -E "^(src/(styles|lib/teamColors|interactions/charts/palette)|tests/unit/web/(themeCss|themeContrast|teamColors|WordCloud)\.test)"
```
  Esperado: verde y sin líneas.

**Hecho cuando:** las pruebas pasan; `grep -c '#' src/interactions/charts/palette.ts` = 0; el informe lista las rutas de cada archivo de pendientes. **Comprobación visual del coordinador** (servidor de Vite, sin sesión): `/join` a 390 × 844 → fondo ciruela `#1f0d2e` con texto crema; `/` a 1280 × 800 → fondo de página claro, texto tinta; en ambos, títulos en Bricolage y texto en Atkinson (ninguna caída a serif) y ninguna regla CSS rota en consola.
**Commit sugerido:** `feat: tokens del sistema «Tablero», movimiento con nombre y paletas de gráficas y equipos`.

---

### Tarea A3a: Geeky: cuerpo, controlador y guardas de movimiento

**Ola:** A · **Depende de:** 0 · **Emuladores:** no
**Secciones de la spec:** 9 (reglas 1–6), 9.1 (último punto: frontera del chunk), 9.2 (solo el párrafo de `prepareGeekySvg`), 9.3, 9.4 completa, 9.5 completa, 9.6 completa, 9.8 (solo el punto «`seq` sube cuando se cancela…»), 9.9 (tabla del catálogo web y párrafo de acciones excluidas), 8.3 (`src/lib/motion.ts`), 10.8 (vibración), 13 (puntos «Objetivos táctiles», «Movimiento» y «Teclado»), 14 (reglas 1–5 y 11), 15 (primer párrafo), 15.2 (filas `Geeky.test.tsx`, `geekyController.test.ts`, `prepareGeekySvg.test.ts`, `geekyActions.*`, `motion.test.ts`, `haptics.test.ts`), 17 (riesgos 3, 4).
**Archivos propios:**
- Crear: `src/lib/motion.ts`, `src/lib/haptics.ts`, `src/components/geeky/catalog.ts`, `timing.ts`, `prepareGeekySvg.ts`, `geekyLive.ts`, `loadGeekyLive.ts`, `GeekyStill.tsx`, `GeekyBalloon.tsx`, `controller.ts`, `Geeky.tsx`, `src/lib/geeky/lines.ts` (**solo** `clipLine`; A3b añade el banco)
- Pruebas: `tests/unit/web/motion.test.ts`, `haptics.test.ts`, `prepareGeekySvg.test.ts`, `geekyActions.test.ts`, `geekyActions.dom.test.ts`, `geekyController.test.ts`, `Geeky.test.tsx`

**Solo lectura que necesita:** prototipos en `.superpowers/e4/design/tmp/ts/src/` (compilan con el TS del repo). **Diferencias conocidas respecto a la spec, que manda:** `loopBudgetMs` 5000 (no 8000); ventana de ambiente 60 000 (no 180 000); `GEEKY_TIMING` completo de 9.5; `GeekyActionMeta` con `reducedStill`; el envoltorio es dueño de los toques (actor con `interactive: false`, sin `actor.on("poke")`); `onPoke(count, total)`; una sola clase de color `text-geeky`; el efecto de montaje depende de `[size]`; saneo del `idPrefix` dentro de `prepareGeekySvg`. Paquete real en `node_modules/@guategeeks/geeky` (`src/live/actor.mjs`, `types/index.d.mts`). `tests/unit/helpers/domShims.ts`.

**Interfaces:**
- Consume: clases CSS de A2a por nombre (`geeky`, `geeky-stage`, `geeky-still`, `geeky-live`, `geeky-balloon-slot`, `geeky-balloon`, `geeky-balloon--end|below|above`, `text-geeky`, `size-(--geeky-sm|md|lg|xl|stage)`, `focus-visible:focus-ring`); nada que importar de otra tarea.
- Produce:

```ts
// src/lib/motion.ts
export type MotionToken = "instant" | "fast" | "base" | "slow" | "epic";
export function prefersReducedMotion(): boolean;       // window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false
export function motionMs(token: MotionToken): number;  // lee --duration-* de document.documentElement una vez; respaldo 100/150/240/420/900
export function canAnimate(el: Element): boolean;      // typeof el.animate === "function"
// src/lib/haptics.ts
export function buzz(kind: "sent" | "timeUp"): void;   // vibrate(20) | vibrate([40, 60, 40]); nada con movimiento reducido; nunca lanza
// src/lib/geeky/lines.ts
export function clipLine(text: string, max?: number /* 90 */): string;
// src/components/geeky/catalog.ts  — firmas de la spec 9.4
export type GeekyActionMeta; export const GEEKY_ACTIONS; export type GeekyActionId; export type GeekyMood; export const GEEKY_MOODS;
export type GeekySize; export const GEEKY_SIZES; export function fitAction(action, size, fallback?): GeekyActionId; export function toGeekyAction(id: string): GeekyActionId | null;
// src/components/geeky/timing.ts
export const GEEKY_TIMING; export function balloonMs(text: string): number;   // min(9000, 2600 + 55 × caracteres)
// src/components/geeky/prepareGeekySvg.ts
export function prepareGeekySvg(raw: string, options: { idPrefix: string; zoom?: number; tight?: boolean }): string;
// src/components/geeky/geekyLive.ts  — frontera del chunk diferido (dos líneas)
export { createGeekyLive } from "@guategeeks/geeky";
export type { GeekyActor, GeekyLiveOptions } from "@guategeeks/geeky";
// src/components/geeky/loadGeekyLive.ts
export function loadGeekyLive(): Promise<typeof import("./geekyLive")>;   // memorizado; un rechazo borra la memoria
export function isGeekyLiveLoaded(): boolean;
// src/components/geeky/controller.ts — GeekyActorLike, ControllerEnv, PlayCue, class GeekyController (spec 9.5, tal cual)
// src/components/geeky/GeekyStill.tsx, GeekyBalloon.tsx, Geeky.tsx — GeekyStill, GeekyBalloon, GeekyProps, Geeky (spec 9.4 y 9.6, tal cual)
```
  - DOM de `<Geeky>`: raíz `span.geeky.text-geeky[data-geeky][data-size][data-action][data-mood]` (más `pointer-events-none` si no es interactivo; `data-live` y `data-awake` imperativos); `span.geeky-stage` con el rol; `span.geeky-still[data-geeky-still][aria-hidden]`; `span.geeky-live`; `span.geeky-balloon-slot > span.geeky-balloon[data-geeky-balloon][data-visible]`. `data-action` es la acción ya pasada por `fitAction`.

**Pasos:**

- [ ] **Paso 1: `motion.test.ts` y `haptics.test.ts` (fallan), luego `motion.ts` y `haptics.ts`.** Los dos archivos de prueba empiezan con `// @vitest-environment jsdom` (regla 6: usan `window`, `document` y `domShims`).

```ts
it("sin matchMedia el movimiento está permitido", () => expect(prefersReducedMotion()).toBe(false));
it("con la preferencia activa devuelve true", () => { /* installMatchMedia({ [REDUCED_MOTION_QUERY]: true }) */ });
it("motionMs usa 100/150/240/420/900 si el tema no está cargado y lee --duration-* si lo está", () => { /* vi.resetModules(); documentElement.style.setProperty("--duration-base", "300ms") → motionMs("base") === 300 */ });
it("canAnimate es falso en jsdom y verdadero con Element.animate", () => {});
it("buzz('sent') vibra 20 ms y buzz('timeUp') [40, 60, 40]", () => {});
it("buzz no hace nada con movimiento reducido, sin navigator.vibrate ni si vibrate lanza", () => {});   // Review Focus 3
```
- [ ] **Paso 2: `geekyActions.test.ts` (node, motor real; falla), luego `catalog.ts` y `timing.ts`.**

```ts
import { ACTIONS } from "@guategeeks/geeky/actions";
import { EXPRESSIONS } from "@guategeeks/geeky/brain";
it("41 acciones, cada una existe en el motor con la misma duración y bucle y sin hold", () => {
  expect(Object.keys(GEEKY_ACTIONS)).toHaveLength(41);
  for (const [id, meta] of Object.entries(GEEKY_ACTIONS)) {
    expect(Math.round(ACTIONS[id].dur * 1000), id).toBe(meta.ms);
    expect(Boolean(ACTIONS[id].loop), id).toBe(meta.loop);
    expect(ACTIONS[id].hold, id).toBeFalsy();
  }
});
it("los 38 ids por slide están en el catálogo web y en el motor; los 8 ánimos están en EXPRESSIONS", () => {});
it("solo tech-* y gg-* piden tamaño grande; solo jumping lleva reducedStill: false; los bucles son los ocho de 9.5 más idle", () => {});
it("fitAction baja la utilería bajo lg", () => { /* ("tech-connect","md") → "nod"; ("tech-connect","stage") → igual; ("celebrate","sm") → igual; ("gg-mentor","sm","giggle") → "giggle" */ });
it("toGeekyAction solo acepta llaves propias", () => { /* "nod" → "nod"; "nope", "toString", "constructor" → null */ });
it("GEEKY_SIZES y GEEKY_TIMING son los de la spec", () => { /* sm { zoom: 1.3, rank: 0 } … ; toEqual del objeto completo de 9.5 */ });
it("balloonMs: 2600 vacío, 5515 con 53 caracteres, tope 9000", () => {});
```
- [ ] **Paso 3: `prepareGeekySvg.test.ts` (sobre el archivo real del paquete; falla), luego `prepareGeekySvg.ts` y `GeekyStill.tsx`.** Casos: un `<svg`, `aria-hidden="true"`, sin `role=`, 0 `#34314f` y 11 `currentColor`; `viewBox="-32 -32 64 64"` (zoom 1), `viewBox="-24.615 -24.615 49.231 49.231"` (zoom 1.3), `viewBox="-23.5 -13.5 47 27"` (`tight`); todo `id` y todo `url(#…)` empiezan por el prefijo; con `idPrefix: "«r1»:"` ningún `id` ni `url(#…)` contiene `:`, `«` ni `»`; lanza con `<script>`, con dos `<svg>` y sin el color de la montura.
- [ ] **Paso 4: `geekyController.test.ts` (actor falso que registra llamadas, `ControllerEnv` con reloj y temporizadores manuales; falla), luego `controller.ts`.**

```ts
it("reposo = pause y setReducedMotion(true); despertar = setReducedMotion(false), resume, play(id, { restart: true })", () => {});
it("acción única: asienta 600 ms después de 'end'; sin 'end', a duración + 1500 ms", () => {});
it("bucle: stop exactamente a los 5000 ms (thinking: 2 × 4000 → tope 5000; running: 2 × 3000 → tope 5000), luego 600 ms y asienta", () => {});
it("gg-mentor se reproduce con setSpeed(1.2) y el reposo devuelve setSpeed(1)", () => {});
it("asentar reintenta cada 120 ms hasta 8 veces si quedan partículas o hay parpadeo, y reposa dentro de un parpadeo (blinkNow, 70 ms)", () => {});
it("una señal con now - at > ttlMs no suena", () => {});
it("no visible: la acción única se descarta; un bucle se retoma solo si le queda ≥ 1000 ms de tope", () => {});
it("movimiento reducido: nunca resume; pinta la pose y reposa a min(duración, 2400) ms; jumping va directo al reposo; then se ignora", () => {});
it("ambiente calm: parpadeo cada 4–7 s y gesto cada 12–20 s dentro de 60 s; después, cero temporizadores pendientes", () => {});
it("poke despierta 700 ms y asienta; con movimiento reducido no despierta", () => {});
it("perform con action idle estando despierto mezcla de vuelta y asienta; setMood en reposo repinta el ánimo sin despertar (ni resume ni play de otra acción)", () => {});
it("play que lanza o rechaza no rompe; dispose destruye el actor una vez y es idempotente", () => {});
```
- [ ] **Paso 5: `Geeky.test.tsx` (jsdom; `vi.mock("../../../src/components/geeky/loadGeekyLive")` con un actor falso cuyo `play` devuelve una promesa que nunca se resuelve; `installIntersectionObserver` e `installMatchMedia` por prueba; temporizadores falsos donde haya tiempos).**

```ts
it("antes de verse: sin actor, SVG estático aria-hidden y sin <img>", () => {});
it("tras verse: un actor con las opciones de 9.4 y data-live", () => { /* createGeekyLive llamado con { renderer: "svg", label: null, actionLabels: false, frameColor: "currentColor", shadow: false, zoom: 1, reducedMotion: true, autonomous: false, followPointer: false, reactions: false, dragMode: "none", interactive: false } */ });
it("size sm usa zoom 1.3 y data-action muestra la acción ajustada (tech-connect en md → nod)", () => {});
it("puertas del envoltorio: documento oculto (visibilitychange) o la media query pasando a reduce → setGates({ visible: false, … }) o ({ …, reduced: true }) y reposo inmediato (pause); dentro de .reveal .slides section[data-slide-id] sin la clase present, igual, y al ganarla vuelve a poder despertar", () => {});
it("StrictMode: un solo actor; desmontar llama a destroy una vez", () => {});
it("desmontar antes de resolverse el import: ningún actor", () => {});
it("señal previa al chunk: se reproduce si está fresca y se omite si pasó su ttlMs", () => {});
it("un idle con el mismo playKey conserva la señal guardada; con otro playKey la borra", () => {});
it("decorativo por defecto; label → role=img; interactive → role=button «Saludar a Geeky» con tabIndex 0", () => {});
it("Enter y Espacio llaman a onPoke(count, total); e.repeat se ignora; un clic en cualquier punto de la caja responde antes de que llegue el chunk", () => {});
it("un error tras createGeekyLive destruye el actor, quita data-live y deja el estático", () => {});
it("si el chunk no carga queda el estático, sin rechazo sin manejar, y se reintenta al volver a verse", async () => {   // Review Focus 1
  // loadGeekyLive → Promise.reject(new Error("red")); setIntersecting(true); vaciar microtareas
  // expect(root.hasAttribute("data-live")).toBe(false); expect(root.querySelector("[data-geeky-still] svg")).not.toBeNull();
  // un oyente de "unhandledrejection" en window (y process.on("unhandledRejection")) no recibe nada
  // setIntersecting(false); setIntersecting(true) → loadGeekyLive llamado 2 veces
});
it("sin requestIdleCallback espera 200 ms; con él, lo usa con tope de 1500 ms; si el chunk ya está cargado no espera", () => {});   // Review Focus 3
it("globo: aria-hidden por defecto; con announce dentro de un aria-live no lleva rol y fuera lleva role=status", () => {});
it("globo: una frase de 52 caracteres sigue visible a los 1600 ms y su nodo de texto desaparece a balloonMs + 240 ms", () => {});
it("globo: say con HTML se pinta como texto", () => { /* say='<img src=x onerror=alert(1)>' → container.querySelector("img") === null y textContent igual */ });   // Review Focus 2
it("clipLine corta en el último espacio y añade «…»; sin espacios corta en 89 + «…»; nunca deja medio par sustituto", () => {
  // clipLine("a".repeat(120)).length <= 90; clipLine("😀".repeat(60)) no casa /[\uD800-\uDBFF]…$/; un texto de 90 no cambia
});
it("balloon='none' no pinta hueco de globo", () => {});
```
  Las frases de estas pruebas son literales propios de la prueba, nunca copiadas del Anexo B (regla 7).
- [ ] **Paso 6: implementar** `lines.ts` (`clipLine`), `geekyLive.ts`, `loadGeekyLive.ts`, `GeekyBalloon.tsx`, `Geeky.tsx` partiendo de los prototipos y aplicando las diferencias listadas arriba. Lo que firma y pruebas no determinan: la señal pendiente se guarda junto a su `playKey` (regla de 9.8 citada en la prueba); el aviso `console.warn` de dos `<Geeky>` montados solo con `import.meta.env.DEV`; el globo quita su texto `motionMs("base")` ms después de ocultarse.
- [ ] **Paso 7: `geekyActions.dom.test.ts`** (jsdom, actor real una vez, con las opciones del envoltorio): un `svg[aria-hidden="true"]` en el anfitrión, algún `[fill="currentColor"]`, `innerHTML` sin `#34314f`, anfitrión vacío tras `destroy()`.
- [ ] **Paso 8: verificación.**

```bash
npx vitest run --config vitest.config.ts tests/unit/web/motion.test.ts tests/unit/web/haptics.test.ts tests/unit/web/prepareGeekySvg.test.ts tests/unit/web/geekyActions.test.ts tests/unit/web/geekyActions.dom.test.ts tests/unit/web/geekyController.test.ts tests/unit/web/Geeky.test.tsx
npx tsc --noEmit -p tsconfig.json 2>&1 | grep -E "^(src/(lib/(motion|haptics|geeky/lines)|components/geeky/)|tests/unit/web/(motion|haptics|prepareGeekySvg|geekyActions|geekyController|Geeky)\.)"
grep -rn "@guategeeks/geeky" src | grep -v "src/components/geeky/geekyLive.ts" | grep -v "Geeky.svg?raw"
```
  Esperado: verde; sin líneas de tipos; el último `grep` sin líneas (frontera del chunk).

**Hecho cuando:** lo anterior, más el barrido de tokens de la regla 3 sin líneas sobre `src/components/geeky/*` (salvo `prepareGeekySvg.ts`). Esta tarea no tiene pantalla propia: la comprobación visual de Geeky (lila sobre el tablero, saluda una vez y queda quieto; el estático y el vivo coinciden al píxel al llegar el chunk; pose quieta con movimiento reducido) está en «Hecho cuando» de B1a, B1b y B2 y en `geeky-motion.spec.ts` (C2).
**Commit sugerido:** `feat: envoltorio de Geeky con carga diferida, controlador con reposo garantizado y guardas de movimiento`.

---

### Tarea A2b: Componentes base

**Ola:** A · **Depende de:** A2a, A3a · **Emuladores:** no
**Secciones de la spec:** 7 (regla del sistema), 7.3 (reglas de equipo en proyector y herramienta), 7.5 (Bloques, Confeti plano, Cinta, Tarjetas y paneles), 7.6 (Tecla, Ficha, Etiqueta, Confirmación / error), 7.7, 7.8, 8.2 (`travel`, `stamp`, `pop`, `drop-in`, escalonado, mecha, crecer), 8.3 (fila Confeti), 8.4 completa, 8.5 (fila «Tabla de puntos»), 10.7, 11.1 (fila «Enviar»), 11.2 (filas Tabla de puntos y Tabla vacía), 11.4 completa, 13 (objetivos táctiles de las teclas; color nunca solo), 15.1 (filas `Countdown.test.tsx`, `Scoreboard.test.tsx`, `themeTokens.test.tsx`), 15.2 (filas `TimerFuse.test.tsx` y `Scoreboard.test.tsx`).
**Archivos propios:**
- Modificar: `src/components/Button.tsx`, `Card.tsx`, `Countdown.tsx`, `ErrorBanner.tsx`, `QrCode.tsx`, `RoomClock.tsx` (solo si cambia una clase), `src/features/projector/Scoreboard.tsx`, `src/interactions/registry.tsx` (**solo** añadir `answered?: boolean` a `MobileInputProps`)
- Crear: `src/components/TimerFuse.tsx`, `SubmitBar.tsx`, `Confetti.tsx`, `Ribbon.tsx`, `Chip.tsx`, `Scenery.tsx`
- Pruebas: modificar `tests/unit/web/Countdown.test.tsx` (líneas 53–67), `Scoreboard.test.tsx`; crear `Button.test.tsx`, `TimerFuse.test.tsx`, `SubmitBar.test.tsx`, `Confetti.test.tsx`, `baseComponents.test.tsx`; **partir** `themeTokens.test.tsx` (mover, sin cambiarla, la prueba «quiz en fondo claro…» a `themeTokensInputs.test.tsx`, nuevo, con sus imports)
- Borrar al final: `tests/unit/web/theme-scan-pending/A2b.txt`

**Solo lectura que necesita:** `.superpowers/e4/design/final/mock.html` y `shots/components.png`, `components-light.png`, `proj-scoreboard.png`; `src/lib/teamColors.ts`, `src/lib/motion.ts`, `src/lib/useNow.ts`, `src/lib/pickClock.ts`.

**Interfaces:**
- Consume: tokens, utilidades y animaciones de A2a por nombre; `prefersReducedMotion`, `motionMs`, `canAnimate` de `src/lib/motion.ts` (A3a); `teamColor` (A2a).
- Produce:

```ts
// src/components/Button.tsx — se elimina la propiedad `tone`
export type ButtonVariant = "primary" | "secondary" | "ghost";   // ghost = tecla quieta
export type ButtonSize = "md" | "lg";                            // alto mínimo 48 px / 60 px
/** Forma de tecla sin colores: radio, tipografía, alto, caída, `travel`, foco y aspecto deshabilitado. Para <a>, <label> y <summary> con aspecto de tecla. */
export function keyShapeClasses(size?: ButtonSize): string;
export function buttonClasses(variant?: ButtonVariant, size?: ButtonSize): string;   // keyShapeClasses(size) + colores
export function Button(props: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant; size?: ButtonSize }): JSX.Element;
// src/components/Card.tsx, ErrorBanner.tsx, QrCode.tsx, Countdown.tsx, RoomClock.tsx — mismas firmas que hoy
// src/components/TimerFuse.tsx — hermano aria-hidden del reloj; null si no hay total
export function TimerFuse(props: { endsAtMs: number; totalSec: number | null }): JSX.Element | null;
// src/components/SubmitBar.tsx — único lugar donde vive el botón «Enviar»
export function SubmitBar(props: { disabled: boolean; sticky: boolean; once: boolean }): JSX.Element;
// src/components/Confetti.tsx
export type ConfettiPiece = { shape: "dot" | "ring" | "triangle" | "bar" | "cross"; tone: "primary" | "accent" | "sky" | "success" | "pink"; fromLeft: boolean; x: number; y: number; size: number; turn: number };
export function confettiPieces(effectId: number, count: number): ConfettiPiece[];   // pura y determinista por effectId; x, y en % de la ventana; size 10..26
export function Confetti(props: { effectId: number; pieces: 24 | 48; onDone(): void }): JSX.Element;
// src/components/Ribbon.tsx — la cinta (kicker). Su único nodo de texto son los children
export function Ribbon(props: { tone?: "accent" | "success"; className?: string; children: ReactNode }): JSX.Element;   // <p data-ribbon>
// src/components/Chip.tsx — la ficha
export function Chip(props: { tone?: "quiet" | "success" | "warning" | "secondary" | "inverse"; dot?: "success" | "warning" | "danger"; className?: string; children: ReactNode }): JSX.Element;   // <span data-chip>
// src/components/Scenery.tsx — escenografía; el padre lleva `relative isolate`
export function Scenery(props: { variant: "phone-lobby" | "phone-ended" | "projector-qr" | "projector-ended" }): JSX.Element;
// src/features/projector/Scoreboard.tsx
export function Scoreboard(props: { scoreboard: ScoreboardData; teams: Team[] | null; ownTeamId?: string | null }): JSX.Element;
// src/interactions/registry.tsx
export interface MobileInputProps { /* …lo de hoy… */ answered?: boolean }
```
  - Atributos que otras tareas y pruebas usan: `SubmitBar` → `[data-submit-bar]` con `data-sticky="true|false"`; `Confetti` → `[data-effect="confetti"]`; `Scenery` → `[data-scenery]` con `[data-block]` y `[data-bit]`; `TimerFuse` → raíz `[data-fuse]` (`aria-hidden`), cuya barra lleva `data-danger="true|false"`; `Scoreboard` → fila propia `[data-own="true"]` con la etiqueta «Tu equipo».
  - `TimerFuse`, decisión del plan para el `danger` de la spec 8.4 (que no dice cómo cambia de color una barra que se fija una sola vez): la barra es `bg-sky` y pasa a `bg-danger` por estado (`data-danger`, clase `data-[danger=true]:bg-danger`), calculado con `useNow` dentro de `TimerFuse` cuando quedan 10 s o menos; `animationDuration` y `animationDelay` se fijan una sola vez al montar, así que el cambio de color no reinicia la animación.

**Pasos:**

- [ ] **Paso 1: partir `themeTokens.test.tsx`** como dice «Archivos propios». Ejecutar los dos archivos: verde sin tocar código.
- [ ] **Paso 2: `Button.test.tsx` (falla), luego `Button.tsx`.**

```ts
it("primary: relleno coral con tinta, contorno edge, caída y foco real", () => {
  // className contiene: bg-primary, text-on-primary, border-(length:--stroke), border-edge, rounded-key, shadow-key-sm (md), focus-visible:focus-ring
});
it("lg mide 60 px y md 48 px", () => { /* min-h-15 y shadow-key en lg; min-h-12 en md */ });
it("secondary y ghost usan sus tokens", () => { /* bg-secondary text-on-secondary; ghost: bg-surface-2 text-fg border-(length:--stroke-quiet) border-line-strong */ });
it("travel solo con movimiento permitido y deshabilitado sin opacidad", () => {
  // contiene active:translate-y-(--drop), active:shadow-none y motion-safe:transition-[translate,box-shadow]; no contiene opacity-50 ni ninguna clase transition*/duration* sin motion-safe:
  // contiene disabled:bg-surface-2, disabled:text-muted, disabled:border-line-strong
});
it("buttonClasses(v, s) = keyShapeClasses(s) + colores; keyShapeClasses no trae bg-* de variante", () => {});
it("type=button por defecto y no acepta tone", () => { /* // @ts-expect-error en <Button tone="dark" /> */ });
```
- [ ] **Paso 3: `Countdown.test.tsx`**: cambiar solo el caso de clases (`:53-67`) a

```ts
expect(cls(300_000)).toMatch(/(^| )text-ink( |$)/);
expect(cls(300_000)).toContain("dark-ctx:text-fg");
expect(cls(60_000)).toContain("bg-warning");
expect(cls(60_000)).toContain("text-on-warning");
expect(cls(5_000)).toContain("bg-danger");
expect(cls(5_000)).toContain("text-on-danger");
expect(cls(5_000)).toContain("motion-safe:animate-pop");
expect(cls(5_000)).not.toContain("animate-pulse");
expect(cls(-1)).toContain("text-danger-fg");
```
  y añadir `it("la etiqueta usa text-muted y el timer no gana nodos", …)` (`textContent === "1:05"` sin etiqueta; dos `span` con ella). Implementar 8.4 en `Countdown.tsx` (la franja de `danger` con `[background-image:var(--pattern-stripes)]`). El resto del archivo de prueba no cambia (incluido `@ts-expect-error` de `totalSec` y de `Card tone`).
- [ ] **Paso 4: `TimerFuse.test.tsx` y `SubmitBar.test.tsx` (fallan), luego los componentes.**

```ts
it("la mecha es aria-hidden, no vive dentro de role=timer y no se dibuja sin total", () => {});
it("fija duración y retraso una vez al montar", () => { /* reloj falso: totalSec 60 y quedan 45 s → style.animationDuration "60s", animationDelay "-15s"; avanzar 5 s y volver a pintar no los cambia */ });
it("se oculta con movimiento reducido por clase", () => { /* la barra lleva motion-safe:animate-fuse y motion-reduce:hidden */ });
it("la mecha es sky y pasa a danger cuando quedan 10 s o menos, sin reiniciar la animación", () => { /* reloj falso: quedan 45 s → data-danger="false" y clases bg-sky data-[danger=true]:bg-danger; avanzar hasta quedar 10 s → data-danger="true"; style.animationDelay no cambió */ });
it("SubmitBar pinta un único botón submit «Enviar» y respeta disabled", () => {});
it("once muestra «Solo puedes responder una vez.» encima del botón", () => {});
it("sticky lo fija abajo sobre canvas; sin sticky va en flujo", () => { /* data-sticky y clases sticky bottom-0 bg-canvas solo con sticky */ });
```
- [ ] **Paso 5: `Confetti.test.tsx` (falla), luego `Confetti.tsx`.**

```ts
it("confettiPieces es determinista por id, usa las cinco formas y los cinco tonos, y tamaños entre 10 y 26", () => {});
it("la capa es fija, aria-hidden, sin eventos de puntero y lleva data-effect", () => {});
it("24 o 48 piezas; volver a pintar no cambia el marcado", () => {});
it("se quita sola a los 1420 ms (epic + slow + 100) sin depender de animationend", () => { /* onDone una vez */ });
it("con movimiento reducido las piezas nacen en su posición final y se quitan a los 900 ms, sin llamar a animate", () => {});
it("sin Element.animate no lanza; con él solo anima transform y opacity", () => { /* installAnimate → calls.length === pieces */ });
```
- [ ] **Paso 6: `baseComponents.test.tsx` (falla), luego `Ribbon`, `Chip`, `Scenery`, `ErrorBanner`, `QrCode`, `Card`.**

```ts
it("Ribbon: <p> con el texto como único nodo; accent por defecto y success", () => { /* bg-accent text-on-accent | bg-success text-on-success; getByText("Parte 1") es el propio <p> */ });
it("Chip: ficha quieta con borde line-strong; el punto es aria-hidden y el texto queda entero", () => {});
it("Scenery: aria-hidden, sin texto, sin eventos de puntero, como mucho 3 bloques", () => { /* phone-lobby: 2 [data-block] + 3 [data-bit]; el resto: 2 [data-block] */ });
it("ErrorBanner: role=alert con el mensaje, bloque danger con tokens; null sin mensaje", () => { /* bg-danger text-on-danger; ningún red-* */ });
it("QrCode: <img> con alt y width; loseta blanca con contorno edge y hueco surface-2 mientras carga", () => {});
it("Card: surface, borde line, radio de tarjeta y sin sombra", () => {});
```
- [ ] **Paso 7: `Scoreboard.test.tsx`.** Cambiar las dos últimas aserciones del caso de `:38-55` por `expect(bars[0]?.className).toContain("border-edge")` y `expect(bars[0]?.parentElement?.className).toContain("bg-well")`. Añadir:

```ts
it("ownTeamId marca una sola fila con «Tu equipo»", () => { /* [data-own="true"] length 1 y contiene "Tu equipo" */ });
it("sin ownTeamId, con null o con un equipo que no está en la tabla no hay fila propia", () => {});
it("el número del equipo y el puesto son aria-hidden y «Equipo 1 · Jade» sigue en un solo elemento", () => {});
it("«Tu equipo» va en su propio elemento y el nombre conserva truncate", () => {});   // Review Focus 2
it("primer puesto en losa accent con tinta; fichas de puesto neutras", () => { /* 1.º: bg-accent text-on-accent; ficha: bg-well text-fg, nunca teamColor */ });
it("las filas del podio entran con motion-safe:animate-drop-in y motion-safe:stagger, de la 5.ª a la 1.ª", () => { /* con cinco puestos: la fila del 5.º lleva style --i: 0 y la del 1.º --i: 4; ninguna clase animate-* sin motion-safe: */ });
```
  Las demás pruebas del archivo no cambian (`:80-85` exige que `[data-bar]` lleve `motion-safe:transition…` y ninguna clase que empiece por `transition` o `duration` sin prefijo; el trío de «crecer» de la spec 8.2 la cumple). Implementar 11.2 «Tabla de puntos», 8.5 (fila «Tabla de puntos») y 10.7 con medidas en `em`.
- [ ] **Paso 8:** `registry.tsx`: añadir `answered?: boolean` con su comentario. Borrar `tests/unit/web/theme-scan-pending/A2b.txt`.
- [ ] **Paso 9: verificación.**

```bash
npx vitest run --config vitest.config.ts tests/unit/web/Button.test.tsx tests/unit/web/Countdown.test.tsx tests/unit/web/TimerFuse.test.tsx tests/unit/web/SubmitBar.test.tsx tests/unit/web/Confetti.test.tsx tests/unit/web/baseComponents.test.tsx tests/unit/web/Scoreboard.test.tsx tests/unit/web/themeTokens.test.tsx tests/unit/web/themeTokensInputs.test.tsx
npx tsc --noEmit -p tsconfig.json 2>&1 | grep -E "^(src/components/(Button|Card|Countdown|ErrorBanner|QrCode|RoomClock|TimerFuse|SubmitBar|Confetti|Ribbon|Chip|Scenery)\.|src/features/projector/Scoreboard|src/interactions/registry|tests/unit/web/(Button|Countdown|TimerFuse|SubmitBar|Confetti|baseComponents|Scoreboard|themeTokens|themeTokensInputs)\.)"
```
  más el barrido de tokens de la regla 3 sobre `src/components/{Button,Card,Countdown,ErrorBanner,QrCode,RoomClock,TimerFuse,SubmitBar,Confetti,Ribbon,Chip,Scenery}.tsx` y `src/features/projector/Scoreboard.tsx`. Esperado: verde y sin líneas (salvo la de `bg-white` de `QrCode.tsx`). Esta tarea **no** ejecuta las pruebas de página que consumen estos componentes (`ParticipantPage`, `ProjectorPage`, `ControlPage`, `JoinPage`, `ReportsPage`) ni el barrido completo de `themeContrast.test.ts`: otras tareas están escribiendo en `src/` a la vez; las ejecuta el coordinador al confirmar el lote.

**Hecho cuando:** lo anterior; `grep -rn "tone" src/components/Button.tsx` sin líneas. **Comprobación visual del coordinador** (Vite, sin sesión): `/join` a 390 × 844 con el código vacío → «Unirme» con aspecto deshabilitado (`surface-2`, hundido, sin transparencia); con un código escrito → tecla coral con contorno y caída dura que baja al pulsarla; foco con Tab → contorno blanco de 3 px separado 3 px. Comparar la forma de las teclas con `shots/components.png`.
**Commit sugerido:** `feat: componentes base del sistema «Tablero» (tecla, cronómetro con estados, mecha, Enviar, confeti, cinta, ficha, escenografía, tabla)`.

---

### Tarea A3b: Geeky: director, cola, eventos y frases

**Ola:** A · **Depende de:** A1b, A3a · **Emuladores:** no
**Secciones de la spec:** 9 (regla 5: voz), 9.7, 9.8 completa, 9.3 (fila `useClockMoments`), 9.9 (tabla de reglas: ids desconocidos, slides de tabla, el teléfono), 11.6 (para el barrido de textos), 15.2 (filas `geekyDirector`, `geekyCueQueue`, `geekyRoomEvents`, `geekyLines`, `useClockMoments`), Anexo B completo.
**Archivos propios:**
- Crear: `src/lib/geeky/director.ts`, `cueQueue.ts`, `roomEvents.ts`, `useGeekyDirector.ts`, `src/lib/useClockMoments.ts`
- Modificar: `src/lib/geeky/lines.ts` (añadir el banco; `clipLine` no cambia)
- Pruebas: `tests/unit/web/geekyDirector.test.ts` (+ `tests/unit/web/__snapshots__/geekyDirector.test.ts.snap`), `geekyCueQueue.test.ts`, `geekyRoomEvents.test.ts`, `geekyLines.test.ts`, `useGeekyDirector.test.tsx`, `useClockMoments.test.tsx`

**Solo lectura que necesita:** prototipos `.superpowers/e4/design/tmp/ts/src/{director,cueQueue,roomEvents,useGeekyDirector,lines}.ts` y `.superpowers/e4/design/tmp/e5-lines-check.mjs` (guion del barrido de localizadores). **Diferencias con la spec, que manda:** el banco son los 30 momentos y 122 frases del Anexo B (el prototipo trae `activityOpened`, que no existe); `QueueState` gana `said` y `turns`; `QueueAction` `offer` aplica `cancels`; `busyMs` usa el tope de 5000; el gancho recibe `ctx` obligatorio, devuelve `announce`, y en reposo conserva la frase; `tick` despacha `Math.max(Date.now(), until)`; `deriveRoomEvents` pierde el cuarto parámetro `slideGeeky` del prototipo (el `geeky` sale de `state.slide.geeky`); `pickLine` pasa a ser pura, `(key, index, lineOffset)`, y desaparecen el contador mutable y `resetLineTurns()`; `directGeeky` recibe `ctx` obligatorio y con `screen` (el prototipo lo traía por defecto y sin `screen`). `tests/e2e/*.ts` y `tests/unit/web/*` (los lee el barrido).

**Interfaces:**
- Consume: `GEEKY_ACTIONS`, `type GeekyActionId`, `type GeekyMood`, `toGeekyAction` de `src/components/geeky/catalog.ts` (A3a); `GEEKY_TIMING` de `timing.ts`, del que usa `loopBudgetMs`, `loopCycles`, `cueTtlMs` y `enterTtlMs` (A3a); `clipLine` (A3a); `type PublicState`, `type CheerState` de `@geek-slides/shared` (A1b); `type Connection` de `src/features/sessions/usePublicState` (import de tipo).
- Produce: todo el bloque de tipos y firmas de la spec 9.8 tal cual (`Surface`, `RoomEvent`, `GeekyCue`, `DirectorContext`, `directGeeky`, `baseMood`, `QueueState`, `QueueAction`, `busyMs`, `reduceCueQueue`, `RoomSnapshot`, `deriveRoomEvents`, `GeekyDirection`, `useGeekyDirector`), más:

```ts
// src/lib/geeky/cueQueue.ts
export const emptyQueue: QueueState;   // { current: null, next: null, lastAt: {}, said: null, turns: {}, seq: 0 }
// src/lib/geeky/lines.ts
export const GEEKY_LINES: Record<GeekyLineKey, readonly string[]>;   // `as const satisfies`; 30 llaves, 122 frases, texto del Anexo B
export type GeekyLineKey = keyof typeof GEEKY_LINES;
export function pickLine(key: GeekyLineKey, index: number, lineOffset: number): string;   // GEEKY_LINES[key][(index + lineOffset) % n]
// src/lib/useClockMoments.ts
export function useClockMoments(endsAtMs: number | null, on: { last10(): void; timeUp(): void }): void;
```
  - `GeekyDirection` se puede esparcir en `<Geeky {...direction} />` (sus llaves son propiedades de `GeekyProps`).
  - **Decisión del plan** (la tabla del teléfono de la spec 9.8 solo da alternativa contenida para dos filas, y 15.2 prohíbe cuatro acciones con `controlsNearby`): con `ctx.controlsNearby` en el teléfono, `celebrate` → `giggle` y `ownTeamAssigned` → `nod` (spec), y además **`quizVerdict` correcto → `giggle`** (ánimo `joy`, P4) y **`sessionStarted` → `nod`** (ánimo `joy`, P2). Frase, clave, enfriamiento y `ttl` de cada fila no cambian.

**Pasos:**

- [ ] **Paso 1: `geekyLines.test.ts` (falla), luego el banco.** Reglas de 9.7 como pruebas separadas: 30 llaves y 122 frases en total; ≥ 4 variantes por momento; ≤ 90 caracteres; como mucho un `!`; sin emoji (`/\p{Extended_Pictographic}/u`) ni `<`, `>`, `&`; puntuación final `/[.!?]$/`; sin duplicados dentro de la superficie del teléfono ni dentro de la del proyector; ninguna frase contiene (sin distinguir mayúsculas) una de las 26 subcadenas vetadas que enumera 9.7, escritas literales en la prueba (no se toma la lista más larga de `e5-lines-check.mjs`). **Barrido de localizadores del banco:** extraer con la expresión del guion `e5-lines-check.mjs` cada cadena y cada expresión regular de `getByText`, `getAllByText`, `findByText`, `queryByText`, `toHaveText`, `toContainText`, `toHaveTextContent` y `hasText:` en `tests/e2e/*.ts` y `tests/unit/web/*.{ts,tsx}`; misma regla que ese guion: hay choque si la frase, en minúsculas, **contiene** la cadena de un localizador (recortada, en minúsculas, de 2 caracteres o más) o si casa con la expresión regular de uno; `expect(choques).toEqual([])`, donde cada choque nombra la frase, el localizador y **el archivo de prueba** que lo contiene (lo usa la regla 3 para saber de quién es). **Barrido de los textos nuevos:** una constante `NEW_UI_TEXTS` con los textos de 11.6 (teléfono, proyector, panel, general; los que llevan N, con un valor de ejemplo: «Quedan 7 s», «+100», «Pico de esta ronda: 60») se barre **solo con los localizadores de `tests/e2e/*.ts`**, y sin contar el localizador cuya cadena es **igual** al propio texto (la prueba que lo busca a él). Es el criterio de la spec 11.6: choques en modo estricto de Playwright, que casa por subcadena sin distinguir mayúsculas; `getByText("…")` de Testing Library compara el texto completo y no puede chocar. Comprobado al planificar: 0 choques en los dos barridos (aplicar a `NEW_UI_TEXTS` los localizadores de `tests/unit/web` daría tres falsos: «+100», «Tengo una pregunta» y «Terminar ahora»). `pickLine`: `pickLine("poke", 0, 0) === "¡Hola!"`, `pickLine("poke", 4, 3)` = la frase de índice 2, y nunca devuelve la misma en dos turnos seguidos.
- [ ] **Paso 2: `geekyCueQueue.test.ts` (falla), luego `cueQueue.ts`.** Señales de prueba construidas a mano (`cue(key, priority, extra)`), `now` explícito:

```ts
it("busyMs: acción única = ms + 400; bucle = min(2 ciclos, 5000) + 400; con then suma la encadenada", () => { /* nod 1500; thinking 5400; review 5400 */ });
it("40 llegadas en 2 s con enfriamiento de 10 s → una sola señal", () => {});
it("mayor prioridad interrumpe; igual espera; prioridad 0 se descarta si hay algo sonando; misma clave se funde", () => {});
it("la que espera empieza en tick si sigue dentro de su ttl; si no, se descarta", () => {});
it("tras tick en until, said sigue puesto; tras scope a otra pantalla es null", () => {});
it("connecting a 0 ms y lobbyEntered a 600 ms tras cambiar el scope a lobby → la actual es lobbyEntered con startedAt 600", () => {});
it("connectionRestored 1.2 s después de connectionLost la cancela", () => { /* cancels: ["connectionLost"] retira current y sube seq */ });
it("seq sube al cancelar (scope, cancels) y no al terminar por tick", () => {});
it("turns: cada inicio de una señal con frase del banco avanza el turno de ese momento", () => {});
it("toques: cinco cada 300 ms acaban en dizzy (la clave poked:dizzy, prioridad 2, interrumpe a poked); aislados cada 2500 ms alternan giggle, nod, surprised", () => {
  // señales a mano con los valores de la tabla: poked { priority 1, cooldownMs 700 } y poked:dizzy { priority 2, cooldownMs 3200 }
  // ráfaga a 0, 300, 600, 900 y 1200 ms: suena la de 0; las de 300 y 600 caen por enfriamiento y la de 900 por misma clave; la quinta (count 5 → poked:dizzy) interrumpe
  // aislados: 2500 ms entre toques (más que el busyMs más largo, surprised: 1600 + 400); a menos distancia la regla «misma clave que la actual» los funde
});
it("tick con now < until no cambia nada; con now >= until vacía current", () => {});
it("reset devuelve emptyQueue", () => {});
```
- [ ] **Paso 3: `geekyDirector.test.ts` (falla), luego `director.ts`.**

```ts
it("presentador: null para todos los eventos", () => {});
it("toda acción es llave de GEEKY_ACTIONS y toda frase es llave de GEEKY_LINES", () => { /* recorre un evento de cada tipo en las tres superficies y los dos valores de controlsNearby */ });
it("ninguna fila del teléfono usa una acción min: lg", () => {});
it("con controlsNearby ninguna señal usa celebrate, jumping, love ni idea", () => { /* spec: celebrate → giggle; ownTeamAssigned → nod. Decisión del plan: quizVerdict correcto → giggle / joy / 4; sessionStarted → nod / joy / 2 */ });
it("teléfono: filas con valores propios", () => {
  // appEntered → { key: "appEntered", action: "greet", mood: "happy", say: { line: "greet" }, priority: 1, cooldownMs: 0, ttlMs: 15000, scope: "join" }
  // poked total 0, 1, 2 → giggle, nod, surprised (cooldownMs 700, announce true, say { line: "poke" }); count 5 → key "poked:dizzy", dizzy, priority 2, cooldownMs 3200
  // slideChanged hint → point, params { angle: 90 }, cooldownMs 12000, scope "slide:<id>"; sin hint → null; con geeky en el evento → igual (el teléfono lo ignora)
  // responseAccepted editable → line "responseAcceptedEditable"; si no → "responseAccepted"; priority 3
  // resultsPublished → key "results:<activityId>", cooldownMs 30000; scoreboardShown → key "scoreboard:<slideId>", cooldownMs 60000
  // sessionStarted (controlsNearby: false) → jumping / joy / 2, line "sessionStarted"; con controlsNearby: true → nod / joy / 2
  // quizVerdict correcto (controlsNearby: false) → celebrate / joy / 4; con controlsNearby: true → giggle / joy / 4; incorrecto → adjust / neutral / 4
  // connectionLost → searching, cooldownMs 10000, priority 4; connectionRestored → nod, cancels ["connectionLost"]
  // celebrate → cooldownMs 3000, ttlMs 5000; sessionEnded → waving / love / 5 / ttlMs 15000; arrival, responsesArriving, teamsFormed → null
});
it("proyector: filas con valores propios", () => {
  // connecting → tech-network, sin frase, ttlMs 15000; lobbyEntered → greet, line "projectorLobby"
  // arrival → waving, priority 0, cooldownMs 10000, line "projectorArrival"; responsesArriving → nod, priority 0, cooldownMs 8000
  // slideChanged con geeky { action: "point", say: "Mira" } → action "point", params { angle: 160 }, say { text: "Mira" }, mood "neutral", priority 2, ttlMs 6000, scope "slide:<id>"; geeky null → null
  // sessionStarted con slideHasGeeky → null; sin él → jumping / joy / 2
  // resultsPublished quizRatio 0.6 → celebrate / joy / 3; 0.59 → nod / happy / 3; null → review / curious / 2; clave "results:<id>" en los tres
  // teamsFormed → tech-connect; scoreboardShown hasPoints false → look-around / curious; timeUp → line "projectorTimeUp"; cheerStarted → listen, line "projectorCheer"
  // connectionLost y connectionRestored → null; ninguna fila lleva announce
});
it("baseMood: presenter neutral; ended love; teléfono offline worried; lobby happy; teléfono con actividad abierta sin responder curious; resto neutral", () => {});
it("instantánea de las dos tablas", () => { /* toMatchSnapshot() de [superficie, evento, controlsNearby] → señal */ });
```
- [ ] **Paso 4: `geekyRoomEvents.test.ts` (falla), luego `roomEvents.ts`.** Con una fábrica `snap(patch)` de `RoomSnapshot` y `state(patch)` de `PublicState`:

```ts
it("prev null o prev.state null → []", () => {});
it("sala de espera → vivo con quiz abierto → [slideChanged, sessionStarted]", () => {});
it("publicar un quiz con respuesta propia → [activityClosed, resultsPublished, quizVerdict]", () => { /* quizRatio = correctCount / respondents; correct según ownOptionId */ });
it("la respuesta propia llega con los resultados ya visibles → []", () => {});
it("quiz publicado sin respuestas → resultsPublished con quizRatio null", () => {});
it("recarga con equipos ya formados, en los dos órdenes de llegada (estado antes que miembro y al revés) → sin ownTeamAssigned; asignación real → sí", () => {});
it("teams null → lista da teamsFormed; scoreboard null → objeto da scoreboardShown con hasPoints", () => {});
it("offline → live con estado leído da connectionRestored; connecting no cuenta como perdida", () => {});
it("cheerRound null → id da cheerStarted; id → null con cheer aún en el estado y mismo slide da cheerEnded; si cambió el slide en el mismo diff, no", () => {});
it("slideChanged.geeky: en el proyector sale de state.slide.geeky pasado por toGeekyAction (id desconocido → null; slide de tabla → null); en el teléfono siempre null", () => {});
it("slideChanged.hint: sin actividad y sin phone útil", () => {});
it("status → ended da sessionEnded", () => {});
```
- [ ] **Paso 5: `useClockMoments.test.tsx` y `useGeekyDirector.test.tsx` (fallan), luego los dos ganchos.**

```ts
it("programa last10 a endsAtMs - 10000 y timeUp a endsAtMs; null no programa nada", () => {});
it("no dispara si el documento está oculto ni si el temporizador llega más de 1500 ms tarde", () => {});
it("los callbacks se leen por ref: cambiar la función no reprograma; cambiar endsAtMs sí", () => {});
it("en reposo devuelve { action: 'idle', playKey: seq, mood: base, say: null, announce: false }", () => {});
it("emit de un evento con señal devuelve su acción, cueAt, ttlMs y una frase que pertenece a GEEKY_LINES[momento]", () => {});
it("al terminar el tiempo de la señal vuelve a idle con el mismo playKey y la frase sigue", () => {});
it("al cambiar el scope se retira la señal de otro ámbito: playKey cambia y say es null", () => {});
it("la frase de un slide (say.text) sale literal", () => {});
it("el temporizador despacha tick con Math.max(Date.now(), until)", () => { /* con el reloj falso retrocedido, la señal termina igualmente */ });
```
- [ ] **Paso 6: verificación.**

```bash
npx vitest run --config vitest.config.ts tests/unit/web/geekyLines.test.ts tests/unit/web/geekyCueQueue.test.ts tests/unit/web/geekyDirector.test.ts tests/unit/web/geekyRoomEvents.test.ts tests/unit/web/useClockMoments.test.tsx tests/unit/web/useGeekyDirector.test.tsx tests/unit/web/Geeky.test.tsx
npx tsc --noEmit -p tsconfig.json 2>&1 | grep -E "^(src/lib/(geeky/|useClockMoments)|tests/unit/web/(geekyLines|geekyCueQueue|geekyDirector|geekyRoomEvents|useClockMoments|useGeekyDirector)\.)"
grep -rnE "alias|optionIds|\.text\b" src/lib/geeky/roomEvents.ts src/lib/geeky/director.ts
```
  Esperado: verde; sin líneas de tipos; el último `grep` solo puede mostrar `say.text` / `{ text: … }` de la frase del slide (ningún evento lleva alias, texto libre ni id de respuesta).

**Hecho cuando:** lo anterior y la instantánea del director revisada a mano contra las dos tablas de 9.8 y contra las dos filas que decide este plan para `controlsNearby` (el informe lo declara).
**Commit sugerido:** `feat: director de Geeky (eventos de sala, cola con prioridad y enfriamiento) y banco de 122 frases`.

---

### Tarea A3c: Splash, logo, arranque y presupuesto

**Ola:** A · **Depende de:** A2a, A3a · **Emuladores:** no
**Secciones de la spec:** 7.9 completa, 7.10 (punto 6), 9.1 (solo para saber cómo queda registrado el plugin: `vite.config.ts` es de la Tarea 0), 9.2 completa, 9.3 (filas `build`, `app`, `brand`), 11.1 (fila «Antes de JavaScript»), 11.4 (fila `Layout`, solo `dismissSplash`), 14 completa, 15.1 (último párrafo: `projectorRoute.test.tsx`), 15.2 (filas `geekySplash.test.ts`, `prepareLogoSvg.test.ts`, `splash.test.ts`), 17 (riesgo 20).
**Archivos propios:**
- Crear: `src/app/splash.ts`, `src/app/RootError.tsx`, `src/components/brand/prepareLogoSvg.ts`, `src/components/brand/BrandLogo.tsx`, `tests/build/bundle-budget.mjs`
- Modificar: `index.html`, `src/build/geekySplash.ts` (la Tarea 0 dejó el esqueleto: aquí se escribe el cuerpo, con la misma firma y el mismo nombre de plugin), `src/app/routes.tsx`, `src/main.tsx`, `src/components/Layout.tsx` (**solo** el efecto que llama a `dismissSplash`; ninguna clase)
- Custodia sin cambios: `src/app/App.tsx`
- Pruebas: crear `tests/unit/web/geekySplash.test.ts`, `prepareLogoSvg.test.ts`, `splash.test.ts`, `bundleBudget.test.ts`, `Layout.test.tsx`; ampliar `projectorRoute.test.tsx`

**Solo lectura que necesita:** `src/styles/theme.css` (A2a), `src/components/geeky/prepareGeekySvg.ts` y `src/lib/motion.ts` (A3a), `src/assets/brand/guategeeks-logo.svg` (Tarea 0), `node_modules/@guategeeks/geeky/assets/static/Geeky.svg`, `vite.config.ts` (de la Tarea 0: ya registra `geekySplash()` y **no se toca**), `dist/` actual (solo para conocer la forma de `dist/index.html`).

**Interfaces:**
- Consume: `prepareGeekySvg(raw, { idPrefix, zoom?, tight? })`, `prefersReducedMotion()`, `motionMs("base")` (A3a); el esqueleto `geekySplash(): Plugin` con nombre `geek-slides:geeky-splash`, ya registrado en `vite.config.ts` (Tarea 0); tokens de `theme.css` (A2a): en `.theme-dark` `--color-canvas`, `--color-geeky`, `--color-fg`; en `:root` `--geeky-lg`, `--duration-epic`, `--duration-base`.
- Produce:

```ts
// src/components/brand/prepareLogoSvg.ts (sin DOM) y BrandLogo.tsx
export function prepareLogoSvg(raw: string): string;
export function BrandLogo(props: { className?: string }): JSX.Element;   // <span className> con el SVG en línea: role="img", aria-label="GuateGeeks"; nunca <img>
// src/app/splash.ts
export function dismissSplash(options?: { instant?: boolean }): void;
export function installSplashGuards(): void;   // decisión del plan: la salida (b) de la spec 9.2 vive aquí para poder probarla. Registra en window los oyentes "error" y "unhandledrejection", que llaman a dismissSplash({ instant: true }); idempotente
// src/app/RootError.tsx — errorElement de la ruta raíz
export function RootError(): JSX.Element;   // «Algo salió mal.» y botón «Recargar» (window.location.reload()); quita el splash al montar
// src/build/geekySplash.ts — el código de la app no lo importa
export type SplashTokens = Record<"--splash-bg" | "--splash-frame" | "--splash-fg" | "--splash-size" | "--splash-in" | "--splash-out", string>;
export function readSplashTokens(themeCss: string): SplashTokens;   // lanza con el nombre del token si falta o no cumple su formato
export function renderSplashHtml(html: string, parts: { geekySvg: string; logoSvg: string; tokens: SplashTokens }): string;   // lanza si falta un marcador
export function geekySplash(): Plugin;   // transformIndexHtml con order: "pre"
```
  - `index.html` con `#splash`, `.splash-geeky`, `.splash-logo`, `#splash-help` y los tres marcadores `<!--geeky:splash-->`, `<!--brand:logo-->`, `/*geeky:tokens*/`.
  - `tests/build/bundle-budget.mjs [dir]` (por defecto `dist`): sale con 0 o con 1 y una línea por incumplimiento.
  - `routes[0].errorElement = <RootError />`; `src/main.tsx` llama a `installSplashGuards()` antes de `createRoot`.

**Pasos:**

- [ ] **Paso 1: `prepareLogoSvg.test.ts` (sobre el archivo real; falla), luego `prepareLogoSvg.ts` y `BrandLogo.tsx`.** Casos: la salida no contiene `<?xml`; un solo `<svg`; la etiqueta raíz lleva `role="img"`, `aria-label="GuateGeeks"`, `width="100%"`, `focusable="false"`, `viewBox="0 0 193.48 39.77"` y no lleva `height`, `id="Layer_2"` ni `data-name`; el `<style>` y los colores (`#5fbad6`, `#ef8556`, `#685599`, `#4c2a1c`) siguen iguales; lanza con `<script`, `<foreignObject`, `onload=`, `javascript:` y con dos `<svg`. `BrandLogo`: un `[role="img"][aria-label="GuateGeeks"]`, ningún `<img>`, `className` en el `<span>`.
- [ ] **Paso 2: `geekySplash.test.ts` (falla), luego `geekySplash.ts` e `index.html`.**

```ts
it("lee los seis tokens del tema real, del bloque .theme-dark y de :root", () => {
  expect(readSplashTokens(readFileSync("src/styles/theme.css", "utf8"))).toEqual({
    "--splash-bg": "#1f0d2e", "--splash-frame": "#b79cff", "--splash-fg": "#fff6e9", "--splash-size": "9rem", "--splash-in": "900ms", "--splash-out": "240ms" });
});
it("con valores distintos en @theme y en .theme-dark gana .theme-dark", () => {});
it("lanza nombrando el token si falta, si un color no es #rrggbb o si una duración no es ms|s", () => { /* /--color-geeky/, /--duration-epic/ */ });
it("sustituye los tres marcadores y no interpreta $ del SVG", () => { /* geekySvg con "$&" y "$1" → aparecen literales; ningún marcador queda */ });
it("lanza si index.html perdió cualquiera de los tres marcadores", () => {});
it("el index.html real, ya rellenado, pesa menos de 20 000 B y conserva el contrato", () => {
  // contiene: <meta name="theme-color" content="#1f0d2e">, id="splash" antes de id="root", pointer-events: none, "animation-delay: 12s !important",
  // «Esto está tardando. Revisa tu conexión y recarga la página.», «Geek Slides necesita JavaScript para funcionar.», gk-splash- en los ids del SVG, role="img" aria-label="GuateGeeks"
  // el splash no es aria-hidden entero; .splash-geeky sí
});
it("el plugin es de orden pre", () => { /* geekySplash().transformIndexHtml.order === "pre" */ });
```
  `index.html`: el bloque de 9.2 tal cual. El plugin resuelve el SVG con `createRequire(join(root, "package.json")).resolve("@guategeeks/geeky/assets/static/Geeky.svg")` y lo prepara con `idPrefix: "gk-splash-"`. `vite.config.ts` no se toca: la Tarea 0 ya registró `geekySplash()`; aquí se sustituye el cuerpo del esqueleto conservando la firma `geekySplash(): Plugin` y el nombre `geek-slides:geeky-splash`.
- [ ] **Paso 3: `splash.test.ts` (jsdom; falla), luego `splash.ts`.**

```ts
it("sin #splash no hace nada y no lanza", () => {});
it("instant lo quita en la misma tarea", () => {});
it("con movimiento reducido lo quita en la misma tarea aunque no sea instant", () => {});
it("con movimiento: pone data-leaving y lo quita en transitionend o a los 400 ms (motionMs('base') + 160)", () => {});
it("llamarla dos veces no falla", () => {});
it("installSplashGuards: un evento error o unhandledrejection en window quita #splash en la misma tarea; llamarla dos veces no duplica los oyentes", () => {});
```
- [ ] **Paso 4: arranque.** `Layout.test.tsx` (nuevo; `vi.mock("../../../src/app/splash")`):

```ts
it("en /join llama a dismissSplash({ instant: false })", () => {});
it("en /, /s/abc y /presentations llama con instant: true", () => {});
it("en /join con (max-height: 700px) llama con instant: true", () => { /* installMatchMedia({ [SHORT_VIEWPORT_QUERY]: true }) */ });
it("la llama una vez por montaje, tras pintar la ruta", () => {});
```
  En `Layout.tsx` solo se añade el efecto con la expresión de 9.2. `routes.tsx`: `errorElement: <RootError />` en la ruta raíz; en `projectorRoute.test.tsx` añadir `it("la ruta raíz tiene errorElement y la del proyector conserva los suyos", …)` y una prueba de `RootError` (texto «Algo salió mal.», botón «Recargar», llama a `dismissSplash`). `main.tsx`: una llamada a `installSplashGuards()` antes de `createRoot` (los oyentes viven en `splash.ts`, donde los prueba el paso 3).
- [ ] **Paso 5: `bundleBudget.test.ts` (node; falla), luego `tests/build/bundle-budget.mjs`** con las reglas y cifras de la spec 14. La prueba crea carpetas temporales y ejecuta el guion con `execFileSync(process.execPath, ["tests/build/bundle-budget.mjs", dir])` (nunca `node` por nombre: puede no estar en el `PATH`):

```ts
it("pasa con una entrada pequeña, un chunk con geeky-live- y un index.html corto", () => { /* status 0 */ });
it("falla sin chunk de Live o con dos", () => {});
it("falla si la entrada contiene geeky-live-", () => {});
it("falla si algún .js contiene «precision highp float» o «What would you like to do»", () => {});
it("falla si index.html pesa más de 20 000 B, la entrada más de 424 000 B gzip o Live más de 46 000 B gzip", () => { /* bytes aleatorios para que gzip no los reduzca */ });
```
- [ ] **Paso 6: verificación.**

```bash
npx vitest run --config vitest.config.ts tests/unit/web/prepareLogoSvg.test.ts tests/unit/web/geekySplash.test.ts tests/unit/web/splash.test.ts tests/unit/web/Layout.test.tsx tests/unit/web/projectorRoute.test.tsx tests/unit/web/bundleBudget.test.ts
npx tsc --noEmit -p tsconfig.json 2>&1 | grep -E "^(src/(build|app|main|components/(brand|Layout))|tests/unit/web/(prepareLogoSvg|geekySplash|splash|Layout|projectorRoute|bundleBudget)\.)"
```
  más el barrido de tokens de la regla 3 sobre `src/app/*` y `src/main.tsx`. Esperado: verde y sin líneas. No ejecutes `vite build`.

**Hecho cuando:** lo anterior. Ningún `tsc` lee `vite.config.ts` (`tsconfig.json` incluye `src`, `shared/src` y `tests`): el registro del plugin lo validan la prueba `geekySplash().transformIndexHtml.order === "pre"` y el `npm run build` del coordinador. **Comprobaciones del coordinador:** al terminar esta tarea, `npm run build` termina y `dist/index.html` contiene el SVG de Geeky y el logo en línea (`grep -c gk-splash- dist/index.html` > 0) y pesa ≤ 20 000 B; `npm run check:bundle` se ejecuta **después de la ola B** (antes no existe el chunk de Live: ninguna página monta `<Geeky>` todavía). **Visual** (Vite; a 390 × 844 y 1280 × 800, con la red del script bloqueada o ralentizada): Geeky lila de 9rem sobre ciruela a 2rem del borde superior, logo de 8.5rem debajo, sin destello blanco; al cargar React el splash desaparece y la página responde a los clics; con el script bloqueado, a los 12 s aparece el aviso de texto.
**Commit sugerido:** `feat: splash con Geeky y logo incrustados al construir, tres salidas del splash y presupuesto del bundle`.

---

### Tarea A4a: Librería en vivo: reloj, predicados y efectos

**Ola:** A4 · **Depende de:** A1b · **Emuladores:** no
**Secciones de la spec:** 10.1 (bloque `src/lib/live.ts`), 10.2, 10.5 (`useCheerRunning` y `cheerLevel`), 10.6, 10.10, 15 (segundo párrafo: qué simulan las pruebas de página de `serverClock`), 15.2 (filas `serverClock.test.ts…` y `cheerMeter.test.ts`; `REACTIONS.length === REACTION_COUNT`).
**Archivos propios:**
- Crear: `src/lib/live.ts`, `serverClock.ts`, `roomFeatures.ts`, `useCheerRunning.ts`, `roomEffects.ts`, `useRoomEffect.ts`, `cheerMeter.ts`
- Pruebas: crear `tests/unit/web/liveConstants.test.ts`, `serverClock.test.ts`, `roomFeatures.test.ts`, `useCheerRunning.test.tsx`, `roomEffects.test.ts`, `useRoomEffect.test.tsx`, `cheerMeter.test.ts`
- Custodia sin cambios: `src/lib/callFunction.ts`, `errors.ts`, `firebase.ts`, `markdown.ts`, `pickClock.ts`, `publicUrl.ts`, `requestId.ts`, `useNow.ts` y `tests/unit/web/callFunction.test.ts`, `markdown.test.ts`, `pickClock.test.ts`, `publicUrl.test.ts`, `requestId.test.ts`

**Solo lectura que necesita:** `src/lib/firebase.ts` (`rtdb`), `tests/unit/web/presence.test.ts` (patrón de `vi.mock("firebase/database")` + `vi.mock("../../../src/lib/firebase", () => ({ rtdb: {} }))` que usan las pruebas de `serverClock`), prototipos en `.superpowers/e4/design/tmp-interactivity/web/src/lib/` (más antiguos: la spec manda).

**Interfaces:**
- Consume: `REACTION_COUNT`, `QUICK_STATUSES`, `type QuickStatus`, `REACTION_RULE_GAP_MS`, `STATUS_RULE_GAP_MS`, `CLAP_RULE_GAP_MS` (A1a); `type CheerState`, `type EffectState`, `type PublicState` (A1b).
- Produce:

```ts
// src/lib/live.ts — bloque de la spec 10.1, tal cual
export const REACTIONS: readonly [{ emoji: "👏"; label: "Aplauso" }, { emoji: "❤️"; label: "Me encanta" }, { emoji: "😂"; label: "Me da risa" }, { emoji: "🤯"; label: "Me sorprende" }, { emoji: "🔥"; label: "Buenísimo" }];
export type ReactionIndex = 0 | 1 | 2 | 3 | 4;
export const QUICK_STATUS_LABELS: Record<QuickStatus, string>;   // { pregunta: "Tengo una pregunta", perdido: "Me perdí", listo: "Listo" }
export const REACTION_COOLDOWN_MS = 1000; export const STATUS_DEBOUNCE_MS = 1500; export const CLAP_FLUSH_MS = 500;
export const REACTION_MAX_AGE_MS = 5000; export const CLAP_MAX_AGE_MS = 1500; export const EFFECT_MAX_AGE_MS = 5000; export const MAX_FLOATERS = 24;
export const CHEER_WINDOW_MS = 2000; export const CHEER_FULL_RATE = 5; export const CHEER_UID_MAX_RATE = 5; export const CHEER_MIN_AUDIENCE = 4; export const CHEER_GRACE_MS = 1000;
// src/lib/serverClock.ts
export function startServerClock(): void; export function serverNow(): number; export function isRealtimeConnected(): boolean; export function isServerClockSettled(): boolean;
// src/lib/roomFeatures.ts
export const reactionsActive: (state: PublicState) => boolean;
export const quickStatusActive: (state: PublicState) => boolean;
export const cheerRunning: (cheer: CheerState | null | undefined, serverNowMs: number) => boolean;
// src/lib/useCheerRunning.ts
export function useCheerRunning(cheer: CheerState | null): boolean;
// src/lib/roomEffects.ts y useRoomEffect.ts
export function shouldFireEffect(input: { firstSnapshot: boolean; seenId: number | null; effect: EffectState | null; serverNowMs: number }): boolean;
export function useRoomEffect(state: PublicState | null, onFire: (effect: EffectState) => void): void;
// src/lib/cheerMeter.ts
export function cheerLevel(samples: { uid: string; n: number; atMs: number }[], nowMs: number, audience: number): number;   // 0..100
```

**Pasos:** (cada bloque: prueba que falla → implementación → verde)

- [ ] **Paso 1: constantes, reloj y predicados.**

```ts
// liveConstants.test.ts
it("hay tantas reacciones como admite la regla", () => expect(REACTIONS.length).toBe(REACTION_COUNT));
it("el corazón lleva el selector de variación", () => expect(REACTIONS[1].emoji).toBe("❤️"));
it("el cliente siempre va más lento que la regla", () => { /* 1000 > 700; 1500 > 1000; 500 > 300 */ });
it("hay una etiqueta por estado rápido", () => expect(Object.keys(QUICK_STATUS_LABELS)).toEqual([...QUICK_STATUSES]));
// serverClock.test.ts
it("registra dos oyentes .info una sola vez aunque se llame tres veces", () => {});
it("sin desfase no está asentado y serverNow() es el reloj del dispositivo", () => {});
it("con desfase 5000 está asentado y serverNow() = Date.now() + 5000", () => {});
it("sin conexión se da por asentado a los 3000 ms", () => {});
it("isRealtimeConnected sigue .info/connected y arranca el reloj si hace falta", () => {});
// roomFeatures.test.ts
it("reactionsActive: en vivo y encendidas; sin el campo cuenta como encendidas; nunca en lobby ni ended", () => {});
it("quickStatusActive solo en vivo", () => {});
it("cheerRunning: falso con null o undefined; verdadero antes de endsAtMs; falso en endsAtMs exacto", () => {});
```
- [ ] **Paso 2: `useCheerRunning`, `shouldFireEffect`, `useRoomEffect` y `cheerLevel`.**

```ts
it("sin cheer es falso y no deja temporizadores", () => { /* vi.getTimerCount() === 0 */ });
it("verdadero hasta endsAtMs y falso después con un solo setTimeout", () => {});
it("falso mientras el reloj no está asentado; sondea cada 250 ms solo en ese caso", () => {});
it("stopCheer (endsAtMs = ahora) lo apaga sin esperar al temporizador viejo", () => {});
it("shouldFireEffect: la primera instantánea no dispara; un id no mayor que el visto tampoco; 5000 ms de antigüedad sí y 5001 no (en los dos sentidos); effect null no", () => {});
it("useRoomEffect: cargar con un efecto reciente no dispara; uno nuevo con la página abierta dispara una vez, también en StrictMode", () => {});
it("otro comando que reescribe el mismo effect no repite", () => {});
it("un efecto de hace 3 minutos no dispara; con el reloj del dispositivo 10 min mal sí, porque compara con serverNow()", () => {});
it("cambiar de sessionId reinicia lo visto y su primera instantánea vuelve a no disparar", () => {});
// cheerMeter.test.ts
it("cheerLevel: vacío 0; 40 personas a 5 aplausos/s en una sala de 40 dan 100; media sala 50", () => {});
it("cheerLevel: una cuenta al máximo de la regla en una sala de 40 da 3; con audiencia 0 el suelo es 4; nunca pasa de 100; lo anterior a 2000 ms no cuenta", () => {});
```
- [ ] **Paso 3: verificación.**

```bash
npx vitest run --config vitest.config.ts tests/unit/web/liveConstants.test.ts tests/unit/web/serverClock.test.ts tests/unit/web/roomFeatures.test.ts tests/unit/web/useCheerRunning.test.tsx tests/unit/web/roomEffects.test.ts tests/unit/web/useRoomEffect.test.tsx tests/unit/web/cheerMeter.test.ts tests/unit/web/callFunction.test.ts tests/unit/web/markdown.test.ts tests/unit/web/pickClock.test.ts tests/unit/web/publicUrl.test.ts tests/unit/web/requestId.test.ts
npx tsc --noEmit -p tsconfig.json 2>&1 | grep -E "^(src/lib/(live|serverClock|roomFeatures|useCheerRunning|roomEffects|useRoomEffect|cheerMeter)\.|tests/unit/web/(liveConstants|serverClock|roomFeatures|useCheerRunning|roomEffects|useRoomEffect|cheerMeter)\.)"
```
  Esperado: verde y sin líneas. `serverClock.test.ts` y las dos `.tsx` empiezan con `// @vitest-environment jsdom` si usan `document` o `window` (regla 6).

**Hecho cuando:** lo anterior; ningún archivo de esta tarea importa de `src/features/**`.
**Commit sugerido:** `feat: reloj de servidor, predicados de sala, efecto de un solo disparo y nivel del Aplausómetro`.

---

### Tarea A4b: Librería en vivo: emisores y lectores

**Ola:** A4 · **Depende de:** A4a · **Emuladores:** no
**Secciones de la spec:** 10.3 (emisor y `useReactionStream`), 10.4 (emisor, `useOwnQuickStatus`, `useQuickStatusCounts`, tabla de disparadores, privacidad), 10.5 (`claps.ts` y `useCheerMeter`), 10.9 (`presence`, `usePresenceCount`, limpieza), 10.10, 14 (regla 10), 15 (segundo párrafo), 15.1 (fila `presence.test.ts`), 15.2 (filas `useCheerMeter.test.tsx` y `reactions.test.ts…`), 17 (riesgo 7).
**Archivos propios:**
- Crear: `src/features/participant/reactions.ts`, `quickStatus.ts`, `claps.ts`; `src/features/projector/useReactionStream.ts`, `useCheerMeter.ts`; `src/features/presenter/quickStatusCounts.ts`, `useQuickStatusCounts.ts`, `liveCleanup.ts`
- Modificar: `src/features/participant/presence.ts`, `src/features/presenter/usePresenceCount.ts`
- Pruebas: crear `tests/unit/web/reactions.test.ts`, `claps.test.ts`, `quickStatus.test.tsx`, `useReactionStream.test.tsx`, `useCheerMeter.test.tsx`, `quickStatusCounts.test.ts`, `useQuickStatusCounts.test.tsx`, `usePresenceCount.test.tsx`, `liveCleanup.test.ts`; modificar `presence.test.ts`

**Solo lectura que necesita:** `src/lib/firebase.ts` (`rtdb`), `src/lib/errors.ts`, todo lo de A4a; prototipos en `.superpowers/e4/design/tmp-interactivity/web/src/lib/` (más antiguos: la spec manda).

**Interfaces:**
- Consume: `REACTION_COUNT`, `type QuickStatusValue`, `CLAP_MAX_PER_WRITE` (A1a); `type CheerState` (A1b); `type ReactionIndex`, `REACTION_COOLDOWN_MS`, `STATUS_DEBOUNCE_MS`, `CLAP_FLUSH_MS`, `REACTION_MAX_AGE_MS`, `CLAP_MAX_AGE_MS`, `CHEER_GRACE_MS`, `startServerClock`, `serverNow`, `isRealtimeConnected`, `isServerClockSettled`, `cheerLevel` (A4a); el hecho «los `child_added` iniciales llegan antes que el primer `value`» comprobado por A1a en el emulador.
- Produce:

```ts
// src/features/participant/reactions.ts, quickStatus.ts, claps.ts, presence.ts
export function createReactionSender(sessionId: string, uid: string): { send(e: ReactionIndex): boolean; stop(): void };
export function createQuickStatusSender(sessionId: string, uid: string): { set(value: QuickStatusValue, h: number, v: number): void; stop(): void };
export function useOwnQuickStatus(sessionId: string, uid: string | null): { s: QuickStatusValue; h: number; v: number } | null;
export function createClapSender(sessionId: string, uid: string, cheerId: number): { tap(): void; stop(): void };
export function startPresence(sessionId: string, uid: string): () => void;   // sin cambio de firma; clave de conexión de dos hexadecimales
// src/features/projector/useReactionStream.ts, useCheerMeter.ts
export function useReactionStream(sessionId: string, active: boolean, onReaction: (e: ReactionIndex) => void, isFull: () => boolean): void;
export function useCheerMeter(sessionId: string, cheer: CheerState | null, audience: number): { level: number; peak: number; running: boolean } | null;
// src/features/presenter/quickStatusCounts.ts, useQuickStatusCounts.ts, usePresenceCount.ts, liveCleanup.ts
export type QuickStatusTotals = { pregunta: number; perdido: number; listo: number };
export function countQuickStatus(value: unknown, h: number, v: number): QuickStatusTotals;
export function useQuickStatusCounts(sessionId: string, h: number, v: number, active: boolean): QuickStatusTotals;
export function usePresenceCount(sessionId: string): number;   // misma ruta y firma; confirma al estado como mucho cada 500 ms
export function clearQuickStatus(sessionId: string): Promise<void>;   // remove de liveSessions/{sid}/status; el rechazo se propaga (botón «Limpiar»)
export function clearLiveNodes(sessionId: string): void;              // remove de status, reactions y claps; sin esperar; los fallos se tragan
```
  - Rutas RTDB: `liveSessions/{sid}/reactions/{uid}`, `status/{uid}`, `claps/{uid}`, `presence/{uid}/{hh}`; `sessionStorage` `gs.cheerPeak.{sessionId}.{cheerId}`.
  - Decisión del plan (la spec dejaba el borrado dentro del panel): «Limpiar» y la limpieza final viven en `liveCleanup.ts`; así `ControlPage.test.tsx` simula ese módulo y no `firebase/database`.

**Pasos:** (cada bloque: prueba que falla → implementación → verde; todas estas pruebas usan el patrón de `presence.test.ts`: `vi.mock("firebase/database")` + `vi.mock("../../../src/lib/firebase", () => ({ rtdb: {} }))`)

- [ ] **Paso 1: emisores del teléfono y presencia.**

```ts
it("crear cualquiera de los tres emisores arranca el reloj de servidor", () => {});
it("reacción: escribe el nodo entero { e, at: serverTimestamp() } en liveSessions/S/reactions/u y devuelve true", () => {});
it("reacción: una por segundo; dentro del segundo devuelve false y no escribe", () => {});
it("reacción sin conexión RTDB: false, no escribe y no queda encolada al reconectar", () => {});
it("una escritura rechazada se pierde en silencio", () => {});
it("estado rápido: { s, h, v, at } con el (h, v) recibido; varias llamadas en 1500 ms dan una sola escritura con el último valor", () => {});
it("useOwnQuickStatus: null antes de la primera instantánea, el nodo después, null si se borra o llega mal formado, y sin uid no se suscribe", () => {});
it("aplausos: el primer toque sale en el acto con n: 1 y c = cheerId", () => {});
it("aplausos: 12 toques en la ventana siguiente dan una escritura con n: 8 a los 500 ms; lo que sobra se descarta", () => {});
it("aplausos: nunca más de una escritura por 500 ms; sin conexión los toques se descartan; stop cancela lo pendiente", () => {});
```
  `presence.test.ts`: el simulacro de `firebase/database` cambia `push` por `child: (r, key) => ({ path: `${r.path}/${key}` })`; las aserciones de ruta pasan a `expect(set.mock.calls[0][0].path).toMatch(/^liveSessions\/S1\/presence\/u1\/[0-9a-f]{2}$/)`; añadir `it("cada reconexión usa una clave nueva de dos hexadecimales", …)`. El resto de casos conserva su intención.
- [ ] **Paso 2: lectores del proyector.**

```ts
it("useReactionStream: no se suscribe con active falso y se desuscribe al apagarse", () => {});
it("descarta e fuera de 0..4 o no entero, at no numérico y |serverNow() - at| > 5000", () => {});
it("descarta todo con la pestaña oculta y cuando isFull() es verdadero", () => {});
it("por uid: como mucho una cada 600 ms y ráfaga de 5 que recupera una cada 2000 ms", () => {});
it("global: como mucho 12 por segundo", () => {});
it("onReaction recibe solo el índice (el uid no sale del gancho)", () => { /* mock.calls.every((c) => c.length === 1) */ });
it("useCheerMeter: sin cheer devuelve null; con cheer se suscribe a claps", () => {});
it("los hijos entregados antes del primer value no cuentan (solo se anota su at)", () => {});
it("una muestra cuenta si c === cheer.id, n es entero 1..8, su at es nuevo y |serverNow() - at| <= 1500", () => {});
it("cambiar endsAtMs (stopCheer) no vuelve a suscribir y deja el pico igual", () => {});
it("audiencia 0 al montar y 40 después → usa 40; no hay pico antes de conocer la audiencia ni antes de 1000 ms, ni con el reloj sin asentar", () => {});
it("al terminar devuelve { level: 0, peak, running: false } y se desuscribe 1000 ms después de endsAtMs", () => {});
it("el pico se guarda en sessionStorage gs.cheerPeak.S.7 y se restaura al montar", () => {});
it("si sessionStorage lanza al leer o escribir, el medidor funciona y conserva el pico en memoria", () => {});   // Review Focus 3
```
- [ ] **Paso 3: lectores del panel y limpieza.**

```ts
it("countQuickStatus cuenta solo el (h, v) actual, ignora «ninguno», nodos mal formados y valores desconocidos, y devuelve exactamente tres llaves", () => {});
it("countQuickStatus(null, 0, 0) → ceros", () => {});
it("useQuickStatusCounts: inactivo no se suscribe y devuelve ceros", () => {});
it("confirma al estado como mucho cada 500 ms y solo si cambió algún número", () => {});
it("al cambiar (h, v) recalcula con la última instantánea sin volver a suscribirse", () => {});
it("usePresenceCount cuenta los uid con al menos una conexión y confirma como mucho cada 500 ms; un error lo deja en 0", () => {});
it("clearQuickStatus borra liveSessions/S/status y propaga el rechazo", () => {});
it("clearLiveNodes borra status, reactions y claps, no espera y traga los fallos", () => {});
```
- [ ] **Paso 4: verificación.**

```bash
npx vitest run --config vitest.config.ts tests/unit/web/reactions.test.ts tests/unit/web/claps.test.ts tests/unit/web/quickStatus.test.tsx tests/unit/web/useReactionStream.test.tsx tests/unit/web/useCheerMeter.test.tsx tests/unit/web/quickStatusCounts.test.ts tests/unit/web/useQuickStatusCounts.test.tsx tests/unit/web/usePresenceCount.test.tsx tests/unit/web/liveCleanup.test.ts tests/unit/web/presence.test.ts
npx tsc --noEmit -p tsconfig.json 2>&1 | grep -E "^(src/features/participant/(presence|reactions|quickStatus|claps)\.|src/features/projector/(useReactionStream|useCheerMeter)\.|src/features/presenter/(usePresenceCount|quickStatusCounts|useQuickStatusCounts|liveCleanup)\.|tests/unit/web/(reactions|claps|quickStatus|useReactionStream|useCheerMeter|quickStatusCounts|useQuickStatusCounts|usePresenceCount|liveCleanup|presence)\.)"
grep -rnE "console\.(log|warn|error)|uid" src/features/projector/useReactionStream.ts src/features/presenter/useQuickStatusCounts.ts | grep -v "^.*://"
```
  Esperado: verde; sin líneas de tipos; en el último `grep`, `uid` solo aparece como clave de mapa local, nunca en un `console.*`, un `setState` ni un valor devuelto. Las pruebas de página (`ParticipantPage`, `ProjectorPage`, `ControlPage`), que ya simulan `presence` y `usePresenceCount`, **no** se ejecutan aquí: renderizan componentes que A2b puede estar reescribiendo; las ejecuta el coordinador al confirmar el lote.

**Hecho cuando:** lo anterior; ningún archivo de esta tarea importa de `ParticipantPage`, `ProjectorPage` ni `ControlPage`.
**Commit sugerido:** `feat: emisores y lectores de reacciones, estado rápido y aplausos; presencia acotada y limpieza`.

---

### Tarea B1a: Teléfono: /join y piezas

**Ola:** B · **Depende de:** A1a, A1b, A2a, A2b, A3a, A3b, A3c, A4a, A4b · **Emuladores:** no
**Secciones de la spec:** 9.8 (tabla «Teléfono»: filas `appEntered`, `joinPending` y `joinFailed`; las mismas tres filas de la tabla «De dónde sale cada evento»; «Cableado»: punto de `JoinPage` y frase final sobre `useOwnMember.loaded`), 9.10 (hueco «héroe» y fila `/join` de «Cada pantalla»), 10.3 (Teléfono), 10.4 (Teléfono y tabla de disparadores), 10.5 (Teléfono), 7.3 (pegatina), 7.6 (Campo), 11.1 (filas `/join`, `/join` enviando, `/join` con error, «Pegatina de equipo», «Enlaces del teléfono» y la de piezas nuevas), 11.6 (Teléfono), 13, 15.1 (fila `useOwnMember.test.tsx`), 17 (riesgo 16).
**Archivos propios:**
- Modificar: `src/features/participant/JoinPage.tsx`, `TeamBadge.tsx`, `PhoneLinks.tsx`, `useOwnMember.ts`
- Crear: `src/features/participant/ReactionBar.tsx`, `QuickStatusRow.tsx`, `ClapCard.tsx`
- Pruebas: ampliar `tests/unit/web/JoinPage.test.tsx`; cambiar `useOwnMember.test.tsx`; crear `ReactionBar.test.tsx`, `QuickStatusRow.test.tsx`, `ClapCard.test.tsx`, `TeamBadge.test.tsx`, `PhoneLinks.test.tsx`
- Borrar al final: `tests/unit/web/theme-scan-pending/B1a.txt`

**Solo lectura que necesita:** `shots/phone-waiting.png`, `components.png` y `mock.html`; `src/components/Layout.tsx` (da `.theme-dark` y `px-4`); `src/features/participant/ParticipantPage.tsx` (de B1b: quién usa hoy `TeamBadge`, `PhoneLinks` y `useOwnMember`); todo lo de «Consume».

**Interfaces:**
- Consume: `Geeky` (A3a); `useGeekyDirector`, `GEEKY_LINES` (solo en pruebas) (A3b); `prefersReducedMotion` (A3a); `Button`, `keyShapeClasses`, `ErrorBanner` (A2b); `REACTIONS`, `QUICK_STATUS_LABELS`, `type ReactionIndex`, `REACTION_COOLDOWN_MS`, `serverNow` (A4a); `createReactionSender`, `createQuickStatusSender`, `useOwnQuickStatus`, `createClapSender` (A4b); `QUICK_STATUSES` (A1a); `type CheerState`, `type Team` (A1b); `useNow`, `teamColor`.
- Produce:

```ts
// useOwnMember.ts
export interface OwnMember { teamId: string | null; alias: string | null; loaded: boolean }
// piezas que monta B1b
export function ReactionBar(props: { sessionId: string; uid: string }): JSX.Element;              // <nav aria-label="Reacciones" aria-live="off">
export function QuickStatusRow(props: { sessionId: string; uid: string; h: number; v: number }): JSX.Element;   // <div role="group" aria-label="Avisar al presentador" aria-live="off">
export function ClapCard(props: { sessionId: string; uid: string; cheer: CheerState; mascot?: ReactNode }): JSX.Element;   // tarjeta aria-live="off"
// TeamBadge.tsx y PhoneLinks.tsx: mismas firmas que hoy
```
  - Nombres accesibles (e2e): botones «Enviar reacción: Aplauso | Me encanta | Me da risa | Me sorprende | Buenísimo»; «Tengo una pregunta», «Me perdí», «Listo» con `aria-pressed`; «Aplaudir». Textos: «Avisar al presentador», «¡Aplaude!», «Quedan N s».
  - Pegatina (`TeamBadge`): `<span …><b aria-hidden="true">N</b><span class="truncate …">Equipo N · Nombre</span></span>`; entra con `motion-safe:animate-stamp`.
  - `/join`: un `[data-geeky]` con `data-size="lg"`, o `md` si `(max-height: 700px)` casa al montar.

**Pasos:**

- [ ] **Paso 1: `useOwnMember`.** Cambiar las aserciones de `useOwnMember.test.tsx:28-49` como dice 15.1 (`loaded: false` en `:28`, `:35`, `:43`, `:49`; `true` en `:31`, `:33`, `:46`) y verlas fallar; implementar `loaded`.
- [ ] **Paso 2: piezas nuevas, pruebas primero** (simulan `src/lib/serverClock` y los emisores de A4b).

```ts
// ReactionBar.test.tsx
it("nav «Reacciones» con cinco botones nombrados y el emoji aria-hidden", () => {});
it("un toque llama a send(índice); durante 1000 ms las cinco teclas llevan aria-disabled y no el atributo disabled, y un toque se ignora", () => {});
it("crea un emisor por (sessionId, uid) y lo detiene al desmontar", () => {});
// QuickStatusRow.test.tsx
it("grupo «Avisar al presentador» con tres botones aria-pressed=false", () => {});
it("tocar «Me perdí» llama a set('perdido', h, v) y lo deja pulsado; tocarlo otra vez envía 'ninguno'", () => {});
it("al cambiar (h, v) ningún botón queda pulsado", () => {});
it("al volver al (h, v) donde se marcó, vuelve a estar pulsado", () => {});                                   // Review Focus 4
it("al montar con un nodo propio de este (h, v) arranca pulsado; si el nodo se borra («Limpiar») se suelta", () => {});   // Review Focus 4
// ClapCard.test.tsx
it("botón «Aplaudir» con «¡Aplaude!» y «Quedan 7 s» en un solo nodo con numerals", () => { /* serverNow simulado; Math.ceil */ });
it("cada toque llama a tap(); un emisor por cheer.id, detenido al cambiar o desmontar", () => {});
it("no hay role=timer ni «¡Tiempo!» y la tarjeta lleva aria-live=off", () => {});
```
- [ ] **Paso 3: `TeamBadge.test.tsx` y `PhoneLinks.test.tsx` (fallan), luego los dos componentes** (11.1, filas «Pegatina de equipo» y «Enlaces del teléfono»; 7.3).

```ts
// TeamBadge.test.tsx
it("pegatina: número en <b aria-hidden> y «Equipo N · Nombre» en su propio span con truncate; /^Equipo [1-8] · / encuentra un solo elemento", () => {});
it("un nombre de equipo de 40 caracteres sigue en ese mismo span, con truncate, y el número queda fuera", () => {});   // Review Focus 2
it("entra con motion-safe:animate-stamp, usa teamColor(index) con tinta y contorno edge, y ninguna clase de la paleta por defecto", () => {});
// PhoneLinks.test.tsx
it("cada enlace es una tecla quieta a todo el ancho de 56 px con travel", () => { /* clases de keyShapeClasses("lg") + w-full min-h-14 */ });
it("el texto sigue siendo «Etiqueta ↗» con «↗» como primer hijo aria-hidden", () => {});
```
- [ ] **Paso 4: `JoinPage.test.tsx` (casos nuevos fallan), luego `JoinPage.tsx`** (11.1 filas `/join`; `useGeekyDirector("phone", "neutral", "join", { screen: "join", controlsNearby: false })`; emite `appEntered` al montar, `joinPending` a los 800 ms de `pending` y `joinFailed` en el `catch`).

```ts
it("Geeky héroe: un [data-geeky] lg con data-action=greet sobre el título y globo below", () => {});
it("a los 800 ms de enviar, sigue pendiente → thinking; un fallo → shake junto al ErrorBanner", () => {});
it("en un teléfono bajo (max-height: 700px) Geeky es md con el globo al lado", () => {});
it("el tamaño se decide al montar: cambiar la altura después no cambia data-size", () => {});   // Review Focus 5
it("el botón deshabilitado no usa opacidad y los campos llevan focus-ring", () => {});
```
  Las pruebas existentes del archivo no cambian (etiquetas, «Unirme», `?code=`).
- [ ] **Paso 5:** borrar `tests/unit/web/theme-scan-pending/B1a.txt` (regla 10). **Verificación:**

```bash
npx vitest run --config vitest.config.ts tests/unit/web/JoinPage.test.tsx tests/unit/web/useOwnMember.test.tsx tests/unit/web/ReactionBar.test.tsx tests/unit/web/QuickStatusRow.test.tsx tests/unit/web/ClapCard.test.tsx tests/unit/web/TeamBadge.test.tsx tests/unit/web/PhoneLinks.test.tsx tests/unit/web/projectorRoute.test.tsx tests/unit/web/geekyLines.test.ts
npx tsc --noEmit -p tsconfig.json 2>&1 | grep -E "^(src/features/participant/(JoinPage|TeamBadge|PhoneLinks|useOwnMember|ReactionBar|QuickStatusRow|ClapCard)\.|tests/unit/web/(JoinPage|useOwnMember|ReactionBar|QuickStatusRow|ClapCard|TeamBadge|PhoneLinks)\.)"
```
  más el barrido de tokens de la regla 3 sobre los siete archivos de `src/` de esta tarea. Esperado: verde, sin líneas. `projectorRoute.test.tsx` (de A3c) y `geekyLines.test.ts` (de A3b) se ejecutan solo como lectura: el primero importa `routes.tsx`, que carga `JoinPage` de forma estática (un efecto al importar el módulo lo rompería); el segundo barre tus localizadores (regla 7).

**Hecho cuando:** lo anterior. **Comprobación visual del coordinador** (Vite, sin sesión; teléfono a 390 × 844 y a 360 × 640): `/join` con Geeky lila de `lg` centrado sobre el título, campo del código como pozo grande y «Unirme» como tecla; a 360 × 640 con poca altura, Geeky `md` con el globo al lado y el campo del código visible sin desplazar. Con movimiento reducido, la pose quieta de `greet` se lee bien (riesgo 16). Una vez con movimiento permitido: Geeky saluda una sola vez y queda quieto; al llegar el chunk no hay salto ni doble imagen, y al terminar el saludo las pupilas no saltan al pasar al reposo (spec 9.5, regla 3). Ningún objetivo táctil bajo 44 px.
**Commit sugerido:** `feat: /join con Geeky, pegatina de equipo y piezas de reacciones, estado rápido y aplauso`.

---

### Tarea B1b: Teléfono: página en vivo

**Ola:** B · **Depende de:** A1a, A1b, A2a, A2b, A3a, A3b, A3c, A4a, A4b, B1a · **Emuladores:** no
**Secciones de la spec:** 9.8 (tabla «Teléfono», tabla de `screen`, tabla «De dónde sale cada evento», «Cableado» y `baseMood`), 9.10 (huecos del teléfono y tabla «Cada pantalla»), 9.9 (fila «El teléfono»), 10.3 (Teléfono), 10.4 (Teléfono), 10.5 (Teléfono), 10.6, 10.7, 10.8, 11.1 (todas las filas salvo las de `/join`, las de «Entrada: …» y «Enviar»), 11.6 (Teléfono), 7.5 (escenografía), 7.6 (Confirmación), 8.4 (mecha en el teléfono), 8.5, 8.6, 13, 15 (segundo párrafo: `vi.mock`), 15.2 (fila de las pruebas de página), 17 (riesgo 16).
**Archivos propios:**
- Modificar: `src/features/participant/ParticipantPage.tsx`, `SlideCard.tsx`
- Crear: `src/features/participant/WaitingRoom.tsx`, `LiveView.tsx`, `ActivityView.tsx` (los tres salen de `ParticipantPage.tsx`, que queda con la página y sus retornos tempranos), `usePhoneGeeky.ts`
- Pruebas: ampliar `tests/unit/web/ParticipantPage.test.tsx`; crear `usePhoneGeeky.test.tsx`
- Custodia sin cambios: `src/features/participant/useOwnResponse.ts`
- Borrar al final: `tests/unit/web/theme-scan-pending/B1b.txt`

**Solo lectura que necesita:** `shots/phone-waiting.png`, `phone-waiting-small.png`, `phone-quiz.png`, `phone-quiz-small.png`, `phone-feedback.png`, `components.png` y `mock.html`; `src/components/Layout.tsx`; `src/interactions/registry.tsx`, `typeLabels.ts`; las piezas de B1a; todo lo de «Consume».

**Interfaces:**
- Consume: `Geeky`, `GeekyProps`, `buzz`, `prefersReducedMotion` (A3a); `useGeekyDirector`, `deriveRoomEvents`, `baseMood`, `type RoomEvent`, `type RoomSnapshot`, `type GeekyDirection`, `GEEKY_LINES` (solo en pruebas), `useClockMoments` (A3b); `Button`, `Card`, `Countdown`, `RoomClock`, `TimerFuse`, `ErrorBanner`, `Ribbon`, `Chip`, `Scenery`, `Confetti`, `Scoreboard` con `ownTeamId`, `MobileInputProps.answered` (A2b); `reactionsActive`, `quickStatusActive`, `useCheerRunning`, `useRoomEffect`, `serverNow`, `isServerClockSettled` (A4a); `startPresence` (A4b); `ReactionBar`, `QuickStatusRow`, `ClapCard`, `TeamBadge`, `PhoneLinks`, `useOwnMember` con `loaded` (B1a); `type CheerState`, `type PublicState` (A1b); `pickClock`, `useNow`, `TYPE_LABEL`.
- Produce (interno a la superficie; lo fijan las pruebas y el e2e):

```ts
// usePhoneGeeky.ts — firma de la spec 9.8 (PhoneGeekySlot, usePhoneGeeky)
// componentes
export function SlideCard(props: { slide: Slide; hint: boolean; mascot?: ReactNode }): JSX.Element;
export function WaitingRoom(props: { alias: string | null; timer: PublicState["timer"]; connection: Connection; teams: Team[] | null; teamId: string | null; mascot: ReactNode }): JSX.Element;
// ActivityView gana: mascot?: ReactNode; onSent(value: ResponseValue): void; emit(...events: RoomEvent[]): void; y pasa `answered` a MobileInput
```
  - Textos (e2e): «Conectado», «Tu equipo», «Mientras tanto, toca a Geeky.», «Quiz · N puntos», «Quiz · respuesta revelada»; Geeky de la sala de espera con nombre accesible «Saludar a Geeky».
  - Tarjeta de la tabla: contenedor `aria-live="off"` con `<Scoreboard ownTeamId={teamId} />`.

**Pasos:**

- [ ] **Paso 1: `usePhoneGeeky.test.tsx` (falla), luego el gancho.**

```ts
it("slot por pantalla: gone, error, connecting, ended → hero; lobby → lobby; live → cheer si corre el aplausómetro, status si hay actividad, si no slide; FORBIDDEN → null", () => {});
it("emite la señal de entrada al cambiar de pantalla y los eventos de deriveRoomEvents al cambiar el estado", () => {});
it("controlsNearby con actividad abierta editable o aplausómetro en curso", () => {});
it("connectionLost solo tras 1500 ms seguidos sin conexión; connecting no cuenta", () => {});
it("timeUp vibra una vez (buzz('timeUp')) y timerLast10 lleva relevant", () => {});
it("la segunda pasada de StrictMode no vuelve a emitir", () => {});
it("un error del oyente con el estado ya leído emite error sin cambiar de slot (reacciona el Geeky del hueco actual)", () => {});
```
- [ ] **Paso 2: `ParticipantPage.test.tsx`.** Añadir al inicio los `vi.mock` de `src/lib/serverClock` (`serverNow: () => Date.now()`, `isServerClockSettled: () => true`, `isRealtimeConnected: () => true`, `startServerClock: () => undefined`), `src/features/participant/reactions`, `quickStatus`, `claps` y `src/lib/haptics`. Casos nuevos (todas las pruebas existentes siguen pasando sin tocar sus aserciones):

```ts
it("conectando, sala de espera, fin y sesión borrada: un solo [data-geeky] con running, waving, waving y shrug", () => {});
it("sala de espera: Geeky xl tocable «Saludar a Geeky», ficha «Conectado» solo con conexión, pista «Mientras tanto, toca a Geeky.», sin animate-pulse", () => {});
it("sala de espera con equipo: tarjeta «Tu equipo» con la pegatina y la misión", () => {});
it("en vivo sin actividad: un Geeky md en la fila de slide; con actividad abierta sin responder: ninguno", () => {});
it("al resolverse el envío: Geeky sm en la fila de estado con nod, hermano del role=status y nunca dentro; vibra y trae la confirmación a la vista", () => { /* scrollIntoView({ block: "nearest", behavior: "smooth" }); "auto" con movimiento reducido */ });
it("el globo, si hay texto, pertenece a GEEKY_LINES del momento", () => {});
it("el teléfono ignora slide.geeky", () => { /* slide.geeky { action: "celebrate", say: "Frase del deck" } → data-action !== "celebrate" y el DOM no contiene la frase */ });
it("veredicto del quiz con la respuesta recién enviada: celebrate si acertó, adjust si falló; cinta «Quiz · respuesta revelada»", () => {});
it("recargar con los resultados ya visibles no da veredicto de Geeky", () => {});                 // Review Focus 4
it("barra «Reacciones»: solo en vivo, encendidas, sin actividad abierta y sin aplausómetro; nunca en la sala de espera ni al terminar", () => {});
it("con la actividad abierta hay un único botón cuyo nombre contiene «Enviar»", () => { /* getAllByRole("button", { name: /Enviar/ }) length 1 */ });
it("«Avisar al presentador» solo en vivo, después de la tarjeta y antes de «Tu misión»", () => {});
it("botón «Aplaudir» solo con la ronda en curso, presente en el primer render si ya corría, encima de todo lo demás", () => {});
it("confeti (24 piezas) al llegar effect con la página abierta; no al cargar con él", () => {});
it("slide de tabla: tarjeta aria-live=off con la tabla y una sola fila data-own", () => {});
it("cabecera: surface opaca sin backdrop-blur, un solo role=timer y la mecha debajo solo cuando hay total", () => {});
it("pantalla de error (sin estado y con error del oyente): Geeky lg con failed sobre el ErrorBanner y la tecla «Reintentar»", () => {});
it("a los 1500 ms de un envío pendiente Geeky pasa a thinking en la fila de estado; si el envío falla, failed junto al ErrorBanner y nunca dentro", () => {});
it("estado público sin slide: no hay SlideCard y la fila de Geeky es el hermano siguiente del párrafo «Mira la pantalla principal»", () => {});
it("la pegatina de la cabecera y la de la tarjeta «Tu equipo» son TeamBadge: /^Equipo [1-8] · / sigue encontrando un solo elemento por pegatina", () => {});
it("«Reconectando…» es una ficha warning con role=status y el Geeky del hueco actual no está dentro", () => {});
```
- [ ] **Paso 3: implementar la superficie** siguiendo 11.1 fila a fila y 9.10. Decisiones que las pruebas no determinan: `ParticipantPage` llama a `usePhoneGeeky` y a `useRoomEffect` antes de sus retornos tempranos (el `onFire` monta el confeti y llama a `emit({ type: "celebrate" })`), crea **un** `<Geeky {...direction} />` con las propiedades del hueco (`hero`: `size="lg" balloon="below"`; `lobby`: `size="xl" balloon="below" interactive ambient="calm" onPoke={(count, total) => emit({ type: "poked", count, total })}`; `slide` y `cheer`: `size="md"`; `status`: `size="sm"`) y lo entrega al hueco; guarda `lastSent`; sin `uid` no dibuja barra, fila ni tarjeta de aplauso; `ownOptionId` solo se calcula si la actividad es un quiz; `ActivityView` emite `sendingSlow` a los 1 500 ms de `pending` y `error` en el `catch` del envío. La barra de reacciones es el último elemento de la vista (`sticky bottom-0`). Migrar todas las clases a tokens (7.10) y `focus-ring`.
- [ ] **Paso 4:** borrar `tests/unit/web/theme-scan-pending/B1b.txt` (regla 10). **Verificación:**

```bash
npx vitest run --config vitest.config.ts tests/unit/web/ParticipantPage.test.tsx tests/unit/web/usePhoneGeeky.test.tsx tests/unit/web/projectorRoute.test.tsx tests/unit/web/geekyLines.test.ts
npx tsc --noEmit -p tsconfig.json 2>&1 | grep -E "^(src/features/participant/(ParticipantPage|SlideCard|useOwnResponse|WaitingRoom|LiveView|ActivityView|usePhoneGeeky)\.|tests/unit/web/(ParticipantPage|usePhoneGeeky)\.)"
```
  más el barrido de tokens de la regla 3 sobre `src/features/participant/{ParticipantPage,SlideCard,WaitingRoom,LiveView,ActivityView}.tsx` y `usePhoneGeeky.ts`. Esperado: verde, sin líneas. `ParticipantPage.test.tsx` renderiza las entradas y resultados reales de `src/interactions/**`, que B4a y B4b reescriben a la vez: si el primer marco de un fallo está ahí, es rojo ajeno (regla 3). `projectorRoute.test.tsx` y `geekyLines.test.ts`, solo como lectura (mismo motivo que en B1a).

**Hecho cuando:** lo anterior. **Comprobación visual del coordinador** (emuladores + Vite, teléfono a 390 × 844 y a 360 × 640, movimiento reducido): sala de espera como `phone-waiting.png` (Geeky sobre el título, pegatina girada, sin solapes a 360 × 640); quiz abierto con seis opciones como `phone-quiz-small.png` («Enviar» fijo abajo, la última opción visible al final del desplazamiento, sin barra de reacciones); veredicto como `phone-feedback.png`, con la pose quieta de `celebrate` legible (riesgo 16); slide sin actividad con fila de Geeky, fila «Avisar al presentador» y barra de cinco reacciones en color que cabe en 360 px; tarjeta del aplauso con el botón circular; tabla con el equipo propio resaltado; pantalla final con Geeky y dos bloques. En ninguna: texto cortado, control tapado por Geeky o por la barra, ni objetivo táctil bajo 44 px.
**Commit sugerido:** `feat: teléfono en vivo con Geeky, sistema «Tablero», reacciones, estado rápido, botón de aplauso y tabla de puntos`.

---

### Tarea B2: Proyector

**Ola:** B · **Depende de:** A1a, A1b, A2a, A2b, A3a, A3b, A3c, A4a, A4b · **Emuladores:** no
**Secciones de la spec:** 9.8 (tabla «Proyector», tabla de `screen`, tabla «De dónde sale cada evento», «Cableado»), 9.9 (reglas de slides de tabla y con actividad), 9.10 (huecos del proyector, `geekySlot`, `useDeckGutter`, tabla «Cada pantalla»), 10.3 (Proyector, Carril, Interruptor), 10.5 (audiencia, Medidor, tabla «Con»), 10.6, 7.2 (tamaños de proyector), 7.5 (slides por `data-layout`, escenografía), 7.9 (tabla de tamaños), 8.2 (`drop-in`, `tick`, `rise`, flotar), 8.5, 8.6, 11.2 completa, 11.6 (Proyector), 13 (medidor `role="meter"`, mínimo de 28 px en el proyector, carril `aria-hidden`), 14 (reglas 8, 9, 11), 15 (segundo párrafo), 15.2 (filas `useDeckGutter`/`geekySlot` y pruebas de página), 17 (riesgos 5, 8, 9).
**Archivos propios:**
- Modificar: `src/features/projector/ProjectorPage.tsx`, `Lobby.tsx`, `JoinBar.tsx`, `ClockChip.tsx`, `ResultsPanel.tsx`, `projector.css` (`RevealDeck.tsx`: **sin cambios**; su contrato T20 es intocable)
- Crear: `src/features/projector/useProjectorGeeky.ts`, `geekySlot.ts`, `useDeckGutter.ts`, `ReactionLane.tsx`, `CheerMeter.tsx`
- Pruebas: ampliar `tests/unit/web/ProjectorPage.test.tsx`; crear `geekySlot.test.ts`, `useDeckGutter.test.tsx`, `useProjectorGeeky.test.tsx`, `ReactionLane.test.tsx`, `CheerMeter.test.tsx` (`RevealDeck.test.tsx` no cambia y debe pasar)
- Borrar al final: `tests/unit/web/theme-scan-pending/B2.txt`

**Solo lectura que necesita:** `shots/proj-lobby.png`, `proj-results.png`, `proj-scoreboard.png`, `components.png`; `src/features/projector/Scoreboard.tsx` (A2b), `useReactionStream.ts`, `useCheerMeter.ts` (A4b), `src/features/presenter/usePresenceCount.ts` (A4b), `useResponses.ts` (custodia de B3a, sin cambios).

**Interfaces:**
- Consume: `Geeky`, `loadGeekyLive` (A3a); `useGeekyDirector`, `deriveRoomEvents`, `baseMood`, `useClockMoments`, tipos (A3b); `BrandLogo` (A3c); `Countdown`, `RoomClock`, `QrCode`, `ErrorBanner`, `Button`, `Scenery`, `Confetti`, `Scoreboard` (A2b); `REACTIONS`, `MAX_FLOATERS`, `reactionsActive`, `cheerRunning`, `useCheerRunning`, `useRoomEffect`, `serverNow` (A4a); `useReactionStream`, `useCheerMeter`, `usePresenceCount` (A4b); `motionMs`, `prefersReducedMotion`, `canAnimate` (A3a); clase `.projector-root`, `.board`, `--reaction-lane` (A2a).
- Produce:

```ts
// geekySlot.ts — la spec fija la firma; el plan añade `previous` para la histéresis
export type ProjectorGeekySlot = "stage" | "panel" | "bar";
export const MIN_STAGE_GUTTER_PX = 152;
export const STAGE_EXIT_GUTTER_PX = 136;
export function pickProjectorSlot(input: { panel: "none" | "side" | "wide" | "scoreboard"; gutterPx: number; meter: boolean; previous?: ProjectorGeekySlot }): ProjectorGeekySlot;
// useDeckGutter.ts — firma de la spec 9.10
// useProjectorGeeky.ts — entrada de la spec 9.8. Decisión del plan: devuelve también `emit` (la spec devuelve solo `direction`, pero «Celebrar» nace en el onFire de useRoomEffect y tiene que entrar a la misma cola)
export function useProjectorGeeky(input: { state: PublicState | null; screen: "connecting" | "lobby" | "live" | "ended" | "gone" | "forbidden" | "error"; connected: number; responses: { count: number; loaded: boolean } }): { direction: GeekyDirection; emit: (...events: RoomEvent[]) => void };
// componentes
export function Lobby(props: { title: string; url: string; code: string; timer: { endsAtMs: number; totalSec: number } | null; connected: number; mascot?: ReactNode }): JSX.Element;   // ya no recibe sessionId ni llama a usePresenceCount
export function JoinBar(props: { url: string; code: string; responses: number | null; mascot?: ReactNode }): JSX.Element;
export function ScoreboardPanel(props: { title: string; scoreboard: ScoreboardData; teams: Team[] | null; clock: ReactNode; mascot?: ReactNode }): JSX.Element;
export function ReactionLane(props: { sessionId: string; active: boolean }): JSX.Element;      // aria-hidden, [data-reaction-lane], discos [data-reaction="<e>"]
export function CheerMeter(props: { level: number; peak: number; running: boolean; endsAtMs: number }): JSX.Element;   // role="meter"
```
  - DOM para pruebas y e2e: todo contenedor `fixed inset-0` del proyector lleva `projector-root`; la raíz en vivo lleva `data-reactions="on|off"`; el medidor es `role="meter"` con `aria-label="Aplausómetro"`, `aria-valuemin="0"`, `aria-valuemax="100"`, `aria-valuenow`, `data-peak`, `data-running`, 24 `[data-cell]`; Geeky en `stage`, sala y pantalla completa con `data-size="stage"`, en barra y panel con `data-size="md"`. Textos: «Apunta la cámara de tu teléfono», «Aplausómetro», «Quedan N s», «Ronda terminada», «Pico de esta ronda: N».

**Pasos:**

- [ ] **Paso 1: `geekySlot.test.ts` y `useDeckGutter.test.tsx` (fallan), luego el código.**

```ts
it("tabla de puntos → panel; medidor → bar; panel lateral o ancho → bar", () => {});
it("tabla de puntos con medidor → bar", () => expect(pickProjectorSlot({ panel: "scoreboard", gutterPx: 300, meter: true })).toBe("bar"));
it("sin panel: 152 px → stage; 151 → bar", () => {});
it("histéresis: desde stage sigue en stage con 136 y cae a bar con 135; desde bar no sube con 151", () => {});
it("mide borde derecho del contenedor − borde derecho de .reveal .slides", () => { /* getBoundingClientRect simulados: 1280 y 1050 → 230 */ });
it("0 si no hay .slides o no existe ResizeObserver", () => {});
it("vuelve a medir, en un solo requestAnimationFrame, al cambiar el tamaño, al aparecer .slides y al cambiar su atributo style", () => {});
it("la limpieza desconecta los observadores y cancela el fotograma pendiente", () => {});
```
- [ ] **Paso 2: `ReactionLane.test.tsx` y `CheerMeter.test.tsx` (fallan), luego los componentes** (`ReactionLane.test` simula `useReactionStream` y captura su `onReaction` e `isFull`).

```ts
it("el carril es aria-hidden, no recibe eventos de puntero y lleva data-reaction-lane", () => {});
it("una reacción pinta un disco data-reaction con el emoji de REACTIONS en la fuente de emoji", () => {});
it("el disco se quita a los 1420 ms por temporizador; con movimiento reducido queda quieto 900 ms y se quita", () => {});
it("isFull() es verdadero con 24 discos y el número 25 no se pinta", () => {});
it("pasa active a useReactionStream y, al apagarse, los discos en pantalla terminan su tiempo", () => {});
it("medidor: role=meter «Aplausómetro» con aria-valuenow, data-peak y data-running", () => {});
it("24 celdas: con level 50 hay 12 encendidas; las seis últimas usan accent; la celda del pico va marcada en inverse", () => {});
it("«Quedan 7 s» mientras corre y «Ronda terminada» después; «Pico de esta ronda: 60»; cada uno en un nodo con numerals", () => {});
it("el texto nunca dice resultado, puesto ni ganador", () => {});
```
- [ ] **Paso 3: `useProjectorGeeky.test.tsx` (falla), luego el gancho.**

```ts
it("emite la señal de entrada de cada pantalla (connecting, lobbyEntered, sessionEnded, sessionGone, error)", () => {});
it("arrival solo cuando sube el conteo; el primer valor es la línea base", () => {});
it("responsesArriving cuando crece count tras loaded, con base por actividad", () => {});
it("screen forbidden: ánimo base curious y ninguna señal", () => {});
it("controlsNearby siempre false; deriva cheerRound de useCheerRunning", () => {});
it("timerLast10 y timeUp salen de useClockMoments con la hora que eligió pickClock", () => {});
it("devuelve un emit estable (la misma función entre renders) que entra a la misma cola", () => { /* emit({ type: "celebrate" }) → direction.action === "celebrate" */ });
```
- [ ] **Paso 4: `ProjectorPage.test.tsx`.** Añadir `vi.mock` de `src/lib/serverClock`, `src/features/projector/useReactionStream` y `useCheerMeter`. Casos nuevos (los existentes no cambian sus aserciones):

```ts
it("conectando, sala de espera, fin, sesión borrada, cuenta equivocada y otro fallo: un solo [data-geeky][data-size=stage] con tech-network, greet, waving, shrug, idle (ánimo curious) y failed", () => {});
it("la sala de espera sin documento de sesión es la pantalla «Conectando…» con el mismo Geeky", () => {});
it("en vivo en jsdom (margen 0) Geeky va en la barra con data-size=md y sin globo; con tabla de puntos, en la cabecera del panel", () => {});
it("Geeky nunca lleva role=img ni role=status, y sigue habiendo un solo role=status con la franja de equipos", () => {});
it("un slide con geeky hace que data-action sea su acción; en un slide de tabla se ignora; un id desconocido no da señal", () => {});
it("sala de espera: logo GuateGeeks en línea, «Apunta la cámara de tu teléfono», el conteo viene de usePresenceCount de la página y Lobby no lo llama", () => {});
it("fin: «Gracias» entero en su h1, título y logo; en vivo no hay logo", () => {});
it("data-reactions=on con reacciones activas y off si están apagadas; el carril solo existe en vivo", () => {});
it("ReactionLane recibe active=false con las reacciones apagadas y no se monta en la sala de espera ni al terminar", () => {});
it("con cheer en el estado hay medidor con los valores de useCheerMeter y Geeky pasa a la barra; sin cheer no hay medidor", () => {});
it("confeti de 48 piezas al llegar effect con la página abierta; no al cargar con él", () => {});
it("al llegar effect con la página abierta Geeky pasa a data-action=celebrate; al cargar con él, no", () => {});
it("«N conectados» y «N respuestas» se remontan con key = valor, llevan motion-safe:animate-tick y siguen siendo un solo nodo de texto", () => {});
it("pide el chunk de Geeky al montar solo si existe IntersectionObserver, y un rechazo no deja una promesa sin manejar", () => { /* vi.mock de src/components/geeky/loadGeekyLive: sin IntersectionObserver → 0 llamadas; con installIntersectionObserver → 1; con loadGeekyLive rechazando, ningún unhandledrejection */ });
it("el hueco no cambia mientras direction.action no es idle: se aplica en el siguiente reposo", () => { /* con una señal activa (slide con geeky), abrir la tabla de puntos no mueve a Geeky de la barra a la cabecera del panel hasta que data-action vuelve a idle */ });
it("la ficha del reloj sigue en [data-clock-chip], fuera del aside, y no se dibuja mecha en el proyector", () => {});
it("los contenedores a pantalla completa llevan projector-root y ninguno usa backdrop-blur", () => {});
```
- [ ] **Paso 5: implementar** 11.2 fila a fila. Reglas de la spec que fijan las pruebas del paso 4: `loadGeekyLive()` al montar solo si `typeof IntersectionObserver === "function"`, con el rechazo tragado (`void loadGeekyLive().catch(() => undefined)`); el hueco de Geeky se recalcula solo cuando `direction.action === "idle"`; «N conectados» y «N respuestas» llevan `key={valor}` y `motion-safe:animate-tick`; el `onFire` es `useRoomEffect(state, (effect) => { setConfetti(effect.id); emit({ type: "celebrate" }); })`. Lo que las pruebas no determinan: `usePresenceCount(sessionId)`, `useRoomEffect`, `useProjectorGeeky` y `useCheerMeter` se llaman arriba de `ProjectorPage`, antes de los retornos tempranos; las teclas del código de la sala de espera entran con `motion-safe:animate-drop-in motion-safe:stagger` una sola vez y el panel de resultados con `motion-safe:animate-rise`; el contenedor del deck recibe `padding-inline-start: var(--reaction-lane)` y el panel ancho el mismo desplazamiento solo con `data-reactions="on"`; `projector.css`: layouts de 7.5 en `em`, máscaras con `black` (no `#000`), tablero con `--pattern-pegboard`, sin la regla jade lateral.
- [ ] **Paso 6:** borrar `tests/unit/web/theme-scan-pending/B2.txt`. **Verificación:**

```bash
npx vitest run --config vitest.config.ts tests/unit/web/ProjectorPage.test.tsx tests/unit/web/RevealDeck.test.tsx tests/unit/web/geekySlot.test.ts tests/unit/web/useDeckGutter.test.tsx tests/unit/web/useProjectorGeeky.test.tsx tests/unit/web/ReactionLane.test.tsx tests/unit/web/CheerMeter.test.tsx tests/unit/web/geekyLines.test.ts
npx tsc --noEmit -p tsconfig.json 2>&1 | grep -E "^(src/features/projector/(ProjectorPage|Lobby|JoinBar|ClockChip|ResultsPanel|RevealDeck|useProjectorGeeky|geekySlot|useDeckGutter|ReactionLane|CheerMeter)\.|tests/unit/web/(ProjectorPage|RevealDeck|geekySlot|useDeckGutter|useProjectorGeeky|ReactionLane|CheerMeter)\.)"
grep -rnE "quickStatus|/status" src/features/projector
```
  más el barrido de tokens sobre `src/features/projector/*.{tsx,css}`. Esperado: verde; sin líneas; el último `grep` sin líneas (el proyector nunca se suscribe al estado rápido). `ProjectorPage.test.tsx` renderiza los resultados reales de `src/interactions/**`, que B4b reescribe a la vez: si el primer marco de un fallo está ahí, es rojo ajeno (regla 3). `geekyLines.test.ts` (A3b) se ejecuta solo como lectura (regla 7).

**Hecho cuando:** lo anterior. **Comprobación visual del coordinador** (emuladores + Vite; 1920 × 1080 y 1280 × 720; movimiento reducido): sala de espera como `proj-lobby.png` (logo arriba a la izquierda, teclas crema del código, QR sobre loseta blanca recta con dos bloques detrás, «N conectados» en verde, Geeky con su globo al pie de la columna izquierda); un slide de cada layout (`title`, `section`, `statement`, `content`) con Geeky en el margen derecho (`[data-size="stage"]` a 1280 × 720) y el carril de reacciones a la izquierda sin tocar el texto; panel lateral como `proj-results.png` con Geeky en la barra; tabla como `proj-scoreboard.png` con Geeky en la cabecera sin recortar; medidor del Aplausómetro sobre la barra de unión tapando solo el quinto inferior; «Gracias» con logo y dos bloques. En ninguna: texto bajo un bloque, Geeky sobre el QR o sobre texto, emoji en contorno.
**Commit sugerido:** `feat: proyector con Geeky en su hueco, carril de reacciones, medidor del Aplausómetro y sistema «Tablero»`.

---

### Tarea B3a: Panel del presentador

**Ola:** B · **Depende de:** A1a, A1b, A2a, A2b, A3a, A3b, A3c, A4a, A4b · **Emuladores:** no
**Secciones de la spec:** 10.1 (tabla de controles del panel y los tres párrafos que la siguen), 10.4 (Panel, privacidad), 10.5 (línea de «Momentos»), 10.9 (limpieza al terminar, `ConnectedCount`), 11.3 (todas las filas del panel: de «Panel: "Conectando…"» a «Lateral código»), 9.8 («Presentador»), 9.10 (filas «No»), 7.3 (herramienta clara: contorno), 7.10, 8.6 (herramientas del presentador), 11.6 (Panel), 13, 15 (segundo párrafo), 15.2 (fila `ControlPage`).
**Archivos propios:**
- Modificar: `src/features/presenter/ControlPage.tsx`, `ModerationPanel.tsx`, `PaceClock.tsx`, `ScoreboardPreview.tsx`, `SlideNavigator.tsx`, `TeamsCard.tsx`, `TimerControls.tsx`
- Crear: `src/features/presenter/MomentsControls.tsx`, `QuickStatusCounts.tsx`, `ConnectedCount.tsx`
- Custodia sin cambios: `src/features/presenter/textGroups.ts`, `useMembers.ts`, `useQuizResponses.ts`, `useResponses.ts`
- Pruebas: ampliar `tests/unit/web/ControlPage.test.tsx`; crear `MomentsControls.test.tsx`, `QuickStatusCounts.test.tsx`, `ConnectedCount.test.tsx`; deben seguir pasando sin cambios `ModerationPanel.test.tsx`, `SlideNavigator.test.tsx`, `TeamsCard.test.tsx`, `TimerControls.test.tsx`, `useMembers.test.tsx`, `useQuizResponses.test.tsx`, `useResponses.test.tsx`
- Borrar al final: `tests/unit/web/theme-scan-pending/B3a.txt`

**Solo lectura que necesita:** `shots/components-light.png`; `src/features/presenter/usePresenceCount.ts`, `useQuickStatusCounts.ts`, `liveCleanup.ts` (A4b); `src/features/projector/Scoreboard.tsx` (A2b); `src/features/sessions/*` (custodia de B3b, sin cambios).

**Interfaces:**
- Consume: `Button`, `keyShapeClasses`, `buttonClasses`, `Card`, `Chip`, `Ribbon`, `ErrorBanner`, `QrCode`, `RoomClock`, `Scoreboard` (A2b); `useCheerRunning`, `serverNow`, `QUICK_STATUS_LABELS` (A4a); `useQuickStatusCounts`, `usePresenceCount`, `clearQuickStatus`, `clearLiveNodes` (A4b); `QUICK_STATUSES` (A1a); `type CheerState` (A1b); `type SessionStatus`, `type ActivityPhase`, `AppError` y `useNow`, que ya existen. El panel no monta a Geeky ni su versión estática: la marca de la barra superior la pone `Layout`.
- Produce:

```ts
export function MomentsControls(props: { cheer: CheerState | null; status: SessionStatus; activityPhase: ActivityPhase; pending: boolean; run(command: string, params?: Record<string, unknown>): void }): JSX.Element;
export function QuickStatusCounts(props: { sessionId: string; h: number; v: number; disabled: boolean; onError(message: string): void }): JSX.Element;
export function ConnectedCount(props: { sessionId: string }): JSX.Element;   // «Conectados (aprox.): N» en un solo nodo; único lugar del panel que llama a usePresenceCount
```
  - Textos y marcado (e2e): casilla «Reacciones en el proyector»; botones «Aplausómetro 10 s», «Aplausómetro 20 s», «Terminar ahora», «Quitar medidor», «Celebrar», «Limpiar»; títulos «Momentos» y «Estado de la sala»; `<ul aria-label="Estado de la sala">` con tres `<li class="numerals">` de texto «Tengo una pregunta: N», «Me perdí: N», «Listo: N»; línea «Quedan N s» / «Aplausómetro en pantalla».

**Pasos:**

- [ ] **Paso 1: componentes hoja, pruebas primero** (`vi.mock` de `src/lib/serverClock`, `useQuickStatusCounts`, `usePresenceCount`, `liveCleanup`).

```ts
// MomentsControls.test.tsx
it("cada botón envía exactamente su comando", () => {
  // «Aplausómetro 10 s» → run("startCheer", { seconds: 10 }); «Aplausómetro 20 s» → { seconds: 20 }; «Terminar ahora» → run("stopCheer"); «Quitar medidor» → run("clearCheer"); «Celebrar» → run("celebrate")
});
it("habilitados según la tabla de 10.1", () => {
  // aplausómetros: en vivo y activityPhase !== "open"; «Terminar ahora»: solo con la ronda en curso; «Quitar medidor»: con cheer !== null; «Celebrar»: en vivo; todos deshabilitados con pending
});
it("con cheer en curso muestra «Quedan N s»; terminado, «Aplausómetro en pantalla»; sin cheer, nada", () => {});
// QuickStatusCounts.test.tsx
it("lista «Estado de la sala» con tres li numerals de un solo nodo de texto", () => { /* { pregunta: 0, perdido: 2, listo: 1 } → «Tengo una pregunta: 0», «Me perdí: 2», «Listo: 1» */ });
it("«Limpiar» llama a clearQuickStatus(sessionId) y queda deshabilitado mientras la promesa está pendiente", () => {});
it("si falla, llama a onError con new AppError('UNAVAILABLE').message", () => {});
it("pasa (h, v) y active a useQuickStatusCounts y nunca pinta un uid", () => {});
// ConnectedCount.test.tsx
it("«Conectados (aprox.): 2» en un solo nodo de texto", () => {});
```
- [ ] **Paso 2: `ControlPage.test.tsx`.** Añadir los `vi.mock` de `src/lib/serverClock`, `src/features/presenter/useQuickStatusCounts` y `src/features/presenter/liveCleanup` (decisión del plan: sustituye al simulacro de `firebase/database` que cita la spec 15). Casos nuevos:

```ts
it("casilla «Reacciones en el proyector»: marcada por defecto (también sin el campo), envía setReactions con el valor contrario, vale en la sala de espera y en vivo", () => {});
it("«Momentos» y «Estado de la sala» solo se dibujan con la sesión en vivo", () => {});
it("desde el panel, cada control de «Momentos» llama a controlSession con su comando y la revisión actual", () => {});
it("«Aplausómetro 10 s» está deshabilitado con la actividad abierta", () => {});
it("limpieza final: al pasar a ended desde lobby o desde live se llama a clearLiveNodes(sessionId); también al resolverse con éxito el comando end, aunque la instantánea con ended aún no haya llegado; nunca al cargar una sesión ya finalizada", () => {});
it("un fallo de «Limpiar» aparece en el ErrorBanner de fallos del panel", () => {});
it("el panel no monta Geeky animado ni llama a useCheerMeter", () => { /* document.querySelector("[data-geeky]") === null */ });
it("la isla «Slide actual» sigue siendo theme-dark con fondo canvas y cinta para el kicker", () => {});
```
  No cambian y deben pasar tal cual: `:171-178` (todo control deshabilitado con `pending`, ahora también los nuevos) y `:335-343` (botones activos en la sala de espera: ningún botón nuevo se dibuja ahí).
- [ ] **Paso 3: implementar** las filas del panel de 11.3, una a una, con la migración de 7.10. Regla de la spec 10.9 que fija la prueba del paso 2: la limpieza final compara el `status` anterior con un `ref` (la primera instantánea no cuenta) **y además** se llama al resolverse con éxito el comando `end`. Lo que las pruebas no determinan: «Momentos» y «Estado de la sala» son dos `SidePart` tras «Cronómetro» y se renumeran las clases `order-*` siguientes; puntos de equipo de `ModerationPanel` y `TeamsCard` y barras de la vista previa con `border-2 border-edge`; `SlideNavigator`: slide actual `bg-inverse text-on-inverse`; pastillas de estado con `Chip`.
- [ ] **Paso 4:** borrar `tests/unit/web/theme-scan-pending/B3a.txt` (regla 10). **Verificación:**

```bash
npx vitest run --config vitest.config.ts tests/unit/web/ControlPage.test.tsx tests/unit/web/MomentsControls.test.tsx tests/unit/web/QuickStatusCounts.test.tsx tests/unit/web/ConnectedCount.test.tsx tests/unit/web/ModerationPanel.test.tsx tests/unit/web/SlideNavigator.test.tsx tests/unit/web/TeamsCard.test.tsx tests/unit/web/TimerControls.test.tsx tests/unit/web/useMembers.test.tsx tests/unit/web/useQuizResponses.test.tsx tests/unit/web/useResponses.test.tsx tests/unit/web/projectorRoute.test.tsx tests/unit/web/geekyLines.test.ts
npx tsc --noEmit -p tsconfig.json 2>&1 | grep -E "^(src/features/presenter/(ControlPage|ModerationPanel|PaceClock|ScoreboardPreview|SlideNavigator|TeamsCard|TimerControls|MomentsControls|QuickStatusCounts|ConnectedCount|textGroups|useMembers|useQuizResponses|useResponses)\.|tests/unit/web/(ControlPage|MomentsControls|QuickStatusCounts|ConnectedCount|ModerationPanel|SlideNavigator|TeamsCard|TimerControls|useMembers|useQuizResponses|useResponses)\.)"
grep -rn "components/geeky/" src/features/presenter
```
  más el barrido de tokens de la regla 3 sobre los diez `.tsx` de esta tarea. Esperado: verde; sin líneas; el último `grep` sin líneas (el panel no monta a Geeky). `ControlPage.test.tsx` renderiza los resultados reales de `src/interactions/**`, que B4b reescribe a la vez: si el primer marco de un fallo está ahí, es rojo ajeno (regla 3). `projectorRoute.test.tsx` (A3c) y `geekyLines.test.ts` (A3b), solo como lectura.

**Hecho cuando:** lo anterior. **Comprobación visual del coordinador** (emuladores + Vite, 1440 × 900 y 390 × 844 para el panel en estrecho): panel en la sala de espera y en vivo como `components-light.png` (tarjetas blancas con borde `line`, isla oscura «Slide actual», teclas con jerarquía, rellenos de equipo con contorno de 2 px, «Momentos» y «Estado de la sala» bajo «Cronómetro»); foco violeta visible con Tab. Nada se mueve salvo teclas al pulsar y barras al crecer.
**Commit sugerido:** `feat: panel con Momentos, Estado de la sala, interruptor de reacciones y tokens de herramienta`.

---

### Tarea B3b: Páginas compartidas, reportes y marca

**Ola:** B · **Depende de:** A1a, A1b, A2a, A2b, A3a, A3b, A3c, A4a, A4b · **Emuladores:** no
**Secciones de la spec:** 11.4 (filas `Layout`, 404 y «Próximamente»), 11.1 (fila «Inicio `/`»), 11.2 (filas «Cargando proyector…» y «Error de carga»), 11.3 (filas «"Cargando…", inicio de sesión con Google», «Mis presentaciones, importación, mis sesiones» y «Reportes»), 9.2 (solo la expresión que `Layout` pasa a `dismissSplash`, para conservarla), 9.10 (filas de la barra superior y «Cargando proyector…»), 7.10, 8.6 (último punto: ningún envoltorio alrededor de `<Outlet />`), 11.6 (General), 13, 14 (regla 11), 15.1 (fila `themeTokens.test.tsx`), 15.2 (fila `PresentationsPage`).
**Archivos propios:**
- Modificar: `src/components/Layout.tsx` (clases y marca; el efecto de A3c se conserva tal cual), `src/pages/pages.tsx`, `src/features/reports/ReportsPage.tsx`, `src/features/presentations/PresentationsPage.tsx`
- Custodia sin cambios: `src/features/reports/download.ts`, `useAllResponses.ts`; `src/features/presentations/useMySessions.ts`, `usePresentations.ts`; `src/features/auth/signIn.ts`, `useAuthUser.ts`; `src/features/sessions/usePublicState.ts`, `useSessionDoc.ts`, `useVersion.ts`
- Pruebas: cambiar `tests/unit/web/themeTokens.test.tsx`; ampliar `Layout.test.tsx`, `PresentationsPage.test.tsx`; deben seguir pasando sin cambios `ReportsPage.test.tsx`, `download.test.ts`, `useMySessions.test.tsx`
- Borrar al final: `tests/unit/web/theme-scan-pending/B3b.txt`

**Solo lectura que necesita:** `shots/components-light.png`; `src/components/geeky/GeekyStill.tsx` (A3a); `src/app/splash.ts` y `src/app/routes.tsx` (A3c); `src/features/presenter/textGroups.ts` (custodia de B3a, sin cambios; lo importa `ReportsPage`).

**Interfaces:**
- Consume: `Button`, `keyShapeClasses`, `buttonClasses`, `Card`, `Chip`, `ErrorBanner` (A2b); `GeekyStill` (A3a; **nunca** `Geeky`: en las herramientas no se pide el chunk de Live); `dismissSplash`, ya cableado en `Layout.tsx` (A3c); `parsePresentation` con `geeky` (A1b).
- Produce:
  - `Layout`: raíz `bg-canvas`; marca `GeekyStill tight` (alto `--geeky-mark`) a la izquierda de «Geek Slides», oculta en `/s/*` y `/present/*`; ningún envoltorio nuevo alrededor de `<Outlet />`.
  - `ProjectorLoading` (`pages.tsx`): `GeekyStill` en una caja `size-(--geeky-lg)` sobre el `<p role="status">`.
  - Inicio: el enlace «Unirme a una sesión» usa `keyShapeClasses("lg")` más `bg-primary text-ink`.

**Pasos:**

- [ ] **Paso 1: `themeTokens.test.tsx`, `Layout.test.tsx` y `PresentationsPage.test.tsx` (los casos nuevos fallan).**

```ts
// themeTokens.test.tsx: en los dos casos que quedan, "focus-visible:ring-secondary" → "focus-visible:focus-ring"; siguen bg-primary, text-ink y «sin indigo»
it("«Cargando proyector…» lleva el Geeky estático y no el animado", () => { /* un [data-geeky-still] dentro de una caja con la clase size-(--geeky-lg), ningún [data-geeky], y el role="status" con su texto exacto */ });
// Layout.test.tsx (se añaden a los cuatro de A3c, que no cambian)
it("la marca quieta de Geeky está en /, /presentations, /control/x y 404, y no en /s/x ni /present/x", () => { /* [data-geeky-still] */ });
it("fondo canvas en los dos contextos; theme-dark en /join y /s/*; sin barra en /join", () => {});
it("ningún ancestro de <Outlet /> lleva transform, filter, will-change ni overflow-hidden", () => {});
// PresentationsPage.test.tsx
it("un deck con geeky pasa la validación del cliente y se sube", () => {});
it("una acción de Geeky desconocida muestra el problema y no sube nada", () => { /* «acción de Geeky desconocida»; callFunction no llamado */ });
```
  Los dos casos nuevos de `PresentationsPage.test.tsx` construyen el deck (con y sin `geeky`) **dentro de la prueba**: ninguna aserción puede depender de que un slide de `examples/presentacion-demo.json` no tenga `geeky`, porque C1 se lo añade a `slide-01` y puede estar corriendo a la vez.
- [ ] **Paso 2: implementar** 11.4 (`Layout`, 404, «Próximamente»), la fila «Inicio» de 11.1, las dos de 11.2 y las tres de 11.3 citadas arriba, con la migración de 7.10. El efecto de `dismissSplash` de `Layout.tsx` no se toca.
- [ ] **Paso 3:** borrar `tests/unit/web/theme-scan-pending/B3b.txt` (regla 10). **Verificación:**

```bash
npx vitest run --config vitest.config.ts tests/unit/web/themeTokens.test.tsx tests/unit/web/Layout.test.tsx tests/unit/web/PresentationsPage.test.tsx tests/unit/web/ReportsPage.test.tsx tests/unit/web/download.test.ts tests/unit/web/useMySessions.test.tsx tests/unit/web/projectorRoute.test.tsx tests/unit/web/geekyLines.test.ts
npx tsc --noEmit -p tsconfig.json 2>&1 | grep -E "^(src/features/(reports|presentations|auth|sessions)/|src/pages/|src/components/Layout|tests/unit/web/(themeTokens|Layout|PresentationsPage|ReportsPage|download|useMySessions)\.)"
grep -rn "components/geeky/Geeky\"" src/features/reports src/features/presentations src/features/auth src/pages src/components/Layout.tsx
```
  más el barrido de tokens de la regla 3 sobre `src/components/Layout.tsx`, `src/pages/pages.tsx`, `ReportsPage.tsx` y `PresentationsPage.tsx`. Esperado: verde; sin líneas; el último `grep` sin líneas (solo `GeekyStill` en las herramientas). `ReportsPage.test.tsx` renderiza resultados de `src/interactions/**` (B4b, a la vez): rojo ajeno si falla ahí (regla 3). `projectorRoute.test.tsx` y `geekyLines.test.ts`, solo como lectura.

**Hecho cuando:** lo anterior. **Comprobación visual del coordinador** (Vite; 1440 × 900 y 390 × 844): inicio, «Mis presentaciones», reportes y 404 sobre fondo `canvas` claro, con la marca de Geeky junto a «Geek Slides» y tarjetas `surface` con borde `line`; «Cargando proyector…» con el Geeky estático sobre el texto; `/join` y `/s/*` siguen oscuros y sin marca en `/s/*`; foco violeta visible con Tab. Nada se mueve salvo teclas al pulsar.
**Commit sugerido:** `feat: herramientas claras con tokens y marca quieta de Geeky; validación de geeky al importar`.

---

### Tarea B4a: Interacciones: entradas

**Ola:** B · **Depende de:** A1a, A1b, A2a, A2b, A3a, A3b, A3c, A4a, A4b · **Emuladores:** no
**Secciones de la spec:** 7.3 (paleta categórica y reglas de equipo), 7.6 (Opción, regla de marcado, Etiqueta, Campo), 7.7, 7.8, 8.2 (`drop-in`, escalonado, `travel`, elegir, `stamp`), 8.5 (filas «Se abre una actividad» y «Elegir y enviar»), 8.6, 11.1 (filas «Entrada: …» y «Enviar»), 13 (color nunca solo, objetivos táctiles), 15.1 (fila `themeTokens.test.tsx` en lo del quiz, y del párrafo «No cambian»: `ScaleInput.test.tsx:24` y `Quiz.test.tsx:21-29`), 17 (riesgos 17 y 22).
**Archivos propios:**
- Modificar: `src/interactions/multiple-choice/MobileInput.tsx`, `quiz/MobileInput.tsx`, `scale/MobileInput.tsx`, `free-text/MobileInput.tsx`, `word-cloud/MobileInput.tsx`, `pin/MobileInput.tsx`, `pin/Plane.tsx`, `team-vote/MobileInput.tsx`, `team-link/MobileInput.tsx`
- Custodia sin cambios: `src/interactions/registry.tsx`, `typeLabels.ts`, `scale/values.ts`
- Pruebas: cambiar `tests/unit/web/themeTokensInputs.test.tsx`; crear `MultipleChoiceInput.test.tsx`; ampliar `ScaleInput.test.tsx`, `FreeTextInput.test.tsx`, `WordCloudInput.test.tsx` y, **solo en su `describe` de `MobileInput`**, `Quiz.test.tsx`, `Pin.test.tsx`, `TeamVote.test.tsx`, `TeamLink.test.tsx` (los `describe` de resultados de esos cuatro archivos son de B4b, que corre después)
- Borrar al final: `tests/unit/web/theme-scan-pending/B4a.txt`

**Solo lectura que necesita:** `shots/phone-quiz.png`, `phone-quiz-small.png`, `components.png`; `src/interactions/charts/palette.ts` y `src/lib/teamColors.ts` (A2a); `src/components/SubmitBar.tsx` (A2b); `src/interactions/pin/PinResults.tsx` (de B4b: también usa `Plane`).

**Interfaces:**
- Consume: `SubmitBar({ disabled, sticky, once })`, `Button`, `keyShapeClasses`, `MobileInputProps.answered` (A2b); `seriesColor` (A2a); `teamColor`; tokens y utilidades de A2a (`bg-well`, `border-edge`, `focus-ring`, `motion-safe:animate-drop-in`, `motion-safe:animate-stamp`, `motion-safe:stagger`, `rounded-key`, `shadow-key-sm`).
- Produce (contrato de marcado; las firmas de `MobileInput` y de `Plane` no cambian):
  - **Opción** (opción múltiple y quiz): `<label style={{ "--option-color": seriesColor(i), "--i": i }}>` con el `input` nativo `sr-only`, un `<span aria-hidden="true" data-letter="A">` **vacío** (la letra sale de `before:content-[attr(data-letter)]`), el rótulo en su `<span>` (único nodo de texto del `<label>`) y el aro/✓ en SVG o CSS `aria-hidden`.
  - **«Enviar»:** todas las entradas usan `<SubmitBar disabled={…} sticky={…} once={!activity.allowUpdate} />`; `sticky` es `!answered` en opción múltiple, quiz, escala, voto y pin, y siempre `false` en texto libre, nube de palabras y enlace. Ningún `MobileInput` pinta su propio botón «Enviar».

**Pasos:**

- [ ] **Paso 1: aserción existente que cambia (15.1); verla fallar.**

```ts
// themeTokensInputs.test.tsx
expect(label.className).toContain("has-[:checked]:bg-(--option-color)");
expect(label.className).toContain("has-[:focus-visible]:focus-ring");
```
- [ ] **Paso 2: pruebas nuevas de marcado (fallan).**

```ts
// Quiz.test.tsx (describe "Quiz MobileInput") y MultipleChoiceInput.test.tsx (nuevo; mismos casos para opción múltiple)
it("el label de cada opción solo contiene su rótulo; la letra es un span vacío aria-hidden con data-letter", () => {
  // label.textContent === "Antigua"; label.querySelector("[data-letter='A']")!.textContent === ""; getByLabelText("Antigua") sigue funcionando
});
it("cada opción lleva su color de serie en --option-color y mide al menos 66 px", () => { /* style.getPropertyValue("--option-color") === seriesColor(i); clase min-h-[66px] */ });
it("cada opción entra con motion-safe:animate-drop-in y motion-safe:stagger, con --i = su índice", () => { /* el tope de 4 lo pone la utilidad stagger; ninguna clase animate-* sin motion-safe: */ });
it("un rótulo de 80 caracteres sin espacios parte la línea sin empujar el aro", () => { /* el span del rótulo lleva min-w-0 y break-words */ });   // Review Focus 2
it("«Enviar» va en SubmitBar: fijo mientras no se ha respondido y en flujo después", () => { /* answered ausente → [data-sticky="true"]; answered → "false" */ });
it("sin allowUpdate muestra «Solo puedes responder una vez.»", () => {});
// ScaleInput.test.tsx
it("≤ 11 valores: teclas de 56 px con radio nativo sr-only; la elegida en primary; el label sigue conteniendo solo el valor", () => {});
it("> 11 valores: range con «Elige un valor» / «Valor: N» en numerals", () => {});
it("la escala usa SubmitBar fijo", () => {});
// FreeTextInput.test.tsx, WordCloudInput.test.tsx, TeamLink.test.tsx (describe "team-link MobileInput")
it("usa SubmitBar en flujo aunque no se haya respondido (entrada con teclado)", () => { /* [data-sticky="false"] */ });
// Pin.test.tsx (describe "Pin MobileInput")
it("el pin es accent con contorno edge y entra con stamp; role=application y la ayuda no cambian", () => {});
// TeamVote.test.tsx (describe "team-vote MobileInput")
it("cada tecla de equipo lleva su color, tinta y el número aria-hidden; el nombre accesible sigue siendo «Equipo N · Nombre»; la propia va deshabilitada con «Tu equipo»", () => {});
```
- [ ] **Paso 3: implementar** las filas «Entrada: …» y «Enviar» de 11.1 con las piezas de 7.6, en este orden: opción múltiple y quiz → escala → texto libre, nube, enlace → pin (`Plane.tsx`) → voto. Clases que fijan las pruebas existentes y no cambian: `ScaleInput.test.tsx:24` y `Quiz.test.tsx:21-29` (el `<label>` solo contiene el rótulo). Ningún componente de esta tarea monta a Geeky.
- [ ] **Paso 4:** borrar `tests/unit/web/theme-scan-pending/B4a.txt` (regla 10). **Verificación:**

```bash
npx vitest run --config vitest.config.ts tests/unit/web/MultipleChoiceInput.test.tsx tests/unit/web/Quiz.test.tsx tests/unit/web/ScaleInput.test.tsx tests/unit/web/FreeTextInput.test.tsx tests/unit/web/WordCloudInput.test.tsx tests/unit/web/Pin.test.tsx tests/unit/web/TeamVote.test.tsx tests/unit/web/TeamLink.test.tsx tests/unit/web/themeTokensInputs.test.tsx tests/unit/web/geekyLines.test.ts
npx tsc --noEmit -p tsconfig.json 2>&1 | grep -E "^(src/interactions/([a-z-]+/MobileInput|pin/Plane|registry|typeLabels|scale/values)\.|tests/unit/web/(MultipleChoiceInput|Quiz|ScaleInput|FreeTextInput|WordCloudInput|Pin|TeamVote|TeamLink|themeTokensInputs)\.)"
grep -rn ">Enviar<" src/interactions
```
  más el barrido de tokens de la regla 3 sobre los nueve archivos modificados. Esperado: verde; sin líneas; el último `grep` sin líneas (el botón «Enviar» solo existe en `SubmitBar`). En `Quiz`, `Pin`, `TeamVote` y `TeamLink.test.tsx` los `describe` de resultados siguen con sus aserciones de hoy y deben seguir en verde: B4b todavía no ha empezado.

**Hecho cuando:** lo anterior. **Comprobación visual del coordinador** (emuladores + Vite; teléfono a 390 × 844 y 360 × 640): quiz abierto como `phone-quiz.png` (fichas con tecla de letra de color y aro vacío; la elegida entera de su color con ✓; «Enviar» fijo abajo y la última opción visible al final del desplazamiento); escala de 1 a 5 como fila de teclas; pin sobre el plano; voto entre equipos con la tecla propia deshabilitada; texto libre con «Enviar» en flujo y sin taparse con el teclado. Ningún objetivo táctil bajo 44 px.
**Commit sugerido:** `feat: entradas con las piezas de «Tablero» (opciones que se llenan de color, teclas de escala, Enviar compartido)`.

---

### Tarea B4b: Interacciones: resultados y gráficas

**Ola:** B · **Depende de:** A1a, A1b, A2a, A2b, A3a, A3b, A3c, A4a, A4b, B4a · **Emuladores:** no
**Secciones de la spec:** 7.3 (paleta categórica y reglas de equipo), 7.6 (Barras, Etiqueta), 7.7, 8.2 (crecer, `stamp`, escalonado), 8.5 (filas «Resultados en el proyector», «Quiz revelado, acertó» y «Quiz revelado, falló»), 8.6, 11.1 (filas «Resultados en el teléfono» y «Veredicto del quiz»), 11.2 (filas de paneles de resultados, «Dona, histograma, nube…» y «Galería de entregas»), 11.3 (fila «Resultados (privados)»), 13 (color nunca solo), 15.1 (filas `ResultsBars`/`Quiz`/`TeamVote` y `Donut`, y del párrafo «No cambian»: `ScaleResults.test.tsx:88-93`).
**Archivos propios:**
- Modificar: `src/interactions/multiple-choice/ResultsBars.tsx`, `quiz/QuizResults.tsx`, `scale/ScaleResults.tsx`, `free-text/TextList.tsx`, `word-cloud/WordCloud.tsx`, `pin/PinResults.tsx`, `team-vote/TeamVoteResults.tsx`, `team-link/TeamGallery.tsx`, `charts/Donut.tsx`, `charts/Histogram.tsx`
- Pruebas: cambiar `tests/unit/web/ResultsBars.test.tsx`, `Donut.test.tsx` y, en su `describe` de resultados, `Quiz.test.tsx` y `TeamVote.test.tsx`; ampliar el `describe` de resultados de `TeamLink.test.tsx`; deben pasar sin cambios `ScaleResults.test.tsx`, `TextList.test.tsx`, `WordCloud.test.tsx` y el `describe("PinResults")` de `Pin.test.tsx`
- Borrar al final: `tests/unit/web/theme-scan-pending/B4b.txt`

**Solo lectura que necesita:** `shots/phone-feedback.png`, `proj-results.png`, `components.png`, `components-light.png`; `src/interactions/charts/palette.ts` y `src/lib/teamColors.ts` (A2a); `src/interactions/pin/Plane.tsx` (B4a).

**Interfaces:**
- Consume: `seriesColor`, `NOW_COLOR`, `BEFORE_COLOR`, `textColorOnDark` (A2a); `teamColor`; tokens y utilidades de A2a (`bg-well`, `bg-success`, `bg-line-strong`, `border-edge`, `motion-safe:animate-stamp`, `motion-safe:animate-rise`).
- Produce (contrato de marcado; las firmas de `Results` no cambian):
  - **Barras:** `[data-track]` (pozo) y `[data-bar]` con ancho en % y color en `style`, en `ResultsBars`, `QuizResults` y `TeamVoteResults` (esta gana `data-bar`); las clases exactas están en el paso 1.
  - **Quiz revelado:** `<p role="status">` con «¡Correcto!» o «La respuesta era …»; si acertó, «+N» y «puntos» (`activity.config.points`); etiquetas «Correcta» y «Tu respuesta».
  - **Dona:** `circle[data-outline]` con `stroke="var(--color-edge)"`.

**Pasos:**

- [ ] **Paso 1: aserciones existentes que cambian (15.1); verlas fallar.**

```ts
// ResultsBars.test.tsx:56-71
expect(track.className).toContain("bg-well"); expect(track.className).toContain("h-[1em]"); expect(track.className).toContain("p-[0.12em]");
expect(bars[0]!.className).toContain("rounded-full"); expect(bars[0]!.className).not.toContain("border-current");
// se conservan: width en %, seriesColor(i) en style, "motion-safe:transition-[width]" y not.toMatch(/slate|indigo/)
// Quiz.test.tsx:70-80 — pista igual; barra correcta "bg-success", las demás "bg-line-strong"
// TeamVote.test.tsx:92-98 — pista igual; la barra es [data-bar] con "border-edge" (border-2)
// Donut.test.tsx:32-37
expect(container.querySelectorAll("svg circle[data-outline][stroke='var(--color-edge)']")).toHaveLength(2);
```
- [ ] **Paso 2: pruebas nuevas de marcado (fallan).**

```ts
// ResultsBars.test.tsx y TeamVote.test.tsx (describe "TeamVoteResults")
it("las barras crecen con las tres clases de «crecer», todas con motion-safe:", () => { /* motion-safe:transition-[width] motion-safe:duration-(--duration-slow) motion-safe:ease-standard; ninguna clase transition* / duration* sin prefijo */ });
it("«Más votada» entra con motion-safe:animate-stamp y sigue siendo un solo elemento con su texto entero", () => {});
// Quiz.test.tsx (describe "QuizResults")
it("quiz revelado, acertó: «¡Correcto!» en role=status, «+100» y la palabra «puntos», etiqueta «Tu respuesta» en la fila elegida y «Correcta» en la correcta; el «✓ » sigue siendo texto aria-hidden", () => { /* «puntos» se comprueba con textContent del bloque, nunca con getByText("puntos") (regla 7) */ });
it("quiz revelado, falló: «La respuesta era …» sin clases de danger en el titular", () => {});
// TeamLink.test.tsx (describe "TeamGallery")
it("«Sin entrega todavía» en muted y sin opacity-60; la tecla del número es aria-hidden", () => {});
```
- [ ] **Paso 3: implementar** resultados y gráficas (11.2, 7.6, y las filas «Resultados en el teléfono» y «Veredicto del quiz» de 11.1) en este orden: `ResultsBars`, `QuizResults`, `TeamVoteResults` → `Donut`, `Histogram` (solo colores de `palette.ts`; conserva `border-current/60`, `border-current/40`, `border-current`) → `WordCloud` (className exacto `dark-ctx:text-(--word-color)` sin cambio), `PinResults`, `TextList`, `TeamGallery`. Todos los resultados siguen midiendo en `em`. Ningún componente de esta tarea monta a Geeky.
- [ ] **Paso 4:** borrar `tests/unit/web/theme-scan-pending/B4b.txt` (regla 10). **Verificación:**

```bash
npx vitest run --config vitest.config.ts tests/unit/web/ResultsBars.test.tsx tests/unit/web/Donut.test.tsx tests/unit/web/ScaleResults.test.tsx tests/unit/web/TextList.test.tsx tests/unit/web/WordCloud.test.tsx tests/unit/web/Quiz.test.tsx tests/unit/web/Pin.test.tsx tests/unit/web/TeamVote.test.tsx tests/unit/web/TeamLink.test.tsx tests/unit/web/geekyLines.test.ts
npx tsc --noEmit -p tsconfig.json 2>&1 | grep -E "^(src/interactions/(multiple-choice/ResultsBars|quiz/QuizResults|scale/ScaleResults|free-text/TextList|word-cloud/WordCloud|pin/PinResults|team-vote/TeamVoteResults|team-link/TeamGallery|charts/(Donut|Histogram))\.|tests/unit/web/(ResultsBars|Donut|ScaleResults|TextList|WordCloud|Quiz|Pin|TeamVote|TeamLink)\.)"
```
  más el barrido de tokens de la regla 3 sobre los diez archivos modificados. Esperado: verde y sin líneas (los `describe` de `MobileInput` que escribió B4a siguen en verde y no se editan).

**Hecho cuando:** lo anterior. **Comprobación visual del coordinador** (emuladores + Vite): teléfono a 390 × 844 → veredicto como `phone-feedback.png`. Proyector a 1920 × 1080 → barras como `proj-results.png` (pista oscura, «Más votada» en crema, «12 · 39 %» junto), dona con contorno, histograma con trama «antes», nube con los ocho tonos, galería de entregas. Panel claro → mismos resultados con el paso profundo de la paleta, todos distinguibles sobre blanco.
**Commit sugerido:** `feat: resultados y gráficas con las piezas de «Tablero» (barras sobre pozo, veredicto del quiz, paleta de dos pasos)`.

---

### Tarea C1: Contenido (deck, demo, guía y README)

**Ola:** C · **Depende de:** A1b · **Emuladores:** no
Puede correr en cuanto termine A1b, a la vez que A3b, A4a, A4b y toda la ola B.
**Secciones de la spec:** 12.1, 12.2, 9.9 (fila «Guía para el deck»), 9.7 (lista de subcadenas vetadas), 10.9 (fila de la alerta de presupuesto en la tabla de riesgos residuales), 15.2 (fila `charla.test.ts`), 15.5 (paso 11, para el slide de demo), 16 completa (los seis pasos, la tabla «Si en cambio…» y la vuelta atrás: van al README).
**Archivos propios:**
- Modificar: `presentaciones/ia-en-tus-manos.json`, `examples/presentacion-demo.json`, `docs/charla/guia-del-facilitador.md`, `README.md`, `tests/unit/shared/charla.test.ts`

**Solo lectura que necesita:** `shared/src/geeky.ts` (Tarea 0), `shared/src/schema/presentation.ts` (A1b).

**Interfaces:**
- Consume: `parsePresentation`, `GEEKY_SLIDE_ACTIONS`, `GEEKY_SAY_MAX`, `orderSlides` de `shared/src/index`.
- Produce: deck con `geeky` en 20 slides (tabla de 12.1); demo con `"geeky": { "action": "waving", "say": "Hola. Qué bueno verlos." }` en `slide-01` (lo usa C2).

**Pasos:**

- [ ] **Paso 1: pruebas que fallan** en `charla.test.ts` (las existentes no cambian):

```ts
const EXPECTED: Record<string, { action: string; say?: string }> = { portada: { action: "greet", say: "Hola. Soy Geeky y hoy los acompaño." }, /* …las 20 filas de la tabla 12.1, tal cual… */ cierre: { action: "love", say: "Fue un gusto. Hasta la próxima." } };
it("el deck sigue siendo válido y tiene 52 slides", () => {});
it("exactamente los 20 slides de la tabla llevan geeky, con su acción y su frase", () => { /* Object.fromEntries(slides con geeky) toEqual EXPECTED */ });
it("cada say tiene como mucho 90 unidades y ninguna contiene una subcadena vetada", () => {
  // las 26 que enumera la spec 9.7, literales. No se usa la lista del guion del prototipo (e5-lines-check.mjs): trae "antes" y haría fallar el say de seccion-verificar
  const VETADAS = ["gracias", "entra en", "respuesta recibida", "ya respondiste", "mira la pantalla principal", "esperando a que empiece", "la actividad se cerró", "la sesión terminó", "entraste como", "correcto", "correcta", "respuestas", "conectado", "acertaron", "resultados", "tu misión", "tu equipo", "participante", "pts", "puesto", "conectando", "cargando", "enviando", "ya estás dentro", "ana", "ahora"];
});
it("no hay dos slides consecutivos con geeky cuyas acciones sean ambas de bucle", () => {
  const LOOPS = ["thinking", "searching", "review", "running", "listen", "writing", "tech-network", "tech-focus"];   // literal: esta prueba no importa código web
});
it("el deck de demo: solo slide-01 lleva geeky (waving, «Hola. Qué bueno verlos.») y sigue siendo válido", () => {});
```
- [ ] **Paso 2: editar los dos JSON.** Insertar la llave `geeky` **justo después de `title`** en cada slide (así el diff solo añade líneas). Nada más cambia.
- [ ] **Paso 3: guía del facilitador** con los añadidos de 12.2, sección por sección (incluida la comprobación de emoji en color en la máquina del proyector y «el pico no es un puntaje»), y quitar de «Por definir» lo que esta entrega resuelve. **README:** qué hay de nuevo (Geeky, reacciones, estado rápido, Aplausómetro, «Celebrar», tabla en el teléfono), el campo `geeky` por slide con el catálogo de acciones, `npm run check:bundle`, que `npm ci` necesita llegar a GitHub, y una sección **«Despliegue de la Entrega 4»** con la spec 16 completa, porque el despliegue queda fuera de este plan y el README es su único portador: la lista «Antes de desplegar»; los seis pasos tal cual (los tres comandos **separados** con sus banderas, «sin ninguna sesión en vivo», reimportar desde una pestaña del presentador recargada, la **alerta de presupuesto**, que es el único tope del costo de descarga de RTDB, y la prueba de humo con el equipo real del proyector); la tabla «Si en cambio…» con sus cinco filas; y el párrafo de vuelta atrás con sus dos efectos visibles. Solo documentación: esta tarea no despliega nada.
- [ ] **Paso 4: verificación.**

```bash
npx vitest run --config vitest.config.ts tests/unit/shared/charla.test.ts tests/unit/shared/presentation.test.ts tests/unit/shared/session.test.ts tests/unit/shared/interactions.test.ts
git diff --numstat presentaciones/ia-en-tus-manos.json examples/presentacion-demo.json
```
  Esperado: verde; en `--numstat` (solo lectura) la columna de líneas eliminadas es 0 en los dos archivos. Las tres últimas pruebas del comando son de A1b y leen `examples/presentacion-demo.json`: si alguna falla tras añadir `geeky` a `slide-01`, no se edita; se informa (regla 3). El coordinador vuelve a ejecutar `test:emu` al confirmar esta tarea (las pruebas de integración usan el mismo fixture).

**Hecho cuando:** lo anterior; la guía menciona «Momentos», «Estado de la sala», «Aplausómetro 10 s», «Quitar medidor» y «Celebrar» con sus minutos (140, 160, 161, 179); el README contiene «alerta de presupuesto», `--only database`, `--only functions` y `--only hosting` (`for s in "alerta de presupuesto" "--only database" "--only functions" "--only hosting"; do grep -qF -- "$s" README.md || echo "falta: $s"; done` → sin salida).
**Commit sugerido:** `feat: el deck y la guía usan a Geeky, el Aplausómetro y Celebrar`.

---

### Tarea C2: Extremo a extremo

**Ola:** C · **Depende de:** B1a, B1b, B2, B3a, B3b, B4a, B4b, C1 · **Emuladores:** sí
Única tarea que ejecuta Playwright.
**Secciones de la spec:** 2 (objetivos 1–10), 15.5 completa, 14 (regla 6 y tabla de presupuesto), 10.3 (contrato del localizador «Enviar»), 16 (lista «Antes de desplegar»), 17 (riesgos 3, 5, 21).
**Archivos propios:**
- Crear: `tests/e2e/interactividad.spec.ts`, `tests/e2e/geeky-motion.spec.ts`
- Modificar: `tests/e2e/helpers.ts` (solo añadir ayudas; `joinAs` y `signInPresenter` no cambian)

**Solo lectura que necesita:** los tres e2e existentes, `tests/e2e/flujo.spec.ts`, `entrega2.spec.ts` y `taller.spec.ts` (patrón de importar, crear sesión, abrir proyector y contextos Pixel 7; **no se editan**, como ningún archivo de producto), `examples/presentacion-demo.json` (C1), `playwright.config.ts` (Tarea 0).

**Interfaces:**
- Consume (DOM de la ola B): botones «Enviar reacción: Aplauso», «Me perdí», «Aplaudir», «Aplausómetro 20 s», «Aplausómetro 10 s», «Terminar ahora», «Quitar medidor», «Celebrar», «Limpiar», «Siguiente», «Anterior»; casilla «Reacciones en el proyector»; `nav` «Reacciones»; lista «Estado de la sala» con «Me perdí: N»; `[data-reaction-lane] [data-reaction="0"]`; `role="meter"` «Aplausómetro» con `data-running` y `data-peak`; `[data-effect="confetti"]`; `[data-geeky]` con `data-size`, `data-action`, `data-live`, `data-awake`; `[data-geeky-balloon]`; `#splash`; módulo `/src/components/geeky/geekyLive.ts` (lo sirve Vite).
- Produce: ayudas en `helpers.ts`:

```ts
export async function startDemoSession(browser: Browser): Promise<{ presenter: Page; projector: Page; code: string; close(): Promise<void> }>;   // importa examples/presentacion-demo.json, crea la sesión y abre el proyector a 1280 × 720
export async function phone(browser: Browser, code: string, alias: string, options?: { reducedMotion?: "reduce" | "no-preference" }): Promise<Page>;   // contexto Pixel 7 + joinAs
```

**Pasos:**

- [ ] **Paso 1: `interactividad.spec.ts`**, un `test` con `test.step` por cada uno de los 11 pasos de la spec 15.5, en ese orden y con esos localizadores. Aserciones que fijan valores: paso 1 `projector.locator('[data-geeky][data-size="stage"]')` visible; paso 2 `await expect(projector.locator('[data-reaction-lane] [data-reaction="0"]')).toBeVisible({ timeout: 2000 })` (objetivo 4 de la spec: «en menos de dos segundos»; el tiempo por defecto de `expect` es de 10 s); paso 4 `presenter.getByRole("list", { name: "Estado de la sala" })` contiene «Me perdí: 1», `projector.getByText("Me perdí")` tiene 0 elementos, y tras «Limpiar» «Me perdí: 0» y los tres botones del teléfono con `aria-pressed="false"`; paso 5 diez clics en «Aplaudir» y `Number(await meter.getAttribute("data-peak")) > 0` con `data-running="true"`; paso 7 en menos de 2 s `data-running="false"` y el **mismo** `data-peak`; paso 10 tras recargar, `[data-effect="confetti"]` con 0 elementos; paso 11 «Aplausómetro 10 s» deshabilitado en `slide-02`, el teléfono sin `[data-geeky]` ni `nav` «Reacciones», y al volver `toHaveAttribute("data-action", "waving")` y `[data-geeky-balloon]` con «Hola. Qué bueno verlos.».
- [ ] **Paso 2: `geeky-motion.spec.ts`** (contexto con `reducedMotion: "no-preference"`): en `/join`, `#splash` deja de existir; hay un `[data-geeky][data-live]` cuyo SVG vivo tiene algún `[fill='currentColor']`; aparece `[data-geeky][data-awake]` y en menos de 10 s deja de estar; `page.on("pageerror")` no recibió nada. Bloque de CPU (14, regla 6): sesión CDP con `Emulation.setCPUThrottlingRate { rate: 6 }`; con `page.evaluate` importar `/src/components/geeky/geekyLive.ts`, montar dos actores con las opciones de 9.4 (caja de 176 px con `zoom: 1` reproduciendo `celebrate`; caja de 72 px con `zoom: 1.3` reproduciendo `review`), muestrear los intervalos de `requestAnimationFrame` durante cada acción y exigir `p95 <= 33` ms y ningún intervalo `>= 100` ms.
- [ ] **Paso 3: tipos, barrido de localizadores y ejecución.**

```bash
export PATH=$HOME/.nvm/versions/node/v22.23.4/bin:$PATH; node -v >/dev/null 2>&1;
npx tsc --noEmit -p tsconfig.json 2>&1 | grep -E "^tests/e2e/"
npx vitest run --config vitest.config.ts tests/unit/web/geekyLines.test.ts
npm run test:e2e
```
  Esperado: el `grep` sin líneas; `geekyLines.test.ts` en verde (es de A3b y barre también los localizadores de los dos e2e nuevos contra el banco de frases: si choca uno tuyo, cámbialo según la regla 7; la prueba no se edita); los cinco archivos e2e en verde (`flujo`, `entrega2`, `taller`, `interactividad`, `geeky-motion`). Si falla uno de los tres existentes, **no se edita**: informar el localizador que falla y la tarea dueña del componente (tabla «Propiedad de archivos»). Si falla la puerta de CPU, no se relaja el umbral: informar las cifras (el plan B de 30 fps de la spec 14 sería una tarea nueva).

**Hecho cuando:** `npm run test:e2e` en verde; `ls -A tests/unit/web/theme-scan-pending 2>/dev/null | wc -l` da 0 (las ocho tareas borraron su lista; la carpeta puede seguir existiendo, vacía, o no existir); el informe incluye las cifras de la puerta de CPU. **Comprobaciones finales del coordinador** (no son de esta tarea): `npm run typecheck`, `npm run test:unit`, `npm run test:emu`, `npm run build` y `npm run check:bundle`.
**Commit sugerido:** `test: recorrido de interactividad y puerta de movimiento de Geeky de punta a punta`.

---

## Cobertura de la spec

| Sección de la spec | Tarea(s) |
|---|---|
| 2 Objetivos | C2 (recorrido e2e; el objetivo 4 con tope de 2 s); 10 lo cierra el coordinador con las suites completas |
| 3 No objetivos, 4 Anti-objetivos, 5 Garantías | Global Constraints; A1a (reglas: solo enteros y cuatro cadenas), A1b (datos), todas |
| 7.1–7.4, Anexos A y D | A2a |
| 7.5 Fondos y decoración | A2a (tablero), A2b (cinta, escenografía, tarjetas), B1b y B2 (dónde va), B2 (slides) |
| 7.6–7.8 Componentes, iconos, foco | A2b (base), B4a (opción, campo), B4b (barras, etiquetas), B1a, B1b, B2, B3a, B3b (uso) |
| 7.9 Logo | 0 (archivo), A3c (`prepareLogoSvg`, `BrandLogo`, splash), B2 (sala de espera y fin) |
| 7.10 Migración de clases | A2b, B1a, B1b, B2, B3a, B3b, B4a, B4b (cada una borra su lista de pendientes); A3c (`theme-color`) |
| 8.1 Tokens de movimiento | A2a; uso en A2b y ola B |
| 8.2 Transiciones con nombre | A2a (keyframes y utilidades); A2b (`travel`, `pop`, mecha, `drop-in` del podio, crecer en la tabla); B1a (`stamp` de la pegatina); B1b (`rise`, `drop-in`, `stamp` de la confirmación); B2 (`drop-in` del código, `tick`, `rise` del panel, flotar); B4a (`drop-in` escalonado de opciones, elegir); B4b (crecer, `stamp` de «Más votada»); A3c (splash) |
| 8.3 Movimiento desde JavaScript | A3a (`motion.ts`, Geeky, vibración), A2b (confeti), B2 (reacciones), B1b (`scrollIntoView`) |
| 8.4 Cronómetro y mecha | A2b; B1b (mecha en la cabecera) |
| 8.5 Coreografía por momento | A2b (tabla de puntos); B1a (`/join`, pegatina); B1b (sala de espera, enviar, veredicto, últimos 10 s, fin); B2 (sala del proyector, resultados, equipos, Aplausómetro, fin); B4a (se abre una actividad, elegir); B4b (resultados, quiz revelado) |
| 8.6 Lo que nunca se anima | B1b, B2, B3a, B4a, B4b (cada una en su superficie); B3b (`Layout` sin envoltorios alrededor de `<Outlet />`) |
| 9.1 Dependencia y build | 0 (dependencia y `vite.config.ts` final); A3a (frontera del chunk); A3c (cuerpo del plugin) |
| 9.2 Splash | A3c (0 deja el esqueleto del plugin) |
| 9.3 Archivos | A3a, A3b, A3c, B1b, B2 |
| 9.4–9.6 Envoltorio, controlador, globo | A3a; CSS en A2a |
| 9.7 Banco de frases, Anexo B | A3b; lista de vetadas también en C1 |
| 9.8 Director, cola, eventos | A3b; cableado en B1a (`JoinPage`), B1b (`usePhoneGeeky`, eventos locales de `ActivityView`) y B2 (`useProjectorGeeky`) |
| 9.9 Campo `geeky` por slide | 0 (catálogo), A1b (esquema y transporte), A3a (catálogo web), A3b y B2 (uso), B3b (validación al importar), C1 (deck) |
| 9.10 Dónde está Geeky | B1a (`/join`), B1b, B2, B3b (marca de la barra y «Cargando proyector…»); B3a (el panel no lo monta) |
| 10.1 Modelo de datos y comandos | A1a (rutas y constantes), A1b (estado y comandos), A4a (`src/lib/live.ts`); panel en B3a |
| 10.2 Reloj y predicados | A4a |
| 10.3 Reacciones | A1a (reglas), A4b (emisor y flujo), B1a (barra), B1b (cuándo se ve), B2 (carril), B3a (casilla) |
| 10.4 Estado rápido | A1a, A4b, B1a (fila), B1b (cuándo se ve), B3a (conteos y «Limpiar») |
| 10.5 Aplausómetro | A1a (reglas), A1b (comandos), A4a (`useCheerRunning`, `cheerLevel`), A4b (`claps`, `useCheerMeter`), B1a (tarjeta), B1b (cuándo se ve), B2 (medidor), B3a («Momentos») |
| 10.6 Celebrar | A1b, A4a (`useRoomEffect`), A2b (confeti), B1b, B2, B3a |
| 10.7 Tabla en el teléfono | A2b (`ownTeamId`), B1b |
| 10.8 Tocar a Geeky y vibración | A3a, A3b (filas `poked`), B1b |
| 10.9 Reglas, presencia, limpieza, Anexo C | A1a (reglas), A1b (`deleteSessionData`), A4b (presencia, `liveCleanup`), B3a (cuándo se limpia); alerta de presupuesto en el README (C1) |
| 10.10 Archivos de la sección 10 | A1a, A1b, A4a, A4b, A3a (`motion`, `haptics`), A2b, B1a, B2, B3a |
| 11.1 Teléfono | B1a, B1b (+ B4a entradas, B4b resultados y veredicto, B3b «Inicio», A3c «Antes de JavaScript») |
| 11.2 Proyector | B2 (+ B4b resultados, A2b tabla de puntos, B3b «Cargando proyector…» y «Error de carga») |
| 11.3 Presentador | B3a (panel), B3b (listados, importación, reportes) |
| 11.4 Compartido | A2b (`Button`, `Card`, `ErrorBanner`, `Countdown`, `QrCode`), A3c (`dismissSplash` en `Layout`), B3b (`Layout`, 404, «Próximamente») |
| 11.5–11.6 Textos | B1a, B1b, B2, B3a, A3c; barrido de choques en A3b |
| 12 Contenido | C1 |
| 13 Accesibilidad | A2a (contraste, foco), A2b (objetivos táctiles de las teclas), A3a (teclado del Geeky tocable), B1a y B1b (regiones vivas, objetivos), B2 (medidor, carril, mínimo de 28 px), B3a, B3b, B4a y B4b (color nunca solo) |
| 14 Presupuesto | A3c (guion), coordinador (`check:bundle`), C2 (puerta de CPU), A4b (freno de 500 ms), B2 (reglas 8, 9, 11), B3b (regla 11: sin Live en las herramientas) |
| 15.1 Aserciones que cambian | A1b, A2a, A2b, A4b (`presence`), B1a (`useOwnMember`), B3b (`themeTokens`), B4a (`themeTokensInputs`), B4b |
| 15.2 Pruebas nuevas | cada fila en la tarea dueña del código |
| 15.3 Reglas de RTDB | A1a |
| 15.4 Integración | A1b |
| 15.5 e2e | 0 (`reducedMotion`), C1 (demo), C2 |
| 16 Despliegue | fuera del plan (coordinador); documentado completo en el README por C1 (pasos, alerta de presupuesto, prueba de humo, «Si en cambio…», vuelta atrás) |
| 17 Riesgos con paso propio | 2, 7 y 19 (A1a); 6 y 10 (A2a); 3 y 4 (A3a); 20 (A3c); 7 (A4b); 16 (B1a, B1b); 5, 8 y 9 (B2); 17 y 22 (B4a); 3, 5 y 21 (C2) |
| 18 Decisiones | recogidas en las tareas; lo que este plan decide distinto está en «Desviaciones» |
| 19 A criterio de quien implementa | Global Constraints |

## Desviaciones respecto a la spec

Lugares donde este plan decide algo que la spec no fija o lo fija distinto. Ninguna contradice una garantía; el coordinador puede aceptarlas o llevarlas a la sección 18 de la spec.

| Tarea | La spec dice | El plan hace | Por qué |
|---|---|---|---|
| A4b, B3a | 15 y 10.10: «Limpiar» y la limpieza final borran en RTDB desde el panel; `ControlPage.test.tsx` simula `firebase/database` | Módulo nuevo `src/features/presenter/liveCleanup.ts` (`clearQuickStatus`, `clearLiveNodes`); la prueba simula ese módulo | El borrado queda probado en un módulo hoja y la prueba de página no simula el SDK |
| B2 | 9.10: `pickProjectorSlot({ panel, gutterPx, meter })` | Añade `previous?` y exporta `STAGE_EXIT_GUTTER_PX = 136` | La histéresis 152 / 136 necesita el hueco anterior |
| B2 | 9.8: `useProjectorGeeky` devuelve `{ direction }` | Devuelve además `emit` | «Celebrar» nace en el `onFire` de `useRoomEffect` y la tabla del proyector tiene esa fila |
| A2a, A2b | 8.2: la mecha no tiene nombre de animación | `--animate-fuse` y `@keyframes fuse` | La barra necesita una utilidad `motion-safe:` |
| A2b | 8.4: `TimerFuse({ endsAtMs, totalSec })`; «`danger` en los últimos 10 s» sin mecanismo | `totalSec: number \| null`; color por `data-danger`, calculado con `useNow` | Una animación fijada al montar no puede cambiar de color sola |
| A2b, B4a | 11.1 no nombra la propiedad | `MobileInputProps.answered?: boolean` | `SubmitBar` necesita saber si ya se respondió |
| B1a | 9.10: `/join` pasa a `md` con `@media (max-height: 700px)` | El tamaño se decide una vez al montar | El teclado en pantalla cambia la altura; recrear a Geeky movería el campo (Review Focus 5) |
| A3c | 9.2: `main.tsx` registra los dos oyentes, que «lo llaman» | Viven en `installSplashGuards()` (`src/app/splash.ts`) y llaman con `instant: true` | Para poder probar la salida (b) del splash |
| 0, A3c | 9.1 / 9.2: el plugin se registra en `vite.config.ts` | La Tarea 0 deja `vite.config.ts` final y un esqueleto de `src/build/geekySplash.ts`; A3c escribe el cuerpo | Solo la Tarea 0 toca configuración de herramientas |
| A2a | 15.2: lista de exenciones del barrido de hex | Añade las dos de 7.9 (`prepareLogoSvg.ts`, `BrandLogo.tsx`); barrido ampliado a `(bg\|ring\|text\|border)-white`, `ring-secondary`, `focus-visible:outline-none`, `animate-pulse`, `backdrop-blur` | 7.9 las exime; lo demás lo prohíben 7.8, 8.1 y 14.7 |
| A2a | Anexo D: `--shadow-sticker` con `var(--color-edge)` | La aserción espera `var(--tw-shadow-color, var(--color-edge))` | Es la salida real de Tailwind 4.3.5 para una sombra de dos capas |
| A4b | 10.4: `useOwnQuickStatus(sessionId, uid)` | `uid: string \| null` | Sin `uid` no se suscribe |
| A3b | 9.8: sin alternativa contenida para `sessionStarted` ni para `quizVerdict` correcto; 15.2 prohíbe `jumping` y `celebrate` con `controlsNearby` | `sessionStarted` → `nod`; `quizVerdict` correcto → `giggle` | Sin ellas la prueba de 15.2 no puede pasar. **Conviene confirmarlo con quien escribió la spec** |
| A3b | 9.7 y 15.2: los textos de 11.6 «pasan por el mismo guion» (localizadores de `tests/e2e` y `tests/unit/web`) | `NEW_UI_TEXTS` se barre solo con los de `tests/e2e` | Criterio de 11.6 (modo estricto de Playwright); con los de Testing Library hay tres choques falsos que la tarea no podría arreglar |
| A3b | 15.2: «toques aislados alternan `giggle`, `nod`, `surprised`» | La prueba los separa 2 500 ms | A menos distancia la regla «misma clave que la actual» de la cola los funde |
| índice | — | `wave` es la etiqueta del grupo (`0`, `A`, `A4`, `B`, `C`); el orden lo da `dependsOn` | Cinco etiquetas no alcanzan para los ocho niveles del grafo |
