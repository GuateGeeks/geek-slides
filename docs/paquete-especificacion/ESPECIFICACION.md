# Geek Slides: especificación de producto y arquitectura

**Versión:** 1.0 de entrega · **Idioma:** español · **Estado:** diseño para implementación, no producto existente.

## 1. Visión y alcance

Geek Slides permite a un presentador dirigir una presentación Reveal.js proyectada mientras el teléfono de cada asistente muestra únicamente la interacción correspondiente al slide activo. El acceso es web, mediante código o QR, sin instalar una aplicación ni crear una cuenta convencional. El proyecto debe funcionar independientemente de Socrates; la integración es futura. Firebase aloja la aplicación y proporciona identidad, estado, persistencia y backend.

**MVP:** presentación declarativa importada y versionada; sesión con código y QR; proyector; panel separado; acceso anónimo con alias opcional; sincronización guiada; selección única o múltiple, texto abierto y escala; resultados controlados; exportación de respuestas; seguridad y pruebas. La creación inicial puede hacerse mediante archivos JSON y Markdown; no requiere editor visual. No incluye dibujo, arrastrar, nube de palabras, ritmo individual, integración con Socrates ni IA.

**Decisiones propuestas para cerrar huecos:** una actividad como máximo por slide en MVP; sus fragmentos son visuales y no cambian la actividad; actividad se abre automáticamente al llegar al slide y se cierra al abandonarlo; regreso al slide reabre la misma actividad y conserva respuestas, con cambios sujetos a `allowUpdate`. Las extensiones por fragmento y múltiples actividades quedan para una fase posterior. Confirmar o ajustar estas decisiones con las partes interesadas antes de producción.

## 2. Usuarios, interfaces y rutas

| Rol | Experiencia y permisos |
| --- | --- |
| Presentador autenticado | Propietario de la presentación y sesión; crear, controlar, consultar respuestas privadas, publicar resultados, exportar y cerrar. |
| Participante anónimo autenticado | Unirse a una sesión, ver solo contenido público del slide actual, enviar su respuesta y consultar la suya y los resultados publicados. |
| Proyector | Superficie de solo lectura, autorizada explícitamente para la sesión; muestra Reveal.js y resultados publicados. |
| Administrador | Gestión institucional futura; no otorgar por defecto permisos globales a cualquier cuenta. |

| Ruta | Función |
| --- | --- |
| `/` | Inicio; acceso a unirse o biblioteca. |
| `/join` | Código, alias opcional, validación y admisión. QR apunta a esta ruta con código en consulta; nunca incorpora credenciales. |
| `/s/:sessionId` | Vista móvil, restringida a miembros admitidos. |
| `/presentations` | Biblioteca propia y carga de archivo declarativo. |
| `/present/:sessionId` | Proyector Reveal.js con autorización de lectura. |
| `/control/:sessionId` | Panel del propietario, control exclusivo. |
| `/reports/:sessionId` | Resultados y exportación del propietario. |
| `/editor/:presentationId` | Reservada para editor visual posterior; no bloquear MVP por ella. |

El panel muestra slide actual y siguiente, notas privadas, código/QR, conectados aproximados, respuestas recibidas, navegación anterior/siguiente, abrir/cerrar, publicar/ocultar y finalizar. El proyector presenta contenido, instrucciones y resultados publicados; no muestra notas ni respuestas privadas. El móvil ofrece espera, actividad, envío, confirmación, actividad cerrada, reconexión y sesión finalizada. Cada vista debe tener mensajes de error recuperables, controles táctiles, foco visible, etiquetas y compatibilidad con lectores de pantalla. No depender solo del color ni del movimiento; respetar movimiento reducido. No introducir el alias en resultados públicos por defecto.

## 3. Arquitectura y límites

SPA React + TypeScript + Vite, estilos responsive con Tailwind CSS, Reveal.js para render y navegación visual, Firebase Hosting para distribución y rewrites a `index.html`, Authentication para presentador y sesión anónima del asistente, Firestore para contenido, estado autoritativo y respuestas, Realtime Database (RTDB) para difusión del estado público y presencia, Cloud Functions para mutaciones validadas y Cloud Storage para medios. Fijar versiones compatibles y consultar documentación oficial al implementar. La URL propuesta `geekslides.guategeeks.com` es opcional y depende de DNS y configuración real.

