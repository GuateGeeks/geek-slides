# Geek Slides — Entrega 1 (recorrido vertical): diseño

**Fecha:** 2026-11-30 · **Estado:** borrador para aprobación (revisado por un lector independiente)
**Fuente normativa:** `docs/paquete-especificacion/ESPECIFICACION.md` (en adelante «la especificación»). Este documento dice qué parte se construye en la entrega 1, cómo, y dónde se aparta de la especificación. Lo que no se menciona aquí se rige por la especificación.

Marcas: **[Decidido]** lo acordó el responsable en conversación. **[Propuesta]** decisión del diseñador, aceptada en bloque al aprobar el recorrido; revisable. **[Decisión del diseñador]** detalle resuelto al escribir este documento; revisar al leer.

## 1. Intención

GuateGeeks quiere una plataforma de presentaciones interactivas: el presentador dirige un Reveal.js proyectado desde un panel separado y cada asistente, desde el navegador del teléfono y sin cuenta, ve y responde solo la actividad del slide actual. No hay un evento con fecha que presione; el ritmo lo decide el responsable.

**Estrategia [Decidido]: recorrido vertical.** La entrega 1 hace funcionar el ciclo completo de punta a punta, con cada pieza en su versión mínima, para descubrir temprano los problemas de integración (sincronización panel ↔ servidor ↔ proyector ↔ móvil). Entregas posteriores engrosan cada pieza hasta cumplir la especificación completa.

## 2. Objetivos de la entrega 1

Con la presentación de ejemplo (`ejemplos/presentacion.json`) y todo corriendo contra Firebase Emulator Suite:

1. El presentador inicia sesión con Google [Propuesta], carga el JSON en `/presentations`; el servidor lo valida y lo guarda como versión inmutable.
2. Crea una sesión; el panel `/control/:sessionId` muestra código y QR.
3. Dos teléfonos entran por `/join` (código + alias opcional) con Auth anónimo y quedan admitidos.
4. El presentador inicia la sesión y navega anterior/siguiente desde el panel; el proyector `/present/:sessionId` sigue con Reveal.js; los teléfonos muestran la actividad del slide actual o la espera.
5. En el slide de opción múltiple los asistentes responden; el panel ve el conteo de respuestas en vivo; el presentador cierra/reabre, publica/oculta resultados; el proyector y los teléfonos muestran el gráfico de barras publicado. Con **resultados en vivo** activado, las barras del proyector se mueven mientras llegan respuestas (§6.1).
6. El presentador finaliza; los teléfonos muestran «sesión finalizada».
7. El panel muestra conectados aproximados (presencia RTDB).

## 3. No objetivos de la entrega 1 (van en entregas siguientes)

- UI móvil y de resultados para **texto libre** y **escala** [Propuesta]. Sus validadores sí existen (ver §6) para que la presentación de ejemplo se importe completa; en móvil y proyector esas actividades muestran «Este tipo de actividad estará disponible pronto» y el servidor rechaza envíos a ellas con `INVALID_ARGUMENT`.
- Exportación (`exportSession`) y ruta `/reports`.
- Control de fragmentos: `fragmentIndex` siempre -1.
- Limpieza programada / retención de 30 días, borrado por el propietario.
- Enlaces de proyección delegados (el proyector es el propietario, §5.4).
- Cloud Storage para medios (reglas cerradas por completo).
- Editor visual, Socrates, IA, App Check.
- Despliegue real, dominio, prueba de carga con 100 asistentes y medición del p95 < 2 s.

## 4. Anti-objetivos (fracaso aunque «funcione»)

- Que un cliente pueda cambiar el estado de la sesión, admitirse, escribir respuestas o leer respuestas ajenas, notas o slides futuros escribiendo/leyendo directamente la base.
- Que una respuesta se muestre como guardada sin confirmación positiva del servidor.
- Que el proyector y el panel compitan como dos autoridades de navegación (bucles `slidechanged` → comando).
- Que el alias aparezca en resultados públicos.
- Atajos de la entrega 1 que obliguen a reescribir el modelo de datos en entregas siguientes: la autoridad transaccional, la revisión esperada, la deduplicación por `requestId` y las reglas cerradas se construyen completas desde ahora.
- Crear o tocar recursos reales de Firebase, o habilitar facturación.

## 5. Arquitectura

### 5.1 Pila

SPA React + TypeScript + Vite, Tailwind CSS, Reveal.js, Firebase (Auth, Firestore, RTDB, Cloud Functions 2.ª gen. en Node 22, Hosting configurado pero no desplegado). Versiones: fijar las vigentes y compatibles consultando documentación oficial al planificar.

