# Geek Slides — Entrega 2 (completar el MVP): diseño

**Fecha:** 2026-11-30 · **Estado:** borrador para aprobación
**Base:** `master` en `22e3d41` (Entrega 1 terminada). Fuentes normativas: `docs/paquete-especificacion/ESPECIFICACION.md` («la especificación») y el diseño de la Entrega 1 (`docs/superpowers/specs/2026-11-30-geek-slides-entrega-1-design.md`), cuyas decisiones siguen vigentes salvo lo que este documento cambie.

Marcas: **[Decidido]** lo acordó el responsable en conversación. **[Propuesta]** propuesta del diseñador aceptada en bloque («procede»). **[Decisión del diseñador]** detalle resuelto al escribir este documento; revisar al leer.

## 1. Intención

Cerrar lo que la especificación llama MVP y quedó fuera de la Entrega 1:

1. **Texto libre** y **escala** usables de punta a punta (teléfono, panel, proyector, resultados), con **moderación** del texto antes de proyectarlo, como exige la especificación §7 («moderar texto antes de proyectar»).
2. **Exportación** CSV/JSON y página de **reportes** del dueño.
3. **Retención y borrado** de datos de asistentes.

Todo sigue corriendo contra Firebase Emulator Suite; nada se despliega.

## 2. Objetivos

Con la presentación de ejemplo (`examples/presentacion-demo.json`, que ya trae una actividad de texto libre y una de escala):

1. En el slide de texto libre los asistentes escriben y envían. **Por defecto cada texto queda pendiente** y no se ve en ningún lado hasta que el presentador lo aprueba desde el panel [Decidido]. Hay una opción para **aprobar automáticamente** [Decidido].
2. El presentador publica resultados y el proyector (y los teléfonos) muestran solo los textos aprobados.
3. En el slide de escala los asistentes eligen un valor; los resultados muestran distribución, cantidad y media.
4. Tras finalizar, el dueño abre `/reports/:sessionId`, ve los resultados de todas las actividades y descarga CSV y JSON.
5. El dueño puede borrar una sesión finalizada; además una tarea diaria borra lo que tenga más de **30 días** [Decidido].
6. `/presentations` lista las sesiones del dueño con enlaces al panel y al reporte.

## 3. No objetivos

- Filtro automático de palabras, retraso antes de proyectar, o moderación de otros tipos de actividad.
- Avisar al asistente de que su texto fue ocultado (no se le avisa, a propósito) [Propuesta].
- Interruptores por actividad (los dos interruptores son por sesión).
- Despliegue real, Cloud Scheduler real (en emuladores la tarea programada no se dispara sola), CSP, App Check, prueba de carga, enlaces de proyector delegados, fragmentos, editor visual.
- Borrar presentaciones o versiones (son contenido del dueño, no datos de asistentes).

## 4. Anti-objetivos (fracaso aunque «funcione»)

- Que en modo con aprobación un texto no aprobado aparezca, aunque sea un instante, en el proyector, en un teléfono o en el estado público.
- Que un texto aprobado y luego editado por su autor (`allowUpdate=true`) siga visible sin nueva aprobación en modo con aprobación.
- Que el alias aparezca fuera del panel/exportación del dueño, o que la exportación sea accesible a otro usuario.
- Que una celda del CSV se ejecute como fórmula al abrirla en una hoja de cálculo.
- Que un borrado deje alias, respuestas, miembros o nodos de RTDB de la sesión, o que falle si se repite.

## 5. Enfoques considerados [Decidido: A en los tres]

| Decisión | A (elegido) | B (descartado) |
|---|---|---|
| Dónde vive la moderación | Campo `moderation` en cada respuesta de texto libre; operación de servidor `moderateResponse` que lo cambia y, si los resultados están publicados, recalcula el estado público en la misma transacción | Colección aparte de decisiones: obliga a cruzar dos colecciones en cada lectura y complica la exportación |
| Borrado a los 30 días | Rutina única `deleteSessionData` (borrado recursivo en Firestore + RTDB + código), usada por el botón de borrar y por una tarea programada diaria; probable en emuladores llamándola directo | Políticas TTL de Firestore: no funcionan en emuladores, borran con 24–72 h de retraso y no tocan RTDB |
| Exportación | En servidor, con `exportSession` (ya prevista por la especificación §6): un solo formato, probado contra emuladores | En el navegador: duplica formato y es más difícil de probar |