```text
Panel autenticado ── comandos ──> Functions ── transacción ──> Firestore autoridad
                                                            │
                                                   proyector con reintento
                                                            ▼
Proyector y móviles <──── estado público revisionado ──── RTDB
Móvil ── respuesta autenticada ──> Function ── transacción ──> Firestore
Móvil ── presencia por conexión ───────────────────────────> RTDB
```

Reveal.js no controla la sesión: el panel emite comandos al backend. El proyector observa RTDB y aplica la posición con Reveal, evitando convertir cambios programáticos en comandos de retorno. La navegación desde teclado en proyector debe deshabilitarse en MVP o pasar por el mismo canal autenticado; no es una segunda autoridad. Un único presentador propietario controla una sesión; varias pestañas del mismo propietario compiten mediante revisión esperada, no mediante escritura directa.

## 4. Datos y contratos

IDs son cadenas opacas seguras; UID de Firebase identifica al participante. Versiones de contenido publicadas son inmutables: una sesión fija `presentationId` y `versionId`; no cambia si se edita el borrador. Los slides tienen ID estable y posición `(h,v)` única; `fragmentIndex` es -1 antes del primer fragmento. Las respuestas se relacionan por `activityId`, no por posición. ID de actividad único dentro de la versión. Los timestamps son de servidor. Usar ejemplos JSON de `ejemplos/` como muestras coherentes, no como reglas de despliegue.

```text
Firestore
 presentations/{presentationId}                         ownerId, title
 presentations/{presentationId}/versions/{versionId}    schemaVersion, slides (o subcolección), publishedAt
 sessions/{sessionId}                                   hostId, presentationId, versionId, status,
                                                        currentSlideId, activityId, phase, revision,
                                                        resultsVisible, createdAt, updatedAt
 sessions/{sessionId}/members/{uid}                     alias, admittedAt, role
 sessions/{sessionId}/responses/{activityId}__{uid}     activityId, uid, value, createdAt, updatedAt
 sessions/{sessionId}/aggregates/{activityId}            datos agregados privados o publicables
 sessions/{sessionId}/outbox/{revision}                 snapshot público y estado de entrega
 joinCodes/{codeHash}                                   sessionId, expiresAt (solo servidor)
RTDB
 liveSessions/{sessionId}/state                         snapshot público completo y revision
 liveSessions/{sessionId}/members/{uid}                 autorización de lectura mínima
 liveSessions/{sessionId}/presence/{uid}/{connectionId} connectedAt, lastSeen
```

No almacenar notas, claves de respuesta ni respuestas individuales en la proyección pública. El snapshot público incluye estado, posición, actividad pública y resultados solo si el presentador los publicó. Para evitar filtrar slides futuros, entregar únicamente la definición pública de la actividad actual; el proyector recibe contenido de slides por una vía autorizada separada. En un cuestionario evaluable, la clave correcta permanece privada en servidor. La versión no debe incluir archivos ni datos sensibles que se envíen a participantes.

### Interacciones y respuestas

Cada definición tiene `id`, `type`, `prompt`, `config`, `resultMode`, `revealPolicy`, `allowUpdate` y `timeLimitSeconds` opcional. La validación del servidor es discriminada por tipo y versión. En MVP `revealPolicy` es `presenter-controlled`; `resultMode` es compatible con el tipo. No aceptar un `responseSchema` arbitrario proporcionado por el cliente como autoridad.

| Tipo | Configuración | Valor válido | Resultados |
| --- | --- | --- | --- |
| `multiple-choice` | opciones con IDs únicos; `multiple`; límites `minSelections`, `maxSelections` | `{ "optionIds": ["a"] }`; IDs existentes, únicos y dentro de límites | conteos por opción; denominador = participantes con respuesta; opción múltiple puede superar 100% |
| `free-text` | `maxLength` entre 1 y 2000 | `{ "text": "..." }`, recortar espacios, no vacío, longitud limitada | lista moderada y anonimizada; nunca mostrar HTML como ejecutable |
| `scale` | `min`, `max`, `step`, `minLabel`, `maxLabel` | `{ "value": 3 }`, número finito, en rango y alineado al paso | distribución, cantidad y media |