### 5.2 Enfoques considerados para difundir el estado público

| Enfoque | Qué es | Compromiso |
| --- | --- | --- |
| A. Outbox + publicación directa a RTDB con trigger de respaldo | La Function confirma en Firestore, crea outbox y publica en RTDB condicionado a revisión; un trigger reintenta | Rápido, fiel a la especificación; dos publicadores y reconciliación que mantener |
| B. Outbox + solo trigger | Un único publicador vía trigger de Firestore | Más simple de razonar; la demora del trigger amenaza la meta < 2 s |
| C. Publicación directa sin outbox | La Function escribe en RTDB tras confirmar | Si RTDB falla no queda registro para reparar; descartado |
| **D. Estado público en Firestore, en la misma transacción** | Teléfonos y proyector escuchan un documento público de Firestore escrito atómicamente con el estado autoritativo; RTDB solo para presencia | Sin outbox, sin proyección, sin reconciliación, imposible desincronizarse; cobro por lectura de documento (≈5 000 lecturas por charla de 100 asistentes, despreciable); RTDB sería preferible a escala de miles |

**Elegido [Decidido]: D.** Firestore es autoridad y canal de difusión; RTDB se usa solo para casos específicos (en la entrega 1, presencia). Esto es una **diferencia deliberada respecto a la especificación** (§3 y §5 de ella: outbox, proyección monotónica, reconciliación). Si en el futuro se necesita escala de miles, se puede introducir la proyección RTDB sin cambiar la autoridad.

### 5.3 Flujo

```text
Panel ──controlSession──> Function ──transacción──> sessions/{id} + sessions/{id}/public/state
Móvil ──submitResponse──> Function ──transacción──> responses/{activityId}__{uid} + receipt
Proyector y móviles <──onSnapshot── sessions/{id}/public/state   (solo miembros / propietario)
Panel <──onSnapshot── sessions/{id}, responses (propietario)
Móvil ──presencia (.info/connected + onDisconnect)──> RTDB liveSessions/{id}/presence/{uid}/{connId}
```

### 5.4 Proyector [Propuesta]

El proyector es el propietario autenticado abriendo `/present/:sessionId` en otra pestaña o dispositivo; las reglas le dan lectura como dueño. Lee el contenido de slides desde la versión (`presentations/{pid}/versions/{vid}`), que solo el dueño puede leer, y la posición/resultados desde `public/state`. Reveal se configura sin teclado, sin controles, sin táctil y sin hash/historial; aplica la posición recibida con `Reveal.slide(h, v)` y nunca emite comandos. Las notas privadas no se renderizan en el proyector.

## 6. Modelo de datos (Firestore)

```text
presentations/{presentationId}                   ownerId, slug, title, createdAt, latestVersionId   (ID generado)
presentations/{pid}/versions/{versionId}         schemaVersion, label, title, slides[], publishedAt   (inmutable, ID generado)
sessions/{sessionId}                             hostId, presentationId, versionId, status, currentSlideId,
                                                 h, v, fragmentIndex, activityId, phase, openedAt,
                                                 revision, resultsVisible, joinCode (en claro, solo lectura del dueño,
                                                 para volver a mostrarlo tras recargar), createdAt, updatedAt
sessions/{sid}/public/state                      snapshot público (forma de ejemplos/estado-publico.json)
sessions/{sid}/members/{uid}                     alias, admittedAt, role: "participant"
sessions/{sid}/responses/{activityId}__{uid}     activityId, uid, value, requestId, createdAt, updatedAt
sessions/{sid}/receipts/{uid}__{requestId}       operación, resultado (deduplicación; solo servidor)
receipts/{uid}__{requestId}                      recibos de operaciones sin sesión aún (import, create, join)
joinCodes/{codeHash}                             sessionId, expiresAt (solo servidor)
rateLimits/{uid}                                 intentos fallidos de código (solo servidor)
```

RTDB:

```text
liveSessions/{sid}/hostId                        uid del propietario (escrito por servidor)
liveSessions/{sid}/members/{uid}: true           espejo de admisión (escrito por servidor)
liveSessions/{sid}/presence/{uid}/{connId}       connectedAt (escrito por el propio cliente)
```