## 6. Moderación de texto libre

### 6.1 Comportamiento [Decidido + Propuesta]

- Interruptor por sesión en el panel: **«Aprobar textos automáticamente»**, apagado por defecto. El JSON puede encenderlo de entrada con `settings.autoApproveText: true` (mismo esquema que `settings.liveResults`).
- **Modo con aprobación (por defecto):** cada texto nuevo entra como `pending`. En el panel aparece en «Pendientes» con **Aprobar** y **Ocultar**.
- **Modo automático:** cada texto nuevo entra como `approved`. Se puede ocultar después.
- Encender el automático **no** aprueba los pendientes existentes; solo los textos que lleguen después.
- Un texto `hidden` se puede volver a **Aprobar**; uno `approved` se puede **Ocultar**. No hay vuelta a `pending`.
- **Edición del autor** (`allowUpdate=true`): si un asistente cambia su texto, el nuevo texto entra con el estado que corresponda al modo **en ese momento** (pending o approved); la aprobación anterior no se hereda. **Excepción: un texto `hidden` sigue `hidden` aunque su autor lo edite**, para que nadie pueda saltarse una ocultación editando un carácter en modo automático; el presentador puede aprobarlo si quiere [Decisión del diseñador]. Un reenvío idéntico no cambia el estado.
- El asistente ve «Respuesta recibida» al enviar y nunca ve el estado de moderación de su texto.
- Se puede moderar en cualquier momento mientras la sesión exista, incluso con la actividad cerrada o la sesión finalizada [Decisión del diseñador].

### 6.2 Datos

- `sessions/{sid}/responses/{activityId}__{uid}`: solo en texto libre se añaden `moderation: "pending" | "approved" | "hidden"` y `moderatedAt: Timestamp | null`.
- `sessions/{sid}`: nuevo campo `autoApproveText: boolean` (inicial desde `settings.autoApproveText ?? false`).
- Esquema de presentación: `settings` admite `autoApproveText?: boolean` además de `liveResults`.

### 6.3 Operaciones

- `controlSession` gana el comando **`setAutoApprove {enabled: boolean}`**. Incrementa la revisión como cualquier comando. Permitido en `lobby` y `live`.
- `submitResponse`: se habilitan los tres tipos (`SUPPORTED_RESPONSE_TYPES` = todos). Para texto libre fija `moderation` según `autoApproveText` leído **en la misma transacción** (sesión ya se lee ahí).
- **Nueva callable `moderateResponse`** `{requestId, sessionId, responseId, decision: "approve" | "hide"}` → `{responseId, moderation, revision, publicState | null}`:
  - Solo el dueño (`FORBIDDEN` si no existe la sesión o no es dueño). Respuesta inexistente o de otro tipo → `INVALID_ARGUMENT`.
  - Transacción: recibo de sesión (op `moderateResponse`), sesión, `public/state`, respuesta; todas las lecturas antes de escribir.
  - Decisión igual al estado actual → éxito sin cambios (idempotente).
  - Si la respuesta pertenece a la **actividad actual** y `resultsVisible` es verdadero, recalcula resultados, reescribe `public/state` y **incrementa la revisión** (para que los clientes, que solo aplican revisiones mayores, lo vean). Si no, no toca el estado público ni la revisión y devuelve `publicState: null`.
  - En ambos casos actualiza `updatedAt` de la sesión, para que moderar cuente como actividad a efectos de retención (§9) [Decisión del diseñador].
  - No requiere `expectedRevision` (la moderación no compite por la navegación) [Decisión del diseñador]; el panel aplica el `publicState` devuelto con el `apply()` que ya existe.
  - Nunca registra el texto en logs.

### 6.4 Resultados de texto libre

- `ActivityResults` de texto libre pasa a `{type: "free-text"; respondents: number; approvedCount: number; items: {id: string; text: string}[]}`.
  - `respondents`: todas las respuestas (cualquier estado).
  - `items`: solo `approved`, ordenados por `updatedAt` descendente, máximo **30** [Propuesta]. `id` es un identificador opaco **que no revela el UID** (p. ej. hash corto del ID de respuesta) [Decisión del diseñador].
  - Nunca alias, nunca textos pendientes u ocultos.