`allowUpdate=false`: primera respuesta confirmada gana; reintento idéntico idempotente devuelve éxito previo, valor distinto devuelve `ALREADY_SUBMITTED`. `allowUpdate=true`: reemplazo serializado, guardando tiempos; agregados se recalculan o actualizan de forma idempotente. Cada envío incluye `requestId` único para reintentos y `expectedActivityId`; servidor deriva UID de Auth. Al cambiar de actividad, descartar borrador local anterior o conservarlo separado y claramente sin enviarlo de forma automática. Un límite temporal, si se usa, se calcula con `openedAt` de servidor; al vencer se considera cerrada aunque un temporizador cliente falle.

### Registro modular

Cada módulo aporta tipo y versión, validador de configuración, validador servidor de respuesta, componente móvil, render de resultados y función de agregación. Un registro discriminado selecciona el módulo; código desconocido falla de forma segura, sin ejecutar contenido arbitrario. El servidor vuelve a validar todo incluso si el cliente comparte esquemas.

## 5. Ciclo de sesión y sincronización

Estados de sesión: `lobby` → `live` → `ended`; `ended` es terminal. Fase de actividad: `none`, `open` o `closed`. Al iniciar, posición inicial; cada navegación válida verifica propietario, sesión activa y revisión esperada, cierra la actividad previa y abre la nueva si existe. El comando de cerrar mantiene el slide; abrir solo es válido para actividad del slide actual. Publicar/ocultar resultados es un comando independiente. Finalizar cierra la actividad, invalida nuevas admisiones y respuestas y produce estado final. Comandos inválidos devuelven error explícito sin modificación.

**Autoridad y carrera:** Firestore es la única autoridad para sesión, admisión y aceptación de respuestas. Una transacción de navegación/cierre modifica el documento de sesión y crea un evento outbox con revisión incremental. Una transacción de respuesta lee ese mismo documento, valida `live`, fase, actividad, membresía, hora y configuración inmutable, y escribe respuesta/recibo. La transacción se reintenta ante conflictos: un envío que se serializa después del cierre se rechaza; uno que se serializa antes se acepta. No existe atomicidad entre Firestore y RTDB.

Un trabajador confiable publica cada snapshot outbox en RTDB mediante transacción condicional: solo sustituye si `revision` entrante es mayor que la almacenada. Marca entrega después, tolera reintentos y un proceso de reconciliación repone la última revisión autoritativa cuando falla o llegan eventos fuera de orden. Si RTDB está retrasada, el usuario puede ver una actividad anterior pero el servidor rechazará su envío con `STALE_ACTIVITY`/`ACTIVITY_CLOSED`; el cliente refresca y explica el cambio. No prometer entrega instantánea ni orden entre servicios. Agregados se generan con estrategia idempotente que evite doble conteo; reconciliar a partir de respuestas cuando sea necesario.

Cliente se suscribe al snapshot completo actual, aplica solo revisiones mayores, resuelve saltos desde el snapshot sin necesitar todos los eventos, y elimina listeners al salir. Ingreso tardío obtiene estado actual; al reconectar lee snapshot vigente antes de habilitar envío y conserva el último estado en modo desconectado, sin afirmar que una respuesta se guardó. Una respuesta solo se confirma tras respuesta positiva del servidor; ante timeout reintentar el mismo `requestId`. `slidechanged` se usa para reflejo visual, sin bucles de comando. Presence RTDB usa `.info/connected`, `onDisconnect` y un nodo por conexión; no es prueba de identidad ni recuento exacto de personas. Un usuario con varias pestañas cuenta una vez mientras tenga al menos una conexión.

## 6. API de comandos y errores

Usar callable Functions autenticadas o endpoints equivalentes con verificación de token. Todos los cuerpos se validan del lado servidor, con límites de tamaño y auditoría mínima. `requestId` es identificador aleatorio de operación; persistir recibo asociado al actor y operación para deduplicar. No registrar texto libre en logs.