- **Estado público:** contiene `status`, posición, `activityId`, `activityPhase`, `revision`, `resultsVisible`, la definición pública de la actividad actual (sin notas ni claves) y `results` solo si están publicados. No contiene contenido de slides futuros ni alias.
- **Slides:** cada slide tiene `id`, `h`, `v`, `title`, `content: {type: "markdown", body}`, `notes?` (privadas) e `interaction | null`. El orden de navegación es por `(h, v)` ascendente.
- **Agregados [Decisión del diseñador]:** no se mantiene un documento de agregados actualizado en cada respuesta (sería un punto caliente de escritura con 100 envíos simultáneos). El panel calcula el conteo privado en vivo escuchando `responses` filtradas por `activityId`. Al **publicar resultados**, al **cerrar la actividad con resultados visibles** y con un comando **refrescar resultados**, el servidor recalcula el agregado leyendo las respuestas y lo escribe en `public/state.results` dentro de la transacción del comando. Esa foto es lo que ven los teléfonos.

### 6.1 Resultados en vivo [Decidido: en vivo y configurable]

- **Configuración [Decisión del diseñador]:** la sesión tiene `liveResults: boolean`. Su valor inicial sale de un campo opcional de la presentación `settings.liveResults` (por defecto `false`) y el presentador lo cambia durante la sesión con un interruptor en el panel (comando `setLiveResults {enabled}`). Si se quiere por actividad en vez de por sesión, es un cambio acotado en una entrega posterior.
- **Mecanismo [Decisión del diseñador]:** cuando `resultsVisible && liveResults`, el **proyector** (que es el propietario, §5.4, y por reglas puede leer las respuestas) escucha `responses` de la actividad actual y calcula las barras localmente con el mismo agregador puro del paquete compartido. No hay escritura extra en el servidor ni documento caliente; con 100 respuestas son 100 documentos pequeños leídos una vez y luego incrementalmente. Para `multiple-choice` solo se renderizan conteos, nunca valores individuales.
- **Teléfonos:** siguen viendo la foto publicada en `public/state.results`, que se refresca al publicar, al cerrar y con «actualizar resultados».
- **Límite conocido:** depende de que el proyector sea el propietario. Cuando existan enlaces de proyección delegados (entrega posterior), hará falta un agregado en servidor (p. ej. recálculo por trigger con limitación de frecuencia).

## 7. Registro de interacciones

Paquete compartido sin dependencias de UI (`shared/`), usado por web y Functions, con esquemas Zod [Decisión del diseñador]. Por tipo: validador de configuración, validador de respuesta, función de agregación pura. Los tres tipos (`multiple-choice`, `free-text`, `scale`) tienen validadores y agregadores con pruebas unitarias; solo `multiple-choice` tiene componente móvil y render de resultados (barras, con texto y número además de la barra, no solo color). Tipo desconocido: la importación falla con error explícito. El servidor revalida todo; nunca acepta esquemas del cliente.

Validación de importación: `schemaVersion === 1`, IDs de slide únicos, posiciones `(h,v)` únicas, IDs de actividad únicos en la versión, una actividad como máximo por slide, configuración válida por tipo, `revealPolicy === "presenter-controlled"`, `resultMode` compatible, tamaño máximo del archivo (p. ej. 1 MB). Markdown se convierte a HTML y se sanitiza con lista permitida (sin scripts, sin `javascript:`/`data:` en enlaces, sin manejadores de eventos) al renderizar.

## 8. Operaciones (callable Functions)

Todas verifican autenticación, validan cuerpo con Zod y límites de tamaño, derivan UID de Auth y deduplican por `requestId` mediante recibo `(uid, requestId)`: un reintento con el mismo `requestId` devuelve el resultado guardado.