- El agregador puro de `shared` recibe los valores ya filtrados y ordenados (el servidor y el proyector filtran por `moderation === "approved"` antes de agregar).
- **Proyector:** lista de textos aprobados como texto plano (nunca HTML), más recientes arriba. Con «Resultados en vivo» encendido, el proyector filtra aprobados al leer las respuestas; en modo con aprobación eso significa que un texto aparece en el proyector en cuanto lo apruebas. Los pendientes sí llegan al navegador del proyector (es la sesión autenticada del dueño, que ya puede leerlos por reglas), pero **nunca se renderizan**; el filtro se aplica antes de agregar y una prueba lo fija. El anti-objetivo §4 se refiere a lo que se ve, no a lo que el dueño puede leer [Decisión del diseñador].
- **Teléfonos:** ven la misma lista en la foto publicada.

### 6.5 Panel

En el slide de texto libre, en lugar de las barras privadas: tres listas — **Pendientes** (Aprobar / Ocultar), **Aprobados** (Ocultar), **Ocultos** (plegada, Aprobar) — con contadores, más el interruptor «Aprobar textos automáticamente». Los textos se muestran como texto plano. Mientras una decisión está en curso, sus botones se deshabilitan.

## 7. Escala

- **Teléfono** [Propuesta]: hasta 11 valores, un botón por valor (radio accesible) con `minLabel`/`maxLabel` en los extremos; más de 11, un deslizador (`<input type="range">`) con el valor visible como texto. Mismo flujo de envío, confirmación, reintento con el mismo `requestId` y reconexión que la opción múltiple.
- **Resultados** (panel, proyector, teléfonos): barra por valor con conteo y porcentaje como texto, más «N respuestas · media X». Sin respuestas: «Sin respuestas todavía».
- Arreglo pendiente de la Entrega 1: el tope de 100 pasos debe tolerar coma flotante (`steps > 100 + 1e-9`) para no rechazar p. ej. 0–230 paso 2.3.

## 8. Reportes y exportación

### 8.1 `/reports/:sessionId` [Propuesta]

Solo el dueño (mismo `PresenterGate`). Muestra título de la presentación, fechas y estado de la sesión, y por cada actividad (en orden de slides): pregunta, tipo, número de respuestas y resultados — barras para opción múltiple y escala; para texto libre, **todos** los textos agrupados por estado (pendiente/aprobado/oculto). En pantalla no se muestran alias [Decisión del diseñador]. Botones **Descargar CSV**, **Descargar JSON** y **Borrar sesión** (§9).

### 8.2 `/presentations`

Nueva sección **«Mis sesiones»**: sesiones del dueño, más recientes primero (título, código, estado, fecha), con enlaces «Panel» y «Reporte».

### 8.3 Callable `exportSession`

`{sessionId, format: "csv" | "json"}` → `{filename: string, contentType: string, content: string}`. Solo el dueño. Lectura sin transacción (instantánea suficiente). No usa recibo (es de solo lectura).

- **Participante:** etiqueta `Participante N` asignada por orden de `admittedAt` dentro de la sesión; nunca el UID [Propuesta].
- **CSV** (UTF-8 con BOM para que Excel respete acentos [Decisión del diseñador]; separador coma; RFC 4180): una fila por respuesta con columnas `actividad_id, pregunta, tipo, participante, alias, valor, moderacion, creado, actualizado` (fechas ISO 8601 UTC). `valor`: etiquetas de opción unidas por « | », el texto, o el número. `moderacion` vacío salvo texto libre.
- **Escape de fórmulas:** toda celda que empiece por `=`, `+`, `-`, `@`, tabulador o retorno de carro se prefija con `'`; luego se aplica el entrecomillado RFC 4180.
- **JSON:** `{session: {...}, presentation: {title, versionLabel}, activities: [{id, prompt, type, config, results, responses: [{participant, alias, value, moderation, createdAt, updatedAt}]}]}`.
- Nombre de archivo: `geek-slides-<slug>-<fecha>.csv|json`.
- El cliente descarga con un `Blob` y un enlace temporal.

## 9. Retención y borrado