| Operación | Entrada | Salida y condiciones |
| --- | --- | --- |
| `createSession` | `presentationId`, `versionId`, `requestId` | `sessionId`, código y QR; propietario de versión; generar código aleatorio de corta vida sin colisiones mediante reserva transaccional. |
| `joinSession` | `code`, `alias?`, `requestId` | `sessionId`, rol miembro; UID anónimo o autenticado, código válido, sesión no finalizada y cupo. Admisión repetida del mismo UID es idempotente. |
| `controlSession` | `sessionId`, `command`, `expectedRevision`, `requestId`, parámetros | snapshot/revisión; verificar propietario, transición y versión; conflicto devuelve `REVISION_CONFLICT` y revisión vigente. |
| `submitResponse` | `sessionId`, `expectedActivityId`, `value`, `requestId` | recibo y respuesta propia; verificación y transacción descritas arriba. |
| `exportSession` | `sessionId`, formato | solo propietario; CSV con escape de fórmulas o JSON; datos privados no son públicos. |

Errores estables: `UNAUTHENTICATED`, `FORBIDDEN`, `INVALID_ARGUMENT`, `INVALID_CODE`, `SESSION_FULL`, `SESSION_ENDED`, `REVISION_CONFLICT`, `STALE_ACTIVITY`, `ACTIVITY_CLOSED`, `ALREADY_SUBMITTED`, `RATE_LIMITED`, `UNAVAILABLE`. No revelar si un código pertenece a una sesión privada más allá de lo necesario. Código corto no es secreto suficiente: generar con entropía adecuada, caducidad, límite de intentos por identidad y señal de red cuando esté disponible; aplicar controles de abuso y App Check como defensa adicional, sin considerarlo autorización. Nunca confiar exclusivamente en límites locales. Registrar métricas sin guardar tokens ni respuestas libres.

## 7. Seguridad, privacidad y operaciones

Reglas Firestore y RTDB cierran acceso por defecto. Los clientes no escriben sesiones, respuestas, agregados ni membresías directamente: solo Functions con Admin SDK y validación propia. Propietario lee sus presentaciones y reportes; participante lee solo su membresía/respuesta y estado público de sesión a la que fue admitido; no puede enumerar otros miembros ni respuestas. El proyector necesita credencial de lectura con alcance a sesión y expiración; una opción es acceso autenticado del propietario en un dispositivo separado. Si se implementan enlaces de proyección delegados, diseñar revocación y credencial separada; no reutilizar el código de ingreso como privilegio. Las reglas RTDB permiten leer snapshot únicamente a miembros admitidos o propietario autorizado y escribir solo el nodo de presencia propio validado; proteger las marcas de membresía contra escritura cliente. Implementar reglas y pruebas en emuladores, no copiar pseudorreglas a producción.

Admisión en dos bases no es atómica: Function confirma membresía Firestore, crea autorización RTDB mediante operación idempotente y devuelve éxito solo tras verificar ambas; reintentos y reconciliación reparan registros parciales. Si falla, cliente muestra error y reintenta; permisos RTDB nunca se conceden sin admisión validada. La revocación y finalización deben retirar acceso RTDB según política y cerrar listeners; estado final puede mantenerse accesible temporalmente a admitidos. Evitar claves secretas en código, repositorio, URLs y ejemplos; configuración pública Firebase no sustituye las reglas.

Sanitizar Markdown/HTML con una lista permitida, bloquear scripts y URLs peligrosas, aplicar CSP adecuada y moderar texto antes de proyectar. Recopilar solo alias opcional y respuestas; indicar uso y retención antes de unirse. Propuesta: retener respuestas 30 días, con eliminación anticipada por propietario y limpieza programada, incluyendo subcolecciones, agregados, archivos y códigos; la cifra requiere decisión del responsable. Evitar identificar menores; obtener autorizaciones y ajustar retención a la política aplicable antes del uso escolar. Borrado debe ser verificable e idempotente. Storage queda cerrado salvo medios autorizados con límites de tipo/tamaño; dibujos son futuros.