| Operación | Comportamiento en entrega 1 |
| --- | --- |
| `importPresentation` | Valida el JSON (§7). [Decisión del diseñador] Los IDs de documento los genera el servidor: el `presentationId` del archivo se guarda como `slug` y se busca entre las presentaciones **del mismo dueño**; si existe, se agrega una versión nueva, si no, se crea la presentación. El `versionId` del archivo se guarda como etiqueta (`label`); el ID real de la versión es generado, así que reimportar el mismo archivo tras editarlo siempre crea una versión nueva inmutable sin pedir que se cambie `v1` a mano. Dos presentadores pueden importar el mismo ejemplo sin chocar. Solo usuarios no anónimos. |
| `createSession` | Verifica propiedad de la versión; crea sesión `lobby`, revisión 0, `public/state`; reserva código transaccionalmente en `joinCodes`; escribe `hostId` en RTDB. Devuelve `sessionId` y código. El QR lo genera el cliente con la URL `/join?code=XXXXXX`. |
| `joinSession` | Hash del código → sesión; rechaza `INVALID_CODE` (sin distinguir inexistente de caducado), `SESSION_ENDED`, `SESSION_FULL` (cupo 300 [Decisión del diseñador]), `RATE_LIMITED` (10 fallos por UID en 10 min [Decisión del diseñador]). Crea miembro en Firestore y espejo en RTDB; responde éxito solo tras ambos; idempotente para el mismo UID. Alias opcional: recortado, máx. 40 caracteres, solo visible al propietario. |
| `controlSession` | Comandos: `start`, `navigate {targetSlideId}`, `openActivity`, `closeActivity`, `publishResults`, `hideResults`, `refreshResults`, `setLiveResults {enabled}`, `end`. Verifica propietario, `expectedRevision` (si no coincide: `REVISION_CONFLICT` con revisión vigente), transición válida. Navegar cierra la actividad previa y abre la del slide destino. `openedAt` se fija de nuevo en cada apertura [Decisión del diseñador]. Volver a un slide reabre su actividad conservando respuestas. Al cambiar de actividad, `resultsVisible` vuelve a `false`. Cada comando válido incrementa `revision` y reescribe `public/state` en la misma transacción. `end` es terminal: cierra actividad y elimina el código de `joinCodes` (por eso un código de sesión finalizada responde `INVALID_CODE`; `SESSION_ENDED` aplica si la carrera deja el código vivo un instante, y a miembros ya admitidos). |
| `submitResponse` | Transacción: lee sesión, miembro, respuesta previa y recibo; exige `live`, `phase === "open"`, `activityId === expectedActivityId` (si no: `STALE_ACTIVITY`; si cerrada: `ACTIVITY_CLOSED`), límite de tiempo por `openedAt` si existe, valor válido según tipo. `allowUpdate=false`: igual valor → éxito previo; distinto → `ALREADY_SUBMITTED`. `allowUpdate=true`: reemplaza guardando `updatedAt`. |

Errores estables según §6 de la especificación, transportados como `HttpsError` con el código estable en `details.code`.

Códigos de ingreso [Decisión del diseñador]: 6 caracteres de un alfabeto sin ambiguos (p. ej. sin `0/O/1/I`), generados con aleatoriedad criptográfica, almacenados como hash SHA-256; caducan al finalizar la sesión o a las 12 h.

## 9. Interfaces

Todas en español, responsive, foco visible, etiquetas accesibles, objetivos táctiles ≥ 44 px, sin depender solo del color, respetando `prefers-reduced-motion`. Estados de error recuperables con acción de reintento.

- `/` inicio: «Unirme a una sesión» y «Mis presentaciones».
- `/join`: código (prellenado desde `?code=`), alias opcional, aviso de uso de datos («Solo guardamos tu alias opcional y tus respuestas»), botón unirme.
- `/s/:sessionId` móvil: espera (lobby o slide sin actividad), actividad abierta, enviando, confirmada (solo tras respuesta del servidor; ante timeout reintenta con el mismo `requestId`), actividad cerrada, resultados publicados, reconectando (conserva último estado, deshabilita envío hasta recibir snapshot vigente), sesión finalizada. Si el servidor responde `STALE_ACTIVITY`/`ACTIVITY_CLOSED`, explica el cambio y se actualiza. Borrador local descartado al cambiar de actividad.
- `/presentations`: lista propia, cargar archivo JSON con errores de validación legibles, crear sesión.
- `/control/:sessionId`: slide actual y siguiente (título + vista previa), notas privadas, código grande + QR, conectados aproximados, respuestas recibidas, botones iniciar / anterior / siguiente / abrir-cerrar / publicar-ocultar / actualizar resultados / finalizar (con confirmación), e interruptor «Resultados en vivo en el proyector». Ante `REVISION_CONFLICT` refresca y avisa.
- `/present/:sessionId`: Reveal a pantalla completa; en slides con actividad, superpone instrucción «Entra en <url> con el código XXXXXX» y QR mientras está abierta; resultados publicados como barras, en vivo si `liveResults` (§6.1). Las barras animan su cambio salvo con `prefers-reduced-motion`.

### 9.1 URL pública configurable [Decidido]