- **Plazo [Decidido]:** 30 días. **Regla [Decisión del diseñador]:** se borra toda sesión cuyo `updatedAt` tenga más de 30 días. Como finalizar actualiza `updatedAt`, en sesiones finalizadas equivale a «30 días después de finalizar»; las nunca finalizadas se borran tras 30 días sin actividad del presentador. Los comandos y la moderación actualizan `updatedAt`; los envíos de asistentes no (para no escribir el documento de sesión en cada respuesta), lo que solo importaría en una sesión que nadie navega ni modera durante 30 días.
- **Rutina `deleteSessionData(sessionId)`** (servidor, idempotente): borra recursivamente `sessions/{sid}` (miembros, respuestas, recibos, estado público), `joinCodes/{hash}` si apunta a esa sesión, y `liveSessions/{sid}` en RTDB. Devuelve conteos de lo borrado. Ejecutarla dos veces no falla.
- **Callable `deleteSession`** `{requestId, sessionId}` → `{deleted: true, counts}`. Solo el dueño y **solo con la sesión finalizada** (si no: `INVALID_ARGUMENT` «Finaliza la sesión antes de borrarla») [Decisión del diseñador]. Recibo en `receipts/{uid}__{requestId}` (global, porque la sesión desaparece) para que un reintento devuelva el mismo resultado. Sesión inexistente sin recibo → `FORBIDDEN` (no revelar existencia). En `/reports`, botón con confirmación; tras borrar, vuelve a `/presentations`.
- **Tarea programada `retentionCleanup`** (`onSchedule`, diaria 03:00 `America/Guatemala`): llama `runRetentionCleanup(nowMs)`, que borra sesiones con `updatedAt < now − 30 días` (por lotes), recibos globales con `createdAt < now − 30 días`, y `rateLimits` cuya ventana venció. `runRetentionCleanup` se exporta como función pura y se prueba contra emuladores; la tarea en sí no corre en emuladores.
- **Aviso en `/join`:** «Guardamos tu alias opcional y tus respuestas hasta 30 días después de la sesión.»
- Las presentaciones y versiones no se borran.

## 10. Reglas e índices

- Firestore: el dueño debe poder **listar** `sessions where hostId == uid orderBy createdAt desc`. La regla actual de `sessions/{sid}` usa `get()` de la propia sesión, que no sirve para consultas; añadir `allow list: if isSignedIn() && resource.data.hostId == request.auth.uid` (y mantener `get` como está). Índice compuesto `sessions(hostId ASC, createdAt DESC)` en `firestore.indexes.json`.
- Respuestas: sin cambios (el dueño ya lista y lee; el miembro solo la suya). El estado de moderación nunca se expone a otros miembros porque solo viaja en `public/state` como lista de aprobados.
- Nada nuevo se escribe desde el cliente.

## 11. Pruebas

- **Unitarias:** agregador de texto libre (solo aprobados, orden, tope 30, `id` sin UID); escape CSV (fórmulas, comillas, saltos de línea, BOM); tope de pasos con coma flotante; componentes de escala (botones vs deslizador), texto libre en el teléfono, listas de moderación en el panel, texto libre y escala en el proyector y en `/reports`; aviso de `/join`.
- **Reglas:** el dueño lista sus sesiones; otro usuario no; miembro no lista sesiones.
- **Integración (emuladores):** `submitResponse` de texto libre en ambos modos; edición con `allowUpdate` vuelve a pendiente; `moderateResponse` (dueño, no dueño, idempotencia, recálculo y revisión solo si actividad actual y resultados visibles, nunca expone pendientes); `setAutoApprove`; `exportSession` (CSV y JSON, solo dueño, etiquetas de participante, escape); `deleteSession` (solo finalizada, idempotente, borra RTDB y código, recibo); `runRetentionCleanup` (borra lo viejo, conserva lo reciente, recibos y rateLimits).
- **Extremo a extremo:** extender el flujo: texto libre en modo con aprobación (el proyector no muestra nada hasta aprobar; ocultar lo quita), encender automático y ver aparecer un texto nuevo, escala con media, finalizar, descargar CSV desde `/reports`, borrar la sesión.

## 12. Restricciones

Las de la Entrega 1 (solo emuladores, `demo-geek-slides`, español, accesibilidad, sin secretos, sin logs de texto libre ni alias).

## 13. Diferencias respecto a la especificación

1. La retención se cuenta desde la última actividad de la sesión (`updatedAt`), que para sesiones finalizadas es el final.
2. La moderación es posterior en modo automático (la especificación pide moderar antes de proyectar; el modo por defecto cumple eso y el automático es una opción explícita del presentador).
3. La tarea programada no se ejecuta en emuladores; se prueba su rutina.

## 14. Queda a criterio del implementador

Diseño visual de las listas de moderación y de `/reports`, organización de componentes, cómo se calcula el `id` opaco de los textos, tamaño de lote del borrado, detalles del deslizador.