Usar proyecto Firebase independiente para desarrollo y producción, variables de entorno de ejemplo, emuladores, cuenta de servicio con privilegios mínimos y alertas de presupuesto. Verificar cuotas y precios actuales de Firebase y requisitos de facturación antes de un evento; presupuesto alerta, no límite garantizado de gasto. Medir lecturas, conexiones, transferencia y ejecuciones; no transmitir respuestas privadas a todos. Backups y restauración de datos relevantes, alertas de errores de proyección y pruebas de recuperación. Configurar dominio solo con autorización y acceso real.

## 8. Pruebas y aceptación

| Área | Prueba o criterio |
| --- | --- |
| Flujo | Crear sesión con presentación de ejemplo; dos móviles se unen; navegar y responder cada tipo; publicar resultados; finalizar y exportar. |
| Sincronización | Cambio, ingreso tardío, salto de revisiones, orden inverso, reconexión, fallo temporal de RTDB y reconciliación. Objetivo p95 < 2 s desde confirmación de comando a render móvil en entorno y red documentados; registrar distribución y fallos. |
| Escala | Ensayo con 100 asistentes más panel y proyector; describir infraestructura, red, duración, datos, número de ejecuciones y tasa de error. Meta, no garantía. |
| Integridad | Envíos simultáneos y duplicados, mismo requestId, allowUpdate, cierre simultáneo, comando obsoleto y reintento tras timeout. Solo confirmar respuesta persistida. |
| Seguridad | Pruebas en emuladores: participante no puede navegar, leer respuestas ajenas ni notas, ni admitir miembros; no miembro no lee estado; propietario solo accede a sus sesiones; reglas Storage y presencia. |
| UX | Chrome y Safari móviles modernos, escritorio, teclado, lector de pantalla, contraste, tamaños táctiles, conexión inestable y estados vacíos. |
| Contenido | JSON inválido, IDs duplicados, tipos desconocidos, esquema incompatible y contenido malicioso rechazados. |

Documentar comandos, versiones, condiciones y resultados; no presentar objetivos de rendimiento como pruebas aprobadas. Pruebas automatizadas unitarias de validadores y agregadores, integración de Functions y reglas con Firebase Emulator Suite, y extremo a extremo con múltiples contextos de navegador. Hacer pruebas de carga controladas en entorno autorizado y limpiar datos al terminar.

## 9. Roadmap y estructura propuesta

1. **MVP:** infraestructura local, importación declarativa, sesiones, móvil, proyector, panel, tres interacciones, resultados y seguridad.
2. **Experiencia visual:** editor, dibujo, arrastrar y nube de palabras, temas y plantillas. Diseñar almacenamiento y accesibilidad de cada módulo.
3. **Plataforma educativa:** biblioteca institucional, informes por estudiante, ritmo individual e integración opcional con Socrates, con consentimiento y controles de identidad.
4. **Asistencia inteligente:** generación y análisis asistidos, con revisión humana, privacidad y evaluación específicas.

```text
geek-slides/
  src/{app,components,features,interactions,lib,styles}/
  functions/src/{sessions,responses,projection,reports}/
  tests/{unit,integration,e2e}/
  firebase.json  firestore.rules  database.rules.json  storage.rules
  firestore.indexes.json  README.md
```

Organizar `features` por presentations, sessions, participant, presenter, projector y reports; `interactions` por registry y cada tipo. Mantener lógica compartida de esquemas libre de dependencias de UI y verificarla en servidor. Entregar configuración de emuladores, índices, script de carga de ejemplo y proceso de despliegue. El despliegue real requiere proyecto, permisos y configuración de facturación adecuados.

## 10. Referencias oficiales para el implementador

- [Reveal.js: API y eventos](https://revealjs.com/events/)
- [Firebase: Emulator Suite](https://firebase.google.com/docs/emulator-suite)
- [Firestore: transacciones](https://firebase.google.com/docs/firestore/manage-data/transactions)
- [Realtime Database: capacidades offline y presencia](https://firebase.google.com/docs/database/web/offline-capabilities)
- [Firebase Security Rules](https://firebase.google.com/docs/rules)
- [Firebase: precios](https://firebase.google.com/pricing)

Las referencias deben verificarse al implementar; este paquete no afirma haber desplegado ni probado el producto.