La URL que muestran el QR y la instrucción del proyector sale de `VITE_PUBLIC_BASE_URL` (por defecto `window.location.origin`). El host de los emuladores que usa el cliente sale de `VITE_EMULATOR_HOST` (por defecto `localhost`), y la configuración de emuladores y de Vite permite escuchar en `0.0.0.0`. El README documenta cómo probar con teléfonos reales en la red local desde WSL2 (red en modo espejo o reenvío de puertos y reglas de firewall en Windows). La prueba con teléfonos reales es manual y no bloquea la entrega; la aceptación automatizada usa contextos de navegador.

Presencia [Decisión del diseñador]: el móvil escribe `presence/{uid}/{connId}` con `onDisconnect().remove()`; el panel cuenta UIDs con al menos una conexión. Es aproximada y así se rotula.

## 10. Reglas de seguridad

Cerradas por defecto en Firestore, RTDB y Storage. Firestore: el dueño lee sus `presentations`, `versions`, `sessions`, `members`, `responses`; un miembro (existe `members/{uid}`) lee `public/state`, su propio documento de miembro y sus propias respuestas; nadie escribe desde el cliente. RTDB: lectura de `presence` solo para `hostId`; escritura de `presence/{uid}/*` solo por ese `uid` y solo si `members/{uid} === true`, con validación de forma; `hostId` y `members` sin escritura cliente. Storage: todo denegado.

## 11. Estructura del repositorio [Decisión del diseñador]

Workspaces npm en la raíz, siguiendo la estructura de la especificación:

```text
geek-slides/
  src/{app,components,features,interactions,lib,styles}/   SPA
  shared/src/                                              esquemas, registro, agregadores (sin UI)
  functions/src/{presentations,sessions,responses}/        Functions; se empaqueta con esbuild para incluir shared
  tests/{unit,integration,rules,e2e}/
  firebase.json firestore.rules database.rules.json storage.rules firestore.indexes.json
  .env.example  README.md  scripts/seed-demo
```

`docs/paquete-especificacion/` conserva el paquete original.

## 12. Pruebas y verificación de la entrega 1

- **Unitarias (Vitest):** validadores de importación (JSON inválido, IDs duplicados, tipo desconocido, `schemaVersion` incompatible, posición repetida), validadores de respuesta de los tres tipos, agregadores, sanitización de Markdown malicioso, generación/hash de códigos.
- **Reglas (emuladores, `@firebase/rules-unit-testing`):** participante no lee sesión privada, notas/versiones, respuestas ajenas ni miembros ajenos; no miembro no lee `public/state`; nadie escribe sesiones/respuestas/miembros desde cliente; presencia solo propia y solo si admitido; Storage cerrado.
- **Integración (Functions contra emuladores):** flujo de comandos; `REVISION_CONFLICT`; mismo `requestId` idempotente; `ALREADY_SUBMITTED`; envíos simultáneos con cierre simultáneo (ninguna respuesta aceptada tras el cierre según orden de serialización); `STALE_ACTIVITY`; join idempotente; código inválido y límite de intentos.
- **Extremo a extremo (Playwright, varios contextos de navegador):** presentador + proyector + dos móviles recorren el flujo del §2, incluido ver las barras del proyector cambiar con `liveResults` activo y quedar fijas con él apagado. Si el navegador de Playwright no puede ejecutarse en WSL por dependencias del sistema, se documenta el bloqueo y el paso manual.
- Comandos y resultados exactos se registran en el README; no se afirman métricas de rendimiento ni carga.

## 13. Restricciones

- Solo emuladores; ningún recurso real de Firebase ni facturación.
- Entorno: WSL2, Node 22 (nvm), npm 10, Firebase CLI 15.34, OpenJDK 25.
- Sin secretos en el repositorio; `.env.example` con IDs de proyecto de demostración (`demo-geek-slides`, que fuerza el modo solo-emulador).
- Producto en español.

## 14. Diferencias respecto a la especificación

1. Sin outbox, proyección RTDB ni reconciliación: el estado público vive en Firestore y se escribe en la misma transacción (§5.2). RTDB solo para presencia.
2. Agregados recalculados desde respuestas en comandos del presentador, sin documento de agregado incremental (§6).
3. Proyector = propietario autenticado (§5.4); enlaces delegados en entregas posteriores.
4. Resultados en vivo calculados en el proyector a partir de las respuestas (§6.1); interruptor `liveResults` nuevo, no presente en la especificación.
5. Alcance reducido según §3.

## 15. Queda a criterio del implementador

Versiones exactas de dependencias, librería de QR y de Markdown/sanitización, diseño visual concreto dentro de los requisitos de accesibilidad, organización interna de componentes, forma exacta de los recibos, script de semilla de datos de demostración.
