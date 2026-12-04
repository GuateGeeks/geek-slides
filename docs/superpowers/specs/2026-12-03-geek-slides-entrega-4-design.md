# Geek Slides — Entrega 4 (Geeky, color y movimiento): diseño

**Fecha:** 2026-12-03 · **Estado:** diseño listo para planificar. El responsable pidió no hacer ronda de preguntas, así que **todo lo que no esté marcado [Pedido] es decisión del coordinador o del diseñador**; la sección 18 las lista todas para revisarlas al leer.
**Base:** `master` en `b070c84`. Siguen vigentes los diseños de las Entregas 1, 2 y 3 salvo lo que este documento cambie. Contexto de la charla: `IA-en-tus-manos-GuateGeeks.md` (raíz del repo, sin versionar).
**Marcas de evidencia:** **[V]** comprobado leyendo el código real o ejecutando un experimento de solo lectura; **[I]** inferido, a confirmar al implementar. Lo que no lleva marca es especificación.
**Revisión de constructor (2026-12-03):** el documento se contrastó sección por sección con el código de `b070c84`, con `@guategeeks/geeky` 1.2.0 (`src/live`, `types/`) y con las pruebas existentes; lo corregido o decidido en esa pasada está en las filas 46–61 de la sección 18 y en los riesgos 19–22.
**Material de apoyo (carpeta local sin versionar; este documento se basta sin ella):** `.superpowers/e4/design/final/` contiene `mock.html` (maqueta sin red), `shots/*.png` (capturas de las seis pantallas, dos hojas de componentes y dos comprobaciones a 360 × 640), `tokens.mjs`, `contrast.mjs` y `contrast.out.md`. Los prototipos de Geeky, ya compilados con el TypeScript del repo, están en `…/e4/design/tmp/ts/src/`. Si la carpeta ya no existe, nada de lo que sigue depende de ella.

## 1. Intención

**[Pedido]** «Agregar interactividad y animaciones, mejorar el apartado visual completamente, integrar a Geeky como compañero en la experiencia (especialmente en splash, loaders, pantallas de espera y espacios donde se aproveche), agregar visuales, agregar animaciones, colores más vivos.»

Qué significa en concreto:

1. **Geeky acompaña.** La mascota real de GuateGeeks (un par de anteojos con ojos, paquete `@guategeeks/geeky` 1.2.0) aparece antes de que cargue JavaScript, mientras se conecta, en las salas de espera, al confirmar una respuesta, en el veredicto del quiz, en los errores y en el cierre; reacciona a lo que pasa en la sala y dice frases cortas propias de Geek Slides.
2. **Aspecto nuevo completo.** Un solo sistema visual, «Tablero»: escenario ciruela oscuro para teléfono y proyector, herramientas claras para el presentador, bloques de color vivo anclados en la marca GuateGeeks y en los acentos de Geeky, piezas que se pulsan, pegatinas de equipo y cintas.
3. **Movimiento con reglas.** Entradas, pulsaciones, barras que crecen, sellos y celebraciones con cinco duraciones y cinco curvas; nada se mueve sin fin y todo queda quieto con `prefers-reduced-motion`.
4. **Interactividad nueva** desde el teléfono y el panel: reacciones con emoji que flotan en el proyector, estado rápido («Tengo una pregunta», «Me perdí», «Listo») que el presentador ve como conteo, «Aplausómetro», «Celebrar», tabla de puntos en el teléfono, tocar a Geeky y vibración breve.
5. **La charla usa todo lo anterior:** el deck gana el campo `geeky` en unos veinte slides y la guía del facilitador explica cuándo lanzar el Aplausómetro y «Celebrar».

## 2. Objetivos

Con `presentaciones/ia-en-tus-manos.json` importada (ya con `geeky`) y una sesión creada:

1. Al abrir cualquier ruta se ve a Geeky sobre fondo ciruela antes de que cargue el paquete de JavaScript, y pasa a la primera pantalla sin destello blanco ni salto.
2. En `/join`, «Conectando…», la sala de espera del teléfono y del proyector, «Mira la pantalla principal», la confirmación de envío, el veredicto del quiz, los errores y el cierre hay **un** Geeky, que hace una acción acotada, dice una frase del banco de la sección 9.7 y vuelve al reposo.
3. Teléfono, proyector y panel usan los tokens de la sección 7; `node contrast.mjs` (convertido en prueba unitaria) pasa con 0 fallos; no queda ningún hex ni milisegundo suelto en componentes.
4. Un asistente toca una reacción y esta flota en el proyector en menos de dos segundos; el presentador las apaga con un interruptor y dejan de verse.
5. Un asistente marca «Me perdí» y el panel muestra el conteo del slide actual; nada de eso aparece en el proyector ni en otros teléfonos.
6. El presentador lanza el Aplausómetro (10 s): los teléfonos muestran el botón gigante, el proyector un medidor con pico; al terminar queda el pico hasta quitarlo o cambiar de slide.
7. «Celebrar» lanza confeti en proyector y teléfonos una sola vez; recargar una página no lo repite.
8. En un slide de tabla de puntos el teléfono muestra la tabla con el equipo propio resaltado.
9. Un slide con `geeky: { action, say? }` hace que el Geeky del proyector ejecute esa acción y muestre esa frase.
10. `npm run typecheck`, `test:unit`, `test:emu`, `test:e2e` (con movimiento reducido) y `build` pasan; las presentaciones y sesiones anteriores siguen funcionando sin migración.

## 3. No objetivos (quedan para después)

- Dibujo libre, preguntas del público con votos, subir imágenes, sonido, 3D / three.js, `createGeekyAssistant` (D5, D1).
- Instalar el sistema de diseño de GuateGeeks (paquetes privados): solo se adoptan sus valores y reglas (D2).
- Puntos propios acumulados en el teléfono («Llevas N pts») y fila individual propia en la tabla: el estado público no los trae y no se agrega servidor para eso.
- Enviar el pico del Aplausómetro a los teléfonos o guardarlo: vive solo en el proyector.
- Reacciones en la sala de espera, reacciones con texto, elegir emoji fuera del conjunto fijo.
- Que Geeky siga el puntero o mire a un elemento (`followPointer`, `lookAt`, `anchor`): su mirada sale de la acción que ejecuta.
- Geeky dentro de los slides de Reveal, como fondo, o animado en las herramientas del presentador.
- Temas configurables, modo claro para el escenario, editor visual.
- Sincronizar el cronómetro con el reloj del servidor (sigue con el reloj del dispositivo; solo el Aplausómetro y «Celebrar» usan reloj de servidor).

## 4. Anti-objetivos (fracaso aunque «funcione»)

- Que un alias, un texto libre o cualquier cosa escrita por un asistente llegue a RTDB, a un log, a una animación o al globo de Geeky (D7). Las rutas nuevas solo aceptan enteros y cuatro cadenas fijas.
- Que una frase de Geeky sea la única portadora de un mensaje: junto a cada frase hay siempre un texto de estado que dice lo mismo.
- Que Geeky tape un control, robe un toque, mueva el layout al aparecer o siga moviéndose sin fin.
- Que el color sea el único canal: equipos, opciones y estados llevan siempre número, letra, palabra o icono.
- Que la pantalla previa a JavaScript se quede tapando la app si algo falla.
- Que un teléfono viejo, una sesión o una presentación anterior a esta entrega dejen de funcionar, o que el proyector necesite la red para fuentes, logo o Geeky.
- Que el pico del Aplausómetro se presente como un resultado o un ranking: no es un voto.
- Que parezca un juego infantil: público de 18 a 40 años; nada de trofeos, coronas, podio oro-plata-bronce ni expresiones inventadas para Geeky.

## 5. Restricciones y garantías que se conservan

| Garantía | Cómo la respeta esta entrega |
|---|---|
| Solo las funciones escriben en Firestore (D7) | Los cinco comandos nuevos van por `controlSession`. Reacciones, estado rápido y aplausos son RTDB con reglas |
| RTDB solo para datos efímeros, con reglas (D7) | Tres rutas nuevas, un nodo por persona, validadas campo a campo; el panel las borra al terminar la sesión |
| Moderación antes de proyectar texto (D7) | Nada nuevo proyecta texto de asistentes. `geeky.say` es texto del presentador, como el cuerpo del slide |
| El proyector no depende de la red para sus recursos (D7) | Geeky Live es un chunk propio del build; el logo y el SVG estático van en el paquete; emoji con fuentes del sistema |
| Sin dependencias nuevas salvo Geeky (D7) | Una dependencia: `@guategeeks/geeky`. Sin librería de animación (D4) ni de gráficas |
| `schemaVersion` sigue en 1; solo campos opcionales (D6) | `slide.geeky` es opcional; estado de sesión y público ganan campos con valor por defecto |
| Tipografías actuales (D8) | Bricolage Grotesque y Atkinson Hyperlegible Next; se añade el eje de ancho de Bricolage (mismo paquete) |
| Textos que las pruebas comprueban (D10) | Ninguno cambia. La sección 15.1 lista las aserciones de **clases** que sí cambian y la 11.6 los textos nuevos |
| Reglas de las Entregas 1–3 | Respuesta correcta nunca antes de publicar; alias solo con el interruptor; todo lo de la spec de la Entrega 3, sección 4 |
| Contratos de pruebas T1–T22 (inventario de la superficie) | Sin `<img>` para Geeky; un solo `role="status"` y un solo temporizador donde hoy se exige; contadores en un solo nodo de texto; contrato de Reveal intacto. Detalle en 15 |

## 6. Enfoques considerados

### 6.1 Dirección visual

Se maquetaron tres direcciones completas (tokens, seis pantallas, hoja de componentes, tabla de contraste calculada) y las evaluó un panel con tres lentes: legibilidad en sala, gusto del dueño y costo de construcción.

| Dirección | Idea | Lo mejor | Por qué no ganó, o qué se le corrigió |
|---|---|---|---|
| **A · «Escenario»** | Teatro: fondo índigo, un haz de luz sobre Geeky, cifras condensadas enormes | Escala tipográfica del proyector; `ink` constante con un token `canvas` aparte; única que dibujó el contexto claro; equipos con un solo hex | El haz casi no se veía y lo que quedaba era «la app de hoy con otro tinte»; paleta de gráficas apagada (mostaza, oliva); cinco variables de haz ajustadas a mano por pantalla; Geeky recoloreado a coral; copia cambiada («Enviar respuesta») |
| **B · «Tablero»** (elegida) | Juego de mesa cooperativo: tablero ciruela, teclas con caída dura, pegatinas, bloques de color plano | El fondo más reconocible como ciruela GuateGeeks; la opción elegida se vuelve entera de su color (el estado seleccionado más fuerte a pleno sol); bloques brillantes con tinta oscura que aguantan el deslumbramiento del proyector; sin desenfoques ni filtros (lo más barato de pintar); conserva la copia | Se corrigió lo que el panel marcó (6.2) |
| **C · «Mesa de taller»** | Fanzine: papel recortado, cintas, nota adhesiva amarilla para Geeky | La más distintiva y adulta; mejor voz de Geeky; bordes reales en controles sin seleccionar; sin Geeky en la pantalla de quiz | Amarillo con siete oficios a la vez; texto girado y ruido de fondo bajo el texto; 49 `clip-path` y sombras con desenfoque sobre el anfitrión de Geeky; invertía la polaridad `.theme-dark`; sin hoja de componentes ni contexto claro |

Puntajes (0–10): sala A 7 · **B 7.5** · C 6; dueño A 5.5 · B 7 · **C 7.5**; construcción **A 7** · B 5.5 · C 4. Suma: B 20, A 19.5, C 17.5. Ganó B por ser la única sin un puntaje bajo en legibilidad ni en gusto, y porque sus defectos de construcción se arreglan con injertos de A (6.2), mientras que los de A (identidad) y C (costo) no.

### 6.2 Qué se cambió en «Tablero» antes de fijarlo

| Defecto señalado | Resolución (todo dibujado en la maqueta final) |
|---|---|
| Las piezas oscuras no tenían borde perceptible (1.10–1.29:1) | Toda pieza oscura quieta o sin elegir lleva borde de 2 px en `line-strong` (4.65 sobre el tablero, 3.96 sobre `surface`, 3.25 sobre `surface-2`); la opción sin elegir muestra además un aro vacío de 28 px. Pares en la tabla de contraste |
| `ink` cambiaba de significado entre contextos | `ink` es constante (`#1f0d2e`) y el fondo de página pasa a `canvas` (de A). `inverse` / `on-inverse` para piezas de polaridad contraria (de C) |
| Geeky sobre un tapete de color que cambiaba por pantalla: se leía como un cuerpo y como una mascota distinta cada vez; tapetes colocados a mano; confeti de Geeky sin contraste sobre el tapete | **Sin tapetes.** Geeky va siempre desnudo sobre el tablero con una sola montura lila (`geeky`, 7.97:1) y su globo crema en flujo. Los bloques de color quedan como escenografía, nunca detrás de él |
| Geeky junto a la pregunta del quiz le quitaba 128 px de ancho | Sin Geeky mientras la persona responde (de C). Aparece en la fila de estado al enviar |
| Cronómetro del proyector pequeño (50 px) | Cifra de 84 px en ficha de 104 px (de A); teléfono 26 px en ficha de 44 px. El dial se elimina; queda la mecha |
| Tabla: nombres de equipo de 27 px en tinta sobre pegatinas giradas | Tecla de 64 px con el número en el color del equipo + «Equipo N · Nombre» en `fg` a 35 px (de A y C). Las pegatinas quedan solo en el teléfono |
| «Más votada» de 22 px, conteos sueltos, porcentajes de 46 px | Etiqueta de 30 px; conteo y porcentaje juntos a 60 px en el nodo que ya existe («12 · 39 %») |
| Barra de reacciones apretada, a 20 px de «Enviar» | Cinco teclas de 56 × 48 px con 12 px de separación; la barra **no existe** mientras hay una actividad abierta o un Aplausómetro; el estado rápido sale de la barra y es una fila propia |
| Fichas 2 y 3 del podio con colores de equipo | Fichas de puesto neutras (`well` con cifra `fg`) |
| Geeky recortado por `overflow: hidden` en la tabla | Geeky va en la cabecera del panel, que no recorta |
| Foco con `outline: none` | Contorno real de 3 px con separación de 3 px, blanco en escenario y violeta en herramienta |
| Logo sobre placa crema (letras a 2.07 y 2.40:1) | Logo directamente sobre el tablero (letras a 8.21 y 7.06:1). Se acepta por escrito que el aro ciruela del logo queda a 2.90:1 y sus detalles marrones a 1.43:1: los logotipos están exentos y no se recolorea una marca |
| Etiquetas de 12.5 px; rótulos atenuados finos | Etiquetas de 14 px; los rótulos no correctos se atenúan en color pero conservan el peso 600 |
| Contexto claro sin dibujar | Hoja `components-light.png` |
| «Enviar» y barra en posición absoluta sobre un marco fijo | Teléfono en flujo real (columna flex). Comprobado a 360 × 640 con seis opciones y pregunta de 90 caracteres: «Enviar» queda fijo abajo, las opciones pasan por debajo y al final no hay solape (última opción termina en y = 524, la barra empieza en y = 544) **[V]** |
| Un emoji caía a un glifo de contorno | Pila de fuentes de emoji en color explícita (7.7); en las capturas los cinco salen en color **[V]** |
| Violeta `#7f47ff` a 3.14:1 sobre `surface` y lejos de la marca | `secondary` es lila `#b79cff` en escenario (7.97:1) y la ciruela de marca `#685599` en herramienta |
| Tapete de 452 × 316 px que podía chocar con el texto del slide; reacciones sin carril | Sin tapete. Las reacciones suben por un carril reservado a la izquierda que el slide y los paneles nunca ocupan (10.3) |
| Bricolage condensada en tamaños pequeños | `font-stretch` 78–80 % solo desde 60 px en el proyector y 40 px en el teléfono; 88 % en títulos de panel, nombres y cifras; 100 % en el resto |
| Código de unión: la `Q` de Bricolage parece una `O` subrayada | Código en Atkinson Hyperlegible Next 800 (ya estaba en B) |
| «Llevas 200 pts» y un globo con contenido de la pregunta | Eliminados: el teléfono no conoce su total y Geeky no habla del contenido |

Injertos que **no** se tomaron y por qué: «conteos con su unidad» (el texto «12 · 39 %» es un nodo comprobado por pruebas; la unidad la da la pastilla «N respuestas»); `focus-on-inverse` (en escenario no hay controles enfocables sobre crema: se fija como regla); Geeky posado sobre el borde del QR (el QR no se toca); cifras gigantes para «27 conectados» al tamaño de A (queda en 76 px, un solo nodo de texto).

### 6.3 Otras decisiones

| Decisión | Elegido | Descartado |
|---|---|---|
| Cómo se dibuja Geeky | Geeky Live con cuerpo SVG, cargado en diferido tras un envoltorio que pinta primero el SVG estático del paquete (D1) | Reproductor clásico por estados (9 estados, sin acciones `tech-*`); cuerpo 3D (three.js, prohibido); Lottie o vídeo (dependencia y peso); copiar archivos de Geeky al repo (D1) |
| Color de la montura | `frameColor: "currentColor"` y un token CSS | Un hex por fondo y `setFrameColor`: hex en componentes (D2) y reconstruye el SVG |
| Dónde vive Geeky en el proyector | Fuera de Reveal, uno solo, en un hueco de tres | Dentro de cada `<section>`: una instancia por slide y toca el contrato de Reveal |
| Transporte de reacciones, estado rápido y aplausos | El teléfono escribe en RTDB un nodo por `uid`; lee solo la cuenta anfitriona | Una función invocable por reacción: 40 personas tocando a la vez son cientos de invocaciones por minuto, con latencia de arranque y 3 escrituras de Firestore cada una, para un dato que caduca en segundos. Lista con `push`: almacenamiento sin tope y límite de frecuencia esquivable |
| Estado de sala para las reglas | Las reglas no conocen el estado de la sesión; quien lee (proyector, panel) ya lo conoce y filtra | Espejar interruptores en RTDB: una escritura no transaccional más y un modo de fallo nuevo |
| Aplausómetro y «Celebrar» | Comandos de `controlSession` que dejan una marca en el estado público, comparada con reloj de servidor | Eventos por RTDB escritos por el anfitrión: otra ruta y otra regla sin ganar nada |
| Tiempo de servidor | `.info/serverTimeOffset` de la conexión RTDB que todos ya tienen | Sincronizar relojes con una función propia |
| Animación | CSS y Web Animations API (D4) | Librería de animación |
| Catálogo de acciones por slide | Lista cerrada en `shared/src/geeky.ts`, validada al importar; solo crece | Texto libre: un id desconocido lanza `RangeError` en el motor |
| Paleta de gráficas | Dos pasos por tono mediante variables CSS (vivo en escenario, profundo en herramienta) | Un solo paso con contorno: en claro varios tonos quedaban bajo 3:1 |
| Colores de equipo | Un hex por equipo en los dos contextos, tinta fija, contorno de 2 px en claro | Dos pasos: `teamColor()` dejaría de devolver un hex y la prueba que calcula su contraste perdería sentido |

## 7. Sistema visual: «Tablero»

La pantalla es un **tablero ciruela oscuro** y todo lo que hay encima es una pieza física. Una regla lleva el sistema y es lo que hay que recordar:

- **Caída dura debajo = se puede pulsar** (teclas y opciones; bajan al pulsarlas).
- **Borde crema troquelado y un leve giro = es una insignia** (pegatina de equipo; nunca se pulsa; solo en el teléfono).
- **Bloque de color inclinado que se sale por un borde = escenografía** (nunca debajo de texto, nunca detrás de Geeky).
- Nada más lleva sombra. No hay desenfoques, brillos, vidrio ni degradados suaves.

El color llega en **bloques planos** y cada uno significa algo: coral actúa, la opción elegida se vuelve entera de su color, tu equipo es una pegatina, sol marca lo ganado.

Capturas de referencia (maqueta final): `phone-waiting.png`, `phone-quiz.png`, `phone-feedback.png`, `proj-lobby.png`, `proj-results.png`, `proj-scoreboard.png`, `components.png` (escenario), `components-light.png` (herramienta), `phone-quiz-small.png` y `phone-waiting-small.png` (360 × 640).

### 7.1 Tokens de color

Se conservan los nombres actuales (D3). **Los valores por defecto (`@theme`) son los de la herramienta clara; `.theme-dark` los redefine para el escenario.** Es la polaridad que el código ya usa: `Layout` pone `.theme-dark` en `/join` y `/s/*`, `ProjectorPage` en sus pantallas y `ControlPage` en la isla «Slide actual» **[V]**. Un componente lee el mismo token en los dos contextos.

| Token (`--color-…`) | Papel | Escenario (`.theme-dark`) | Herramienta (por defecto) | Hoy |
|---|---|---|---|---|
| `ink` | Tinta. **Constante en los dos contextos**: texto sobre rellenos vivos (`bg-primary text-ink` sigue valiendo) y color de las piezas oscuras. Ya no es «el fondo de la página» | `#1f0d2e` | `#1f0d2e` | `#0b1020` |
| `surface` | Tarjetas, paneles, barras, opción en reposo | `#2f1a45` | `#ffffff` | `#141b34` |
| `line` | Líneas decorativas, borde de tarjeta, puntos del tablero. Nunca es el único límite de un control | `#5b3d7d` | `#d3c6e3` | `#27305a` |
| `fg` | Texto principal | `#fff6e9` | `#1f0d2e` | `#f4f6fb` |
| `muted` | Texto secundario | `#c9b6dc` | `#5d4a72` | `#a9b2d0` |
| `primary` | Coral: el relleno de la acción («coral actúa»), siempre con `on-primary` encima | `#ff7a4d` | `#ef4c0f` | `#19c39c` |
| `secondary` | Lila en escenario, ciruela de marca en herramienta: acción secundaria, bloques de escenografía | `#b79cff` | `#685599` | `#7c5cff` |
| `accent` | Sol: cintas, primer puesto, puntos, estado rápido activo | `#ffd23f` | `#a1830f` | `#ffb627` |
| `danger` | Error, respuesta incorrecta, últimos 10 segundos | `#ff5d6c` | `#d0103f` | `#ff5a6e` |

Tokens nuevos:

| Token (`--color-…`) | Papel | Escenario | Herramienta |
|---|---|---|---|
| `canvas` | Fondo de página: el tablero (escenario) o el escritorio (herramienta) | `#1f0d2e` | `#f5f0fa` |
| `surface-2` | Nivel elevado: fichas, teclas quietas, teclas deshabilitadas, filas 2–3 del podio | `#40265c` | `#ebe3f5` |
| `well` | Pozo: pista de barras, mecha, pasos de espera, campos en escenario, fichas de puesto | `#0e0517` | `#ebe3f5` |
| `edge` | Contorno y caída dura de las piezas vivas; módulos del QR; en herramienta, contorno de los rellenos de equipo | `#0e0517` | `#1f0d2e` |
| `line-strong` | Borde de toda pieza oscura quieta, de campos y del aro de opción (≥ 3:1 sobre cada superficie); barra neutra | `#9273b8` | `#806a9c` |
| `inverse` | Pieza de polaridad contraria: en escenario, crema (globo de Geeky, teclas del código, «Más votada»); en herramienta, isla oscura (slide actual de la lista «Slides») | `#fff6e9` | `#1f0d2e` |
| `on-inverse` | Texto sobre `inverse` | `#1f0d2e` | `#fff6e9` |
| `on-primary` | Texto sobre `primary` | `#1f0d2e` | `#1f0d2e` |
| `primary-fg` | Coral como texto o trazo fino sobre la página | `#ff7a4d` | `#b8350a` |
| `on-secondary` | Texto sobre `secondary` | `#1f0d2e` | `#ffffff` |
| `secondary-fg` | Violeta como texto | `#b79cff` | `#5a4690` |
| `on-accent` | Texto sobre `accent` | `#1f0d2e` | `#1f0d2e` |
| `accent-fg` | Sol como texto (código en la barra de unión, «+100») | `#ffd23f` | `#765a00` |
| `on-danger` | Texto sobre `danger` | `#1f0d2e` | `#ffffff` |
| `danger-fg` | Peligro como texto | `#ff8590` | `#c00f3a` |
| `success` | Correcto, recibido, conectado | `#4be3ae` | `#0e8661` |
| `on-success` | Texto sobre `success` | `#1f0d2e` | `#ffffff` |
| `success-fg` | Éxito como texto (contador de conectados) | `#4be3ae` | `#0a6e4f` |
| `warning` | Reconectando, atraso, cronómetro ≤ 120 s | `#ffb02e` | `#b0530a` |
| `on-warning` | Texto sobre `warning` | `#1f0d2e` | `#ffffff` |
| `warning-fg` | Aviso como texto | `#ffb02e` | `#8f4306` |
| `sky` | Cielo: mecha en calma, medidor del Aplausómetro, información, escenografía | `#3fd0ff` | `#117d9d` |
| `on-sky` | Texto sobre `sky` | `#1f0d2e` | `#ffffff` |
| `pink` | Rosa: escenografía y confeti | `#ff8fc0` | `#c7137c` |
| `on-pink` | Texto sobre `pink` | `#1f0d2e` | `#ffffff` |
| `focus` | Contorno de foco | `#ffffff` | `#5b21d6` |
| `geeky` | Montura de Geeky (llega por `currentColor`) | `#b79cff` | `#34314f` |

Por qué se separan relleno y texto (`primary` / `primary-fg`): ningún color puede estar a ≥ 4.5:1 contra una página casi blanca y a la vez llevar tinta oscura a ≥ 4.5:1. En escenario coinciden salvo en `danger`.

Reglas de uso:

1. **Componentes solo con tokens** (D2): ni hex ni clases de la paleta por defecto de Tailwind (`slate-*`, `amber-*`, `red-*`, `emerald-*`, `violet-*`, `white`) en `src/`. Excepciones: el blanco del QR y su zona de silencio, y los colores internos de Geeky.
2. `secondary` nunca lleva significado por sí solo en el proyector. `line` nunca es el único límite de un control.
3. En escenario no hay controles enfocables sobre `inverse` (crema). Si algún día los hay, su foco usa `ink`.
4. El fondo de la página es `bg-canvas`; `bg-ink` queda para piezas oscuras deliberadas dentro de `.theme-dark`.

### 7.2 Forma, elevación, patrón y tipografía

| Token | Valor | Uso |
|---|---|---|
| `--stroke` | `0.1875rem` (3 px); en la raíz del proyector `0.3125rem` (5 px) | Contorno en `edge` de las piezas vivas (relleno de color) |
| `--stroke-quiet` | `0.125rem` (2 px); proyector `0.1875rem` (3 px) | Borde en `line-strong` de las piezas oscuras quietas; en `line` para tarjetas |
| `--drop` / `--drop-sm` | `0.375rem` / `0.25rem`; proyector `0.75rem` / `0.5rem` | Recorrido de tecla |
| `--shadow-key` / `--shadow-key-sm` | `0 var(--drop) 0 var(--color-edge)` / `0 var(--drop-sm) 0 var(--color-edge)` | Solo piezas que se pulsan |
| `--shadow-sticker` | `0 0 0 2px var(--color-edge), 2px 5px 0 2px var(--color-edge)` sobre un borde `3px solid var(--color-inverse)` | Pegatina de equipo |
| `--radius-key` / `--radius-card` / `--radius-sticker` | `1rem` / `1.375rem` / `0.8125rem`; proyector `1.625rem` / `2.5rem` / — | Fichas y pastillas usan `rounded-full` |
| `--pattern-pegboard` | `radial-gradient(circle at center, var(--color-line) 1.3px, transparent 1.9px)` en rejilla de 22 px (proyector: `2.2px / 3px` en 44 px) | Textura del tablero, siempre enmascarada bajo el contenido |
| `--pattern-stripes` | `repeating-linear-gradient(-45deg, transparent 0 10px, rgb(14 5 23 / .1) 10px 20px)` | Solo urgencia: cronómetro en los últimos 10 s |
| `--font-emoji` | `"Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif` | Las cinco reacciones y el botón de aplauso |
| `--geeky-sm` / `-md` / `-lg` / `-xl` / `-stage` / `-mark` | `4.5rem` / `6rem` / `9rem` / `11rem` / `16rem` (cada hueco del proyector la redefine) / `1.5rem` de alto | Caja de Geeky (9.4) |
| `--reaction-lane` | `clamp(4.5rem, 6vw, 7.5rem)` | Carril de reacciones del proyector (10.3) |

Notas de implementación para Tailwind 4:

- Colores, radios, sombras, curvas y animaciones van en `@theme` para generar utilidades (`bg-canvas`, `rounded-key`, `shadow-key`, `ease-enter`, `animate-rise`). Los tokens compuestos que citan otra variable (las tres sombras) van en `@theme inline`, para que `var(--color-edge)` y `var(--drop)` se resuelvan en el elemento y no en `:root`; si no, dentro de `.theme-dark` usarían el `edge` claro **[I]**.
- Duraciones, `--stagger`, `--stroke*`, `--drop*`, `--geeky-*`, `--reaction-lane`, `--font-emoji` y `--pattern-stripes` van en `:root` (fuera de `@theme`). **`--pattern-pegboard` cita `var(--color-line)` y por eso se declara en la regla `:root, .theme-dark { … }`**: una propiedad personalizada sustituye sus `var()` en el elemento donde se declara, así que declarada solo en `:root` llevaría para siempre el `line` claro y el tablero oscuro saldría con puntos casi blancos **[V, comportamiento de CSS]**. La misma regla vale para cualquier token futuro que cite un `--color-*`. Se usan como `duration-(--duration-base)`, `border-(length:--stroke)`, `size-(--geeky-lg)`. La raíz del proyector (`.projector-root`, clase nueva en el contenedor `fixed inset-0` de `ProjectorPage`) redefine `--stroke`, `--stroke-quiet`, `--drop`, `--drop-sm` y los radios. **Dentro de los slides de Reveal no se usan estos tokens** (Reveal ya escala el slide): allí las piezas se miden en `em`.
- Los componentes de resultados (se dibujan en proyector, teléfono y panel) miden todo en `em`: borde `0.08em`, pista `1em` de alto con `0.12em` de relleno interior.

Tipografía (D8). Se cambia el import de `src/styles/index.css` a `@fontsource-variable/bricolage-grotesque/wdth.css` (mismo paquete; el archivo latino con eje de ancho pesa 78 156 B frente a 41 344 B **[V]**):

| Uso | Fuente | Peso | `font-stretch` |
|---|---|---|---|
| Títulos de pantalla y de slide (≥ 60 px proyector, ≥ 40 px teléfono) | Bricolage Grotesque | 800 | 78–80 % |
| Títulos de panel, pregunta, nombres del podio, teclas, cifras (`numerals`) | Bricolage Grotesque | 700–800 | 88 % |
| Texto, rótulos de opción (600), globo de Geeky (600), nombres de equipo (700) | Atkinson Hyperlegible Next | 400–700 | — |
| **Código de unión** (teclas de la sala de espera y barra) | Atkinson Hyperlegible Next | 800 | — |

Si el archivo con eje de ancho no cargara, todo cae a ancho normal: ningún layout puede depender de la condensación para caber (los títulos usan `text-wrap: balance` y los nombres `truncate`). La utilidad `numerals` gana `font-stretch: 88%` y conserva `tabular-nums`.

Tamaños fijados (a 1920 px en proyector; en la app se expresan con `clamp()` y `vw` como hoy):

| Elemento | Teléfono | Proyector |
|---|---|---|
| Título de pantalla | 48 px / 0.95 | Sala de espera 112–128 px; slide `title` 2.6em; slide `content` 1.55em |
| Veredicto «¡Correcto!» | 60 px | — |
| «+100» | 108 px, `accent-fg` | — |
| Pregunta / título de panel | 26 px | 48 px (lateral), 76 px (ancho) |
| Rótulo de opción / de barra | 17 px / 600 | 38 px / 600 |
| Conteo y porcentaje («12 · 39 %») | 18 px | 60 px |
| Cronómetro | 26 px en ficha de 44 px | 84 px en ficha de 104 px |
| Etiquetas («Correcta», «Tu respuesta», «Más votada») | 14 px | 30 px |
| Tabla: primer puesto / puestos 2–3 / 4–5 | — | 96 px / 44 px / 38 px |
| Tabla: equipo (nombre, «N pts») | 17 px / 20 px | 35 px / 44 px, tecla de número de 64 px |
| Globo de Geeky | 16 px / 1.3, máx. 26ch | `clamp(1.5rem, 2.1vw, 2.75rem)` (40 px a 1920), máx. 24ch en sala de espera y el ancho del hueco en el margen |
| Código de unión | — | 104 px en teclas de 122 × 142 px; 40 px en la barra |
| «N conectados» | — | 76 px, `success-fg` |

### 7.3 Paleta categórica y colores de equipo

**Paleta categórica** (opciones A–H, barras, dona, nube de palabras). Dos pasos por tono; cada uno pasa 3:1 contra sus fondos sin depender de un contorno.

| # | Token | Nombre | Escenario | Tinta encima | Herramienta | Tinta encima |
|---|---|---|---|---|---|---|
| 1 | `--color-chart-1` | coral | `#ff7a4d` | `#1f0d2e` (7.05) | `#bf420d` | `#ffffff` (5.25) |
| 2 | `--color-chart-2` | cielo | `#3fd0ff` | `#1f0d2e` (10.11) | `#117d9d` | `#ffffff` (4.73) |
| 3 | `--color-chart-3` | sol | `#ffd23f` | `#1f0d2e` (12.59) | `#896e0e` | `#ffffff` (4.88) |
| 4 | `--color-chart-4` | lila | `#b79cff` | `#1f0d2e` (7.97) | `#862cfa` | `#ffffff` (5.59) |
| 5 | `--color-chart-5` | lima | `#b6e63a` | `#1f0d2e` (12.44) | `#617e0e` | `#ffffff` (4.67) |
| 6 | `--color-chart-6` | rosa | `#ff8fc0` | `#1f0d2e` (8.61) | `#c7137c` | `#ffffff` (5.51) |
| 7 | `--color-chart-7` | azul | `#7da2ff` | `#1f0d2e` (7.34) | `#325cfa` | `#ffffff` (5.19) |
| 8 | `--color-chart-8` | turquesa | `#1fd7be` | `#1f0d2e` (9.97) | `#04856f` | `#ffffff` (4.58) |

- `src/interactions/charts/palette.ts`: `CATEGORICAL_PALETTE` pasa a ser `["var(--color-chart-1)", …, "var(--color-chart-8)"]` (sin `color-mix` ni hex de respaldo). `seriesColor(i)` **sigue ciclando** `i % 8` (las opciones llegan hasta 20; la identidad la dan letra, rótulo, conteo y porcentaje). `NOW_COLOR = "var(--color-chart-1)"`; `BEFORE_COLOR = "var(--color-line-strong)"` con la trama que ya existe.
- Los ocho tonos del escenario sirven como **texto** sobre `surface` y `surface-2` (mínimo coral 4.94:1), así que `TEXT_ON_DARK_PALETTE` es la paleta completa (8). En claro el texto de la nube sigue en `currentColor`, como hoy.
- El color de la opción en el teléfono (tecla de la letra, y la ficha entera al elegirla) es el color de su barra en el proyector.
- `success` y `danger` **no** están en la paleta: al revelar un quiz los colores de opción ceden a los de estado (correcta = `success` + ✓ + «Correcta»; incorrecta elegida = `danger` + ✕; el resto, barra `line-strong`).
- El paso del escenario es más luminoso que la banda oscura por defecto del validador de paletas (L OKLCH 0.725–0.879 frente a 0.48–0.70). Es deliberado: la letra va **encima** del color en tinta oscura y el proyector lava los colores. El resto de comprobaciones (separación con daltonismo, croma, contraste) pasan en los dos contextos **[V, salida del validador en la propuesta B]**.

**Colores de equipo** (`src/lib/teamColors.ts`, índice = número de equipo − 1). Un hex por equipo en los dos contextos; `teamColor(i)` sigue devolviendo `{ bg, fg }` y sigue ciclando.

| Equipo (índice + 1) | Color | `bg` | `fg` | Tinta sobre `bg` | `bg` sobre tablero | `bg` sobre blanco (por eso el contorno) |
|---|---|---|---|---|---|---|
| 1 Emprende | coral | `#ff7a4d` | `#1f0d2e` | 7.05 | 7.05 | 2.58 |
| 2 Antiestafas | sol | `#ffd23f` | `#1f0d2e` | 12.59 | 12.59 | 1.44 |
| 3 Turismo | menta | `#4be3ae` | `#1f0d2e` | 11.16 | 11.16 | 1.63 |
| 4 Aprende | cielo | `#3fd0ff` | `#1f0d2e` | 10.11 | 10.11 | 1.80 |
| 5 Residuos | lima | `#b6e63a` | `#1f0d2e` | 12.44 | 12.44 | 1.46 |
| 6 Entrevista | lila | `#b79cff` | `#1f0d2e` | 7.97 | 7.97 | 2.28 |
| 7 Convivencia | rosa | `#ff8fc0` | `#1f0d2e` | 8.61 | 8.61 | 2.11 |
| 8 Comunidad | azul | `#7da2ff` | `#1f0d2e` | 7.34 | 7.34 | 2.48 |

- Un equipo es siempre número + «Equipo N · Nombre». El color sigue al equipo, nunca a su puesto.
- **Teléfono:** pegatina (relleno del equipo, tinta, borde crema, giro de −2.5°, número en un cuadro de tinta).
- **Proyector:** tecla cuadrada de 64 px con el número (relleno del equipo, cifra en tinta) + nombre en `fg` + barra del color del equipo sobre pozo. Sin pegatinas, sin giro.
- **Herramienta clara:** el relleno vivo lleva **contorno de 2 px en `edge`** (sobre blanco los rellenos están entre 1.44 y 2.58:1; el contorno da el límite, 18.18:1). Se escribe con **una sola clase para los dos contextos, `border-2 border-edge`**: en herramienta `edge` es la tinta y se ve; en escenario `edge` es `#0e0517`, igual que el pozo, y desaparece sin clases `dark-ctx:`. La llevan todos los rellenos con color de equipo: las barras de `Scoreboard` y de `TeamVoteResults`, el punto de equipo de `ModerationPanel` y `TeamsCard`, la tecla del número y los botones del voto. Sustituye al `border-current` que `Scoreboard` y `TeamVoteResults` usan hoy (15.1).

### 7.4 Contraste

`contrast.mjs` (luminancia relativa WCAG 2.x) comprueba 262 pares en los dos contextos: **0 fallos** **[V]**. La tabla completa está en el Anexo A. Los pares más justos:

| Par | Ratio | Mínimo |
|---|---|---|
| Herramienta: `on-success` sobre `success` | 4.56 | 4.5 |
| Herramienta: blanco sobre `chart-8` | 4.58 | 4.5 |
| Herramienta: blanco sobre `chart-5` | 4.67 | 4.5 |
| Herramienta: `primary-fg` sobre `surface-2` | 4.74 | 4.5 |
| Escenario: `primary-fg` y `chart-1` sobre `surface-2` | 4.94 | 4.5 |
| Escenario: `line-strong` sobre `surface-2` (borde de pieza quieta) | 3.25 | 3 |

El script se convierte en la prueba `tests/unit/web/themeContrast.test.ts`, que lee los valores de `src/styles/theme.css` y de `teamColors.ts` (15.2). Regla de proyector: lo que lleva información va en bloque vivo con tinta oscura, o en `fg` sobre `canvas` / `surface`; con 10 % de luz parásita la barra menos contrastada (coral sobre pozo) queda en 3.32:1.

### 7.5 Fondos y lenguaje decorativo

Sin archivos de imagen: todo es CSS sobre tokens.

| Pieza | Regla |
|---|---|
| **Tablero** | `background-color: var(--color-canvas)` + `--pattern-pegboard` en un `::before` con `pointer-events: none`, enmascarado con un degradado para que los puntos solo se vean donde no hay texto (banda superior en el teléfono; bordes en la sala de espera del proyector; banda izquierda en un slide). Estático. Sin grano |
| **Bloques** | Rectángulos redondeados o discos de un color plano con contorno `--stroke` en `edge`, inclinados entre −9° y +6°, siempre saliéndose por un borde o detrás de una pieza opaca (los dos tras el QR). **Máximo tres por pantalla, nunca debajo de texto, nunca detrás de Geeky.** Viven en una capa `aria-hidden` con `overflow: clip` |
| **Confeti plano** | Cinco formas (punto, aro, triángulo, barra, cruz) de 10–26 px en colores de token. Estático en los márgenes de salas de espera; en movimiento solo con «Celebrar» (8.3). En el proyector, el de «Celebrar» se escala con `--confetti-scale: 2.6` en `.projector-root` (26–68 px; siguen siendo 48 piezas como mucho) para leerse desde el fondo de la sala |
| **Cinta** | Etiqueta de contexto (el `kicker`): tira `accent` con tinta, extremos de boleto (`clip-path`), giro de −1.5°, Bricolage 700. Es el único estilo de etiqueta; no hay rótulos en mayúsculas espaciadas. Variante `success` para «respuesta revelada» |
| **Pozos** | Todo lo que se llena (pista de barras, mecha, pasos de espera, campos en escenario) es un hueco en `well` |
| **Tarjetas y paneles** | `surface`, borde `--stroke-quiet` en `line`, `--radius-card`, **sin caída** (no se pulsan). Cabecera del teléfono y barra de unión: `surface` opaco con una línea `line` (se elimina el `backdrop-blur` actual) |

Qué pantallas llevan escenografía: sala de espera del teléfono (dos bloques y tres piezas de confeti), sala de espera del proyector (dos bloques tras el QR), pantalla final del proyector y del teléfono (dos bloques). Las pantallas de tarea (responder, resultados, slides de contenido) solo llevan el tablero.

Slides del proyector (`projector.css`, por `data-layout`; base 38 px; nada fuera de la caja del slide, para no tocar Reveal):

| Layout | Lenguaje |
|---|---|
| `title` | Título Bricolage 800 al 78 %, 2.6em; el `kicker` en cinta; cuerpo `muted` 1.05em |
| `section` | El `kicker` es la pieza grande: cinta `accent` a 2.6em de alto de línea, girada −1.5°; título 1.45em debajo. Se elimina la regla jade lateral |
| `statement` | Una frase a 2.4em en `fg` sobre el tablero, con un subrayado de bloque `accent` de 0.18em bajo la última línea. **No se invierte la pantalla** |
| `content` | Cinta + título 1.55em + cuerpo Atkinson; viñetas: cuadrados coral de 0.4em con contorno `edge`; enlaces en `accent-fg` subrayados |

### 7.6 Componentes

| Componente | Reposo | Otros estados |
|---|---|---|
| **Tecla** (`Button`) | `primary` con `on-primary`, Bricolage 800 22 px al 90 %, contorno `--stroke` en `edge`, `--radius-key`, `--shadow-key`; alto mínimo 60 px (`lg`) y 48 px (`md`; hoy 56 y 44). Variantes: `secondary` (relleno `secondary`, `on-secondary`); `ghost` → **quieta**: `surface-2`, texto `fg`, borde `--stroke-quiet` en `line-strong` | **Pulsada:** baja `--drop`, sombra 0. **Deshabilitada:** `surface-2`, texto `muted`, borde `line-strong`, hundida 4 px con caída de 2 px, sin recorrido (se elimina `opacity-50`). **Foco:** contorno de 7.8 |
| **Opción** (opción múltiple y quiz) | Ficha `surface`, borde 2 px `line-strong`, caída; tecla de la letra (42 px) en el color de la opción con letra en tinta; rótulo `fg` 17 px / 600; **aro vacío de 28 px** en `line-strong` a la derecha; alto mínimo 66 px; una por fila. Marcado: `<label>` con `<input type="radio">` o `checkbox` nativo oculto (`sr-only`) dentro de `<fieldset><legend>`, como hoy | **Elegida:** ficha entera en el color de la opción, texto tinta 700, contorno `edge`, hundida 4 px, tecla invertida (cuadro de tinta, letra de color), aro relleno de tinta con ✓. **Correcta:** `success` + ✓ + etiqueta «Correcta». **Incorrecta elegida:** `danger` + ✕. **Descartada tras revelar:** color del tablero, texto `muted` (peso 600), borde `line`, sin caída |
| **Ficha** (chip) | Pastilla `surface-2`, borde 2 px `line-strong`, sin caída, 15 px / 700 | Punto de estado `success` / `warning` / `danger` + texto |
| **Regla de marcado de la Opción** (la exigen pruebas que no cambian **[V]**) | **Dentro del `<label>` el único nodo de texto es el rótulo de la opción**, en su `<span>`. La letra, el aro y el ✓ **no son texto**: la letra se pinta con `<span aria-hidden="true" data-letter="A" class="…">` vacío y `content: attr(data-letter)` en su `::before`; el aro y el ✓ son CSS o SVG en línea `aria-hidden`. El color llega por `style={{ "--option-color": seriesColor(i) }}` en el `<label>` | Motivo: `Quiz.test.tsx:21-29` usa `getByLabelText("Antigua")` (compara el `textContent` entero del `<label>`), `themeTokens.test.tsx:54` usa `getByText("A")` con una opción cuyo rótulo es «A», `ScaleInput.test.tsx:24` exige que el `textContent` de cada `<label>` de la escala sea solo el valor, y los e2e usan `locator("label", { hasText: /^4$/ })`. Lo mismo vale para las teclas de la escala |
| **Etiqueta** | `success` con tinta («Correcta»), contorno `line-strong` («Tu respuesta», «Tu equipo»), `inverse` («Más votada») | Sin giro en el proyector |
| **Pegatina** | 7.3 | Entra con `stamp` |
| **Campo** | Escenario: pozo, texto `fg`, borde 2 px `line-strong`, alto mínimo 56 px. Herramienta: `surface`, mismo borde | **Foco:** contorno de 7.8. **Error:** borde `danger` + texto `danger-fg` debajo |
| **Cronómetro** | 8.4 | |
| **Confirmación / error** | Bloque `success` con tinta y ✓ en disco de tinta: «Respuesta recibida»; es el estado, no un aviso pasajero. `ErrorBanner`: bloque `danger` con `on-danger` y ✕ (deja de ser rojo claro fijo; lee los tokens del contexto) | |
| **Barras** | Pista = pozo con `0.12em` de relleno interior; barra del color de la serie o del equipo, extremos redondeados; tecla de letra, rótulo, «conteo · %» | Quiz: correcta en `success`, resto en `line-strong` |
| **Globo de Geeky** | `inverse` con `on-inverse`, radio 18 px, cola = cuadrado girado del mismo fondo hacia Geeky; sin contorno ni caída (no se pulsa) | 9.6 |

### 7.7 Iconografía y emoji

SVG en línea sobre rejilla de 24 px, trazo redondo de 2.4–3.6 px en `currentColor`; sin fuente de iconos. Los signos de estado (✓, ✕) van en un disco de tinta y toman el color del bloque. Las opciones son teclas con letra A–H, nunca formas sueltas. **Letras y números decorativos nunca son nodos de texto con nombre accesible:** en las entradas se generan por CSS (7.6); en resultados, tabla, pegatina y voto van en un elemento `aria-hidden="true"` (así `getByRole("button", { name: /^Equipo 3 · / })` y los `textContent` comprobados siguen valiendo). En `QuizResults` el «✓ » de la opción correcta **sigue siendo texto** dentro de su `<span aria-hidden="true">` (`Quiz.test.tsx` comprueba que el `textContent` de la fila contiene «✓» y «Correcta»). Se conservan los glifos de texto que las pruebas comprueban («✓» como primer hijo `aria-hidden` de la confirmación, «↗» en los enlaces, «⚠» puede sustituirse por el ✕ en disco).

Emoji: solo las cinco reacciones y el botón de aplauso, con `font-family: var(--font-emoji)` (fuerza una fuente de color antes que una de contorno) y nombre accesible en texto. La guía del facilitador pide comprobar antes del evento que la máquina del proyector los muestra en color (12.2).

### 7.8 Foco

Utilidad nueva `focus-ring`: `outline: 3px solid var(--color-focus); outline-offset: 3px;` (un contorno real: sigue visible en modo de colores forzados). Se usa como `focus-visible:focus-ring` y, en las fichas con `input` nativo, `has-[:focus-visible]:focus-ring`. Sustituye a `focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-secondary` en todo `src/`. `focus` es blanco en escenario (18.18 / 15.50 / 12.73:1 sobre `canvas` / `surface` / `surface-2`), distinto de cualquier relleno y del estado elegido, y `#5b21d6` en herramienta (7.11 / 7.97 / 6.39:1).

### 7.9 Logo

`src/assets/brand/guategeeks-logo.svg`, copia byte a byte de `~/projects/socrates.app/public/branding/guategeeks-logo.svg` (6 018 B, `viewBox="0 0 193.48 39.77"`), con `src/assets/brand/PROCEDENCIA.md`: origen, fecha de copia, «logotipo de GuateGeeks, copiado del producto Socrates de la misma organización; no modificar colores ni proporciones» (D9). Se importa como `?raw` y se inserta en línea con `role="img"` y `aria-label="GuateGeeks"` (nunca `<img>`, para no chocar con las pruebas que cuentan imágenes).

El archivo empieza con `<?xml version="1.0" encoding="UTF-8"?>`, su raíz es `<svg id="Layer_2" data-name="Layer 2" …>` sin `width` ni `height`, y trae un `<style>` con las clases `.cls-1` … `.cls-5` **[V]**. Por eso el archivo no se toca y la inserción pasa siempre por una función pura compartida por el plugin del splash y por React:

```ts
// src/components/brand/prepareLogoSvg.ts (sin DOM)
export function prepareLogoSvg(raw: string): string;
// src/components/brand/BrandLogo.tsx
export function BrandLogo(props: { className?: string }): JSX.Element;   // <span className dangerouslySetInnerHTML>, con useMemo
```

`prepareLogoSvg`, en orden: (1) lanza si no hay exactamente un `<svg`, o si hay `<script`, `<foreignObject`, `on…=` o `javascript:`; (2) quita la declaración `<?xml … ?>` y todo lo anterior a `<svg`; (3) en la etiqueta raíz quita `id` y `data-name` y añade `role="img" aria-label="GuateGeeks" width="100%" focusable="false"` conservando `viewBox` (sin `height`: la proporción la da el `viewBox`); (4) no cambia colores, formas ni el `<style>` (D9). Las clases `.cls-N` de ese `<style>` quedan globales al insertarlo: **ningún otro elemento de la app usa clases `cls-*`** (los SVG de Geeky no llevan ninguna **[V]**) y hay como mucho un logo por página. `src/assets/**` y estos dos archivos quedan fuera de la prueba que prohíbe hex (15.2).

| Dónde | Tamaño | Posición |
|---|---|---|
| Splash previo a JavaScript | 8.5rem de ancho | Centrado bajo Geeky (lo incrusta el mismo plugin del splash) |
| Sala de espera del proyector | `clamp(12rem, 17vw, 21rem)` de ancho (330 px a 1920) | Arriba a la izquierda, sobre el tablero, sin placa |
| Pantalla final del proyector («Gracias») | `clamp(10rem, 14vw, 18rem)` | Centrado bajo el título de la presentación |

Siempre sobre `canvas`, sin placa, sin giro, con un margen libre igual a la altura de la «G». En el proyector en vivo (los slides), en el teléfono en vivo y en las herramientas no hay logo.

### 7.10 Migración de clases

1. `bg-ink` como fondo de página (`Layout.tsx:11`) → `bg-canvas`. `bg-slate-50 text-ink` → `bg-canvas text-fg`.
2. `text-ink` sobre rellenos vivos se queda igual (la tinta ya no cambia).
3. `bg-ink text-fg` fuera de `.theme-dark` (`SlideNavigator.tsx:54`, el slide actual) → `bg-inverse text-on-inverse`. Dentro de `.theme-dark`, `bg-ink` → `bg-canvas` o `bg-well` según sea fondo o hueco.
4. Clases de la paleta de Tailwind en páginas claras → tokens: `bg-white` → `bg-surface`; `border-slate-300/400` → `border-line` (decorativo) o `border-line-strong` (control); `text-slate-600/700` → `text-muted` / `text-fg`; `bg-slate-100` → `bg-surface-2`; `red-*` → `danger` / `danger-fg`; `amber-*` → `warning` / `warning-fg` (tarjeta «Notas privadas»: `bg-surface-2` con borde `warning`); `emerald-*` → `success`; `violet-*` → `secondary`; `ring-white` → `focus-ring`.
5. `dark-ctx:` sigue existiendo. Un par `clase dark-ctx:otra` se reduce a una sola clase cuando las dos mapean al mismo token; los pares que las pruebas comprueban se dejan (15.1).
6. `index.html`: `theme-color` pasa a `#1f0d2e`.

## 8. Movimiento

### 8.1 Tokens

| Token | Valor | Nota |
|---|---|---|
| `--duration-instant` / `-fast` / `-base` / `-slow` / `-epic` | `100ms` / `150ms` / `240ms` / `420ms` / `900ms` | Las únicas duraciones (D2). En `:root` |
| `--ease-standard` / `-responsive` / `-enter` / `-exit` / `-spring` | `cubic-bezier(.4,0,.2,1)` / `(.2,0,0,1)` / `(0,0,0,1)` / `(.3,0,1,1)` / `(.34,1.56,.64,1)` | Curvas de GuateGeeks. En `@theme` (`ease-enter`, …) |
| `--stagger` | `100ms` por elemento, índice topado en 4 | Peor caso 400 + 240 ms |

Solo se animan `transform` / `translate` / `scale` / `opacity` (y `background-color` en un cambio de estado, `width` en las barras). **Ningún bucle infinito:** desaparecen los dos `animate-pulse` de hoy (`Countdown.tsx:31`, `ParticipantPage.tsx:86`). Toda clase de animación o transición va con el prefijo `motion-safe:`.

### 8.2 Transiciones con nombre

Keyframes y utilidades `--animate-*` en `theme.css`:

| Nombre | Dónde | Qué pasa | Duración · curva | Con movimiento reducido |
|---|---|---|---|---|
| `rise` | Título y entradilla al cambiar de ruta o de slide (teléfono: `SlideCard` con `key` = id del slide); panel de resultados; globo de Geeky | opacidad 0→1, `translate` 0 10px → 0 | `base` · `enter` | aparece de golpe |
| `drop-in` | Tarjetas, opciones, teclas del código, franja «Equipos formados», filas del podio: piezas que caen al tablero | opacidad 0→1, `translate` 0 −14px → 0, `scale` .96 → 1 con leve rebote | `base` · `spring` | de golpe |
| escalonado | Opciones, teclas del código, filas de tabla | `animation-delay: calc(min(var(--i), 4) * var(--stagger))` | — | sin retraso |
| `travel` | Toda tecla y opción | al pulsar: `translate` 0 → `--drop` y sombra → 0; al soltar vuelve | bajar `instant` · `responsive`; subir `fast` · `spring` | cambia sin transición |
| elegir | Opción | recorrido a 4 px, relleno → color de la opción, ✓ con `stamp` | `instant` + `fast` · `standard` + `slow` | estado final de golpe |
| `stamp` | Pegatina al asignarse el equipo, «+100», «Más votada», «Correcta», ✓ de la confirmación | opacidad 0→1, `scale` 2.1 → .94 → 1 | `slow` · `enter` | de golpe |
| crecer | Barras de resultados y de equipo | Clases exactas: `motion-safe:transition-[width] motion-safe:duration-(--duration-slow) motion-safe:ease-standard`. **Las tres con prefijo**: `Scoreboard.test.tsx:80-85` falla si `[data-bar]` lleva alguna clase que empiece por `transition` o `duration` sin `motion-safe:` **[V]**. En el primer pintado crecen desde 0 con `@starting-style { width: 0 !important }` (el ancho va en el atributo `style`, que gana a una regla normal) dentro de `@media (prefers-reduced-motion: no-preference)` (sin JS; donde no exista `@starting-style` aparecen ya a su ancho) | `slow` · `standard` | ancho final de golpe |
| `tick` | Solo los contadores «N conectados» y «N respuestas» | el elemento se remonta con `key` = valor y entra: opacidad .4→1, `translate` 0 .15em → 0. **Un solo nodo de texto, nunca el viejo y el nuevo a la vez**; sin conteo progresivo | `fast` · `enter` | el texto cambia |
| `pop` | Cifra del cronómetro en los últimos 10 s | `scale` 1 → 1.14 → 1, **10 iteraciones de 1 s** declaradas por la clase del estado (CSS puro, cuenta finita; `Countdown` se vuelve a dibujar 4 veces por segundo y no la reinicia porque la clase no cambia) | 1 s × 10 · `responsive` (el segundo es el periodo del reloj, no una duración de interfaz; vive en `--animate-pop`) | solo cambian color y texto |
| mecha | Barra de progreso del cronómetro | `scaleX` 1 → 0 lineal, `animation-duration` = total, `animation-delay` negativo = lo ya transcurrido; se fija una vez al montar | total del reloj · lineal | oculta (`motion-reduce:hidden`) |
| flotar | Reacción en el carril del proyector | disco con `stamp` corto, sube `clamp(6rem, 16vh, 12rem)` y se desvanece | subir `epic` · `enter`; desvanecer `slow` · `exit` | quieta 900 ms, luego se quita |
| confeti | «Celebrar» | 8.3 | `epic` + `slow` | piezas quietas 900 ms, luego se quitan |
| globo | Frase de Geeky | entra con `rise`; sale opacidad → 0 | entra `base` · `enter`; sale `fast` · `exit` | de golpe |
| splash | Pantalla previa a JavaScript | entrada única y seis respiraciones de 2.4 s (9.2); se desvanece al montar React | `epic`; salida `base` · `exit` | sin entrada, sin respiración, sin desvanecer |
| Reveal | Cambio de slide en el proyector | `fade` de Reveal, sin cambios (`none` con movimiento reducido, como hoy) | — | `none` |

### 8.3 Lo que se anima desde JavaScript

`src/lib/motion.ts` (nuevo): `prefersReducedMotion(): boolean` (`window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false`), `motionMs(token: "instant" | "fast" | "base" | "slow" | "epic"): number` (lee `--duration-*` de `document.documentElement` una vez; valores de respaldo 100/150/240/420/900) y `canAnimate(el): boolean` (`typeof el.animate === "function"`; jsdom no lo tiene). Todo lo de esta lista consulta `prefersReducedMotion()` por su cuenta, porque el interruptor global de CSS no lo alcanza:

| Pieza | Con movimiento | Con movimiento reducido |
|---|---|---|
| Geeky Live | 9.5 | Poses quietas; nunca hay bucle |
| Reacciones flotantes | Web Animations API sobre cada disco; un temporizador del componente lo quita a los `epic + slow + 100` ms (no depende de `animationend`) | Disco quieto 900 ms |
| Confeti de «Celebrar» | Capa `fixed inset-0`, `pointer-events: none`, `aria-hidden`, `data-effect="confetti"`. 24 piezas en el teléfono y 48 en el proyector (las cinco formas, colores `primary`, `accent`, `sky`, `success`, `pink`), que salen de las dos esquinas inferiores hacia arriba y al centro (posiciones de una lista fija sembrada por `effect.id`, no `Math.random` en el render), giran y se desvanecen. Un temporizador quita la capa a los `epic + slow + 100` ms | Las piezas aparecen ya en su posición final, quietas, 900 ms |
| Vibración | 10.8 | No vibra |
| `scrollIntoView` de la confirmación | `behavior: "smooth"` | `behavior: "auto"` |

El interruptor global de `theme.css` gana dos líneas: `animation-delay: 0s !important; transition-delay: 0s !important;` (los escalonados con `both` las necesitan).

### 8.4 Cronómetro

`Countdown` no gana propiedades (la prueba prohíbe `totalSec`). Su elemento `role="timer"` sigue conteniendo exactamente lo de hoy: la hora (o «¡Tiempo!») en un `<span>` y, solo si se pasa `label`, la etiqueta en un `<span>` anterior (las pruebas comprueban `textContent === "1:05"` sin etiqueta y que contiene «Empezamos en» con ella **[V]**); ningún nodo nuevo entra ahí. La etiqueta pasa de `text-slate-600 dark-ctx:text-muted` a `text-muted`. Pinta su propio estado:

| `data-state` | Aspecto | Clases comprobables |
|---|---|---|
| `ok` | cifra `fg` sobre la ficha | `text-ink dark-ctx:text-fg` (sin cambio) |
| `warn` (≤ 120 s) | pastilla `warning`, cifra `on-warning`, contorno `edge` | `bg-warning text-on-warning` |
| `danger` (≤ 10 s) | pastilla `danger` con `--pattern-stripes`, cifra `on-danger`, `pop` | `bg-danger text-on-danger` |
| `done` | pozo con borde `danger`, texto «¡Tiempo!» en `danger-fg`, hundida | `text-danger-fg` |

La ficha (`[data-clock-chip]` en el proyector, cabecera en el teléfono, tarjeta «Empezamos en» en las salas de espera) es `surface-2` con borde `line-strong`.

**Mecha** (`src/components/TimerFuse.tsx`, nuevo): elemento hermano `aria-hidden`, fuera de `role="timer"`, que recibe `{ endsAtMs, totalSec }`. Lo dibuja el anfitrión del reloj solo cuando hay total: `state.timer.totalSec` para el cronómetro del presentador o `activity.timeLimitSeconds` para el límite de una actividad (los dos ya están en el estado público **[V]**). En el teléfono es una barra de 8 px a todo el ancho bajo la cabecera (`sky` sobre pozo; `danger` en los últimos 10 s). En el proyector no se dibuja: la cifra de 84 px basta.

### 8.5 Coreografía por momento

| Momento | Secuencia |
|---|---|
| Entrar a la sala de espera (teléfono) | título `rise` → tarjeta de equipo `drop-in` → pegatina `stamp`; Geeky saluda (`waving`) y dice una frase `lobby` |
| Sala de espera del proyector | teclas del código `drop-in` escalonadas una vez; «N conectados» hace `tick` en cada cambio; Geeky saluda como mucho una vez cada 10 s |
| Se abre una actividad (teléfono) | pregunta `rise` → opciones `drop-in` escalonadas (máx. 400 ms). Geeky no está en pantalla |
| Elegir y enviar | `travel` + relleno; «Enviar» `travel`; vibración corta; confirmación `drop-in` con ✓ `stamp`; aparece la fila de estado con Geeky (`nod`) |
| Quiz revelado, acertó | cinta `rise` → Geeky `celebrate` + frase → «¡Correcto!» `rise` → «+100» `stamp` → barras crecen escalonadas |
| Quiz revelado, falló | Geeky `adjust` + frase → «La respuesta era …» `rise` → barras crecen. Sin sacudidas ni rojo en el veredicto |
| Resultados en el proyector | panel `rise`; barras crecen escalonadas; «Más votada» `stamp` al final |
| Últimos 10 s | la pastilla pasa a `danger` con franjas (`fast` · `standard`), `pop` por segundo; en cero pasa a «¡Tiempo!», una vibración, Geeky `surprised` |
| Tabla de puntos | panel `rise` → filas del podio `drop-in` de la 5.ª a la 1.ª → barras de equipo crecen; Geeky `celebrate` en la cabecera |
| Equipos formados | franja `drop-in` en el proyector (se desmonta sin animación a los 20 s, como exige su prueba); en el teléfono la pegatina hace `stamp` y Geeky saluda |
| Aplausómetro | 10.4 |
| «Celebrar» | confeti + Geeky `celebrate` en teléfono y proyector, una vez |
| Fin de la sesión | «Gracias» `rise`; Geeky `waving` y se queda con ánimo `love` |

### 8.6 Lo que nunca se anima

- El texto que la gente lee: nada de máquina de escribir, letras escalonadas ni contadores que giran. Los titulares que las pruebas buscan siguen enteros en un elemento.
- El layout: nada cambia de tamaño al aparecer Geeky, su globo, una etiqueta o la barra de reacciones (los huecos están reservados).
- El QR, el código de unión una vez puesto, la hora dentro de `role="timer"` (solo su escala en los últimos 10 s), los campos de texto, el plano de pines.
- Los botones que las pruebas pulsan nunca llevan una animación continua de `transform`.
- Las herramientas del presentador: solo `travel` en teclas y crecer en barras; nada más.
- Ningún envoltorio con `transform`, `filter`, `will-change` u `overflow: hidden` alrededor de `<Outlet />` (rompería el `fixed` del proyector y el `sticky` del teléfono): no hay transición de ruta a nivel de `Layout`.

## 9. Geeky

Geeky es un par de anteojos y nada más: la montura es el personaje. Reglas que valen en toda la app (D2):

1. **Uno por pantalla**, junto al texto que lleva el mensaje, nunca sobre un control, nunca dentro de un slide de Reveal.
2. **Decorativo** (`aria-hidden`) salvo el de la sala de espera del teléfono, que es un botón con nombre.
3. **Siempre termina en reposo**: pose canónica, actor en pausa, 0 `requestAnimationFrame` y 0 temporizadores dentro de la librería **[V]**. Nada de bucles sin fin.
4. **Desnudo sobre el fondo**: sin disco, tarjeta, tapete, giro ni opacidad detrás o encima; ningún selector padre le da estilo. La caja es cuadrada y de tamaño explícito.
5. **Una frase nunca dice algo que el texto de al lado no diga.** Voz: español de Guatemala neutro, «tú», primera persona, adulta, cálida, breve; como mucho una exclamación; sin emoji; sin elogios genéricos; nada sobre el contenido de la charla.
6. Solo hace lo que el kit real hace: acciones del catálogo y ánimos de `EXPRESSIONS`. No se inventan expresiones.

### 9.1 Dependencia y build

```jsonc
// package.json (raíz) → "dependencies"
"@guategeeks/geeky": "github:GuateGeeks/geeky-animation#v1.2.0"
```

- Etiqueta `v1.2.0` = commit `cb81b2dd0aac8f1eea5492fc51cb5127d1637e3b` **[V]**; el lockfile fija ese SHA. Paquete sin dependencias, sin scripts de instalación, `"type": "module"`, `"sideEffects": false`, Apache-2.0 **[V]**. Las dependencias git no llevan hash de integridad y `npm ci` necesita llegar a GitHub.
- Solo en el espacio de trabajo raíz. `functions/` y `shared/` nunca lo importan.
- TypeScript: **no se cambia nada**. `skipLibCheck: true` ya está; los tipos del paquete importan `three`, que no está instalado, y con `skipLibCheck` dan 0 errores **[V]**. No se añade `declare module "three"`: un import accidental de three debe fallar el typecheck.
- `vite.config.ts`: `plugins: [react(), tailwindcss(), geekySplash()]` y `optimizeDeps: { include: ["@guategeeks/geeky"] }` (evita que el servidor de desarrollo, que también usa Playwright, recargue la página al descubrir la dependencia tarde **[I]**).
- El paquete entero por `import("@guategeeks/geeky")` pesa 52.6 KB gzip porque arrastra el asistente. Se importa a través de un módulo de una línea, `src/components/geeky/geekyLive.ts` (`export { createGeekyLive } from "@guategeeks/geeky";`), que permite sacudir el árbol: **40.6 KB gzip**, sin asistente y sin three.js **[V, esbuild]**.

### 9.2 Splash previo a JavaScript

`src/components/geeky/prepareGeekySvg.ts` (función pura, sin DOM): `prepareGeekySvg(raw: string, options: { idPrefix: string; zoom?: number; tight?: boolean }): string`. Sobre `assets/static/Geeky.svg` del paquete (9 154 B) hace, en orden **[V]**: (1) lanza un error si no hay exactamente un `<svg>`, si hay `<script`, `<foreignObject`, `on…=` o `javascript:`, o si falta `#34314f`; (2) sustituye la etiqueta raíz por `<svg xmlns="http://www.w3.org/2000/svg" viewBox="…" width="100%" height="100%" aria-hidden="true" focusable="false" style="display:block;overflow:visible">`, con `viewBox` `-32 -32 64 64` a `zoom` 1 (`±32/zoom` en general, el escenario de 64 unidades de Geeky Live, para que el SVG estático y el cuerpo vivo coincidan al píxel) o `-23.5 -13.5 47 27` con `tight`; (3) cambia `#34314f` por `currentColor` (11 sitios); (4) prefija cada `id` y cada `url(#…)` con `idPrefix` **saneado a `[A-Za-z0-9_-]`** (los ids de `useId()` de React llevan `:` o `«»` según la versión, y no deben acabar dentro de un `url(#…)`).

`src/build/geekySplash.ts` (plugin de Vite; bajo `src` para que lo cubra el typecheck; el código de la app no lo importa):

- Gancho `transformIndexHtml` con `order: "pre"`; corre en `vite build` y en `vite dev`.
- Resuelve `@guategeeks/geeky/assets/static/Geeky.svg` con `createRequire(join(root, "package.json")).resolve(…)` **[V]** y lee `src/assets/brand/guategeeks-logo.svg`. **No se copia ningún archivo de Geeky al repo** (D1).
- Sustituye tres marcadores de `index.html` con **funciones** (`.replace(marca, () => texto)`, para que un `$` del SVG no se interprete): `<!--geeky:splash-->` (SVG preparado con `idPrefix: "gk-splash-"`), `<!--brand:logo-->` (logo con `role="img"` y `aria-label="GuateGeeks"`) y `/*geeky:tokens*/`.
- Lee de `src/styles/theme.css` los valores del **bloque `.theme-dark`** (el splash es oscuro en todas las rutas) y de `:root`: `--color-canvas` → `--splash-bg`, `--color-geeky` → `--splash-frame`, `--color-fg` → `--splash-fg`, `--geeky-lg` → `--splash-size`, `--duration-epic` → `--splash-in`, `--duration-base` → `--splash-out`. Lanza un error con el nombre del token si falta, si un color no cumple `/^#[0-9a-f]{6}$/i` o si una duración no cumple `/^\d+(\.\d+)?m?s$/`. Lanza un error si `index.html` perdió un marcador.

`index.html` (completo en lo que cambia):

```html
<meta name="theme-color" content="#1f0d2e" />
<title>Geek Slides</title>
<!-- Splash previo a JavaScript: src/build/geekySplash.ts rellena los tres marcadores al construir y en desarrollo. -->
<style>
  :root { /*geeky:tokens*/ }
  html, body { margin: 0; }
  /* El fondo del escenario solo mientras hay splash; después lo pone theme.css según la ruta. */
  html:has(#splash) { background: var(--splash-bg); }
  #splash { position: fixed; inset: 0; z-index: 2147483000; display: grid; justify-items: center; align-content: start; gap: 1.25rem;
    padding-top: 2rem; background: var(--splash-bg); color: var(--splash-frame); pointer-events: none; }
  #splash .splash-geeky { inline-size: var(--splash-size); block-size: var(--splash-size);
    animation: splash-in var(--splash-in) cubic-bezier(0, 0, 0, 1) both, splash-breathe 2.4s cubic-bezier(0.4, 0, 0.2, 1) var(--splash-in) 6; }
  #splash .splash-logo { inline-size: 8.5rem; }
  #splash .splash-logo svg { display: block; inline-size: 100%; block-size: auto; }
  #splash-help { margin: 0; padding: 0 1rem; text-align: center; font: 600 1rem/1.4 "Atkinson Hyperlegible Next Variable", ui-sans-serif, system-ui, sans-serif; color: var(--splash-fg);
    visibility: hidden; animation: splash-help 0s linear forwards; animation-delay: 12s !important; }
  /* Sin JavaScript: la hoja del build se enlaza en <head> y carga igual, así que Atkinson suele estar; si no, el respaldo. */
  #splash-nojs { position: relative; z-index: 2147483001; margin: 0; padding: 16rem 1rem 0; text-align: center;
    font: 600 1.125rem/1.4 "Atkinson Hyperlegible Next Variable", ui-sans-serif, system-ui, sans-serif; color: var(--splash-fg); }
  #splash[data-leaving] { opacity: 0; transition: opacity var(--splash-out) cubic-bezier(0.3, 0, 1, 1); }
  @keyframes splash-in { from { opacity: 0; transform: translateY(0.5rem) scale(0.94); } }
  @keyframes splash-breathe { 50% { transform: scale(1.03); } }
  @keyframes splash-help { to { visibility: visible; } }
  @media (prefers-reduced-motion: reduce) { #splash .splash-geeky { animation: none; } #splash[data-leaving] { transition: none; } }
</style>
<!-- Con JavaScript bloqueado, recargar no ayuda: el aviso de los 12 s no sale y no se pisa con el de <noscript>. -->
<noscript><style>#splash-help { display: none; }</style></noscript>
…
<div id="splash">
  <div class="splash-geeky" aria-hidden="true"><!--geeky:splash--></div>
  <div class="splash-logo"><!--brand:logo--></div>
  <p id="splash-help">Esto está tardando. Revisa tu conexión y recarga la página.</p>
</div>
<noscript><p id="splash-nojs">Geek Slides necesita JavaScript para funcionar.</p></noscript>
<div id="root"></div>
```

- Acotado: una entrada de 900 ms, seis respiraciones de 2.4 s y quieto. `pointer-events: none`: nunca traga un toque ni retrasa un clic de Playwright.
- **Tres salidas**, para que nunca tape la app: (a) `Layout` llama a `dismissSplash()` en un efecto tras su primer pintado; (b) `installSplashGuards()` de `src/app/splash.ts` registra `window.addEventListener("error", …)` y `("unhandledrejection", …)` que lo llaman; se instala **al evaluarse `splash.ts`** (si hay `#splash`), que es el primer import de `src/main.tsx`, así que cubre también un módulo de la app que lance al cargar; `main.tsx` la vuelve a llamar (idempotente) antes de `createRoot`; (c) la ruta raíz gana `errorElement: <RootError />`, una página mínima que lo llama y muestra «Algo salió mal.» con un botón «Recargar». Si el paquete de JavaScript nunca llega, a los 12 s aparece el aviso de texto por CSS. **El retraso lleva `!important` en `#splash-help` a propósito:** la hoja de estilos del build se enlaza en el `<head>` y carga antes que el JavaScript **[V, `dist/index.html`]**, y su interruptor de movimiento reducido pone `animation-delay: 0s !important` en `*` (8.3); sin esa línea, con movimiento reducido (y en todos los e2e) el aviso «Esto está tardando…» saldría al instante en cada carga. Las dos reglas son `!important` y sin capa, así que gana la de mayor especificidad (`#splash-help`).
- `src/app/splash.ts`: `dismissSplash(options?: { instant?: boolean }): void`. Idempotente y **sin efecto si `#splash` no existe** (jsdom, segunda llamada). Con `instant` o con `prefersReducedMotion()` quita el nodo en la misma tarea; si no, pone `data-leaving` y lo quita en `transitionend` o a los `motionMs("base") + 160` ms. `Layout` pasa `instant: !pathname.startsWith("/join") || (window.matchMedia?.("(max-height: 700px)").matches ?? false)` (con poca altura el Geeky de `/join` es `md` y va a un lado, 9.10: ya no coincide con el del splash): solo en `/join` el Geeky de la página está en el mismo sitio y tamaño que el del splash (arriba a 2rem, centrado, `--geeky-lg`), así que solo ahí el fundido muestra un Geeky que no se mueve; en las demás rutas se quita de golpe para no ver dos.
- No hay destello: mientras existe `#splash`, `html:has(#splash)` lleva el fondo del splash; después lo pone `theme.css` según la ruta (claro en las herramientas, `ink` = lienzo del escenario en `/join`, `/s/*` y el proyector). El efecto corre con la primera ruta ya pintada debajo.
- Sin JavaScript: el `<p id="splash-nojs">` usa la letra de la marca (Atkinson, con respaldo de sistema) y `var(--splash-fg)`; un `<noscript><style>` en `<head>` oculta `#splash-help` (recargar no ayuda y los dos avisos se pisarían). `#splash-help` también usa Atkinson.

### 9.3 Archivos

| Archivo | Papel |
|---|---|
| `src/components/geeky/Geeky.tsx` | El único componente con Geeky animado. Nada más en la app importa `@guategeeks/geeky` |
| `src/components/geeky/GeekyStill.tsx` | SVG estático en línea: marcador dentro de `<Geeky>` y marca del presentador |
| `src/components/geeky/GeekyBalloon.tsx` | Globo |
| `src/components/geeky/controller.ts` | `GeekyController`: tiempos y ciclo de vida sobre un actor. Sin React ni DOM |
| `src/components/geeky/catalog.ts` | `GEEKY_ACTIONS` (41 ids con `{ ms, loop, min, reducedStill? }`), `GeekyMood`, `GEEKY_SIZES`, `fitAction()`, `toGeekyAction()` (firmas en 9.4) |
| `src/components/brand/prepareLogoSvg.ts`, `BrandLogo.tsx` | Logo en línea (7.9) |
| `src/components/geeky/timing.ts` | Tiempos de comportamiento (única fuente: `loopBudgetMs`, `loopCycles`, `settleMs`…) y `balloonMs()` |
| `src/components/geeky/prepareGeekySvg.ts`, `geekyLive.ts` (frontera del chunk diferido), `loadGeekyLive.ts` (`loadGeekyLive()` memorizado + `isGeekyLiveLoaded()`) | |
| `src/lib/geeky/director.ts`, `cueQueue.ts`, `roomEvents.ts`, `lines.ts`, `useGeekyDirector.ts` | Director (9.8) |
| `src/lib/useClockMoments.ts` | «Últimos 10 s» y «se acabó» a partir de una hora límite: `useClockMoments(endsAtMs: number \| null, on: { last10(): void; timeUp(): void }): void` (los dos callbacks se leen por `ref`; el efecto depende solo de `endsAtMs`) |
| `src/features/participant/usePhoneGeeky.ts`, `src/features/projector/useProjectorGeeky.ts`, `geekySlot.ts`, `useDeckGutter.ts` | Cableado por superficie |
| `src/build/geekySplash.ts`, `src/app/splash.ts`, `src/app/RootError.tsx` | 9.2 |

### 9.4 Envoltorio `<Geeky>`

```ts
// catalog.ts
export type GeekyActionId = keyof typeof GEEKY_ACTIONS;   // 41 ids
export type GeekyMood = "neutral" | "happy" | "joy" | "curious" | "focused" | "worried" | "surprised" | "love";
export type GeekySize = "sm" | "md" | "lg" | "xl" | "stage";

// Geeky.tsx
export type GeekyProps = {
  size?: GeekySize;                                   // "md"
  action?: GeekyActionId;                             // "idle" = reposo
  then?: GeekyActionId;                               // segunda acción encadenada (hoy no la usa ninguna fila)
  params?: { angle?: number; dir?: 1 | -1 };          // `angle` para "point" (0 derecha, 90 arriba)
  playKey?: string | number;                          // cambia para repetir la misma acción
  cueAt?: number; ttlMs?: number;                     // Date.now() del evento y cuánto sigue valiendo (4000 ms)
  mood?: GeekyMood;                                   // "neutral"
  say?: string | null;                                // texto del globo, máx. 90 caracteres
  balloon?: "end" | "below" | "above" | "none";       // "end"
  announce?: boolean;                                 // que el lector de pantalla oiga el globo (solo la respuesta a un toque)
  label?: string;                                     // sin él, Geeky es decorativo
  interactive?: boolean;                              // se puede tocar
  onPoke?: (count: number, total: number) => void;    // toques en los últimos 2.2 s, y total desde el montaje
  ambient?: "none" | "calm";                          // "none"
  className?: string;
};
export function Geeky(props: GeekyProps): JSX.Element;
export function GeekyStill(props: { zoom?: number; tight?: boolean; className?: string }): JSX.Element;

// catalog.ts (resto de firmas)
export type GeekyActionMeta = { ms: number; loop: boolean; min: "sm" | "lg"; reducedStill?: false };
export const GEEKY_ACTIONS: Record<string, GeekyActionMeta>;   // `as const satisfies`, 41 llaves (tabla de 9.9); `ms` = un ciclo si es bucle; `idle` = { ms: 6000, loop: true, min: "sm" }
export const GEEKY_MOODS: readonly GeekyMood[];
export const GEEKY_SIZES: Record<GeekySize, { zoom: number; rank: 0 | 1 | 2 }>;
//   sm { 1.3, 0 } · md { 1, 1 } · lg { 1, 2 } · xl { 1, 2 } · stage { 1, 2 }
/** Acción que de verdad se reproduce: una con `min: "lg"` cae a `fallback` si `rank < 2`. La aplica `<Geeky>`; `data-action` muestra la ya ajustada. */
export function fitAction(action: GeekyActionId, size: GeekySize, fallback?: GeekyActionId /* "nod" */): GeekyActionId;
/** Un id que llega de datos solo se usa si este bundle lo conoce (`Object.hasOwn`). */
export function toGeekyAction(id: string): GeekyActionId | null;
```

| `size` | Token | Valor | `zoom` | Lentes en pantalla | Uso |
|---|---|---|---|---|---|
| `sm` | `--geeky-sm` | 4.5rem | 1.3 | ≈ 65 px | Fila de estado de la actividad (teléfono) |
| `md` | `--geeky-md` | 6rem | 1 | ≈ 66 px | Fila de slide del teléfono; barra y panel del proyector |
| `lg` | `--geeky-lg` | 9rem | 1 | ≈ 100 px | Splash, `/join`, conectando, fin, errores |
| `xl` | `--geeky-xl` | 11rem | 1 | ≈ 122 px | Sala de espera del teléfono |
| `stage` | `--geeky-stage` | 16rem por defecto; cada hueco del proyector la redefine | 1 | 69 % de la caja | Proyector |
| (marca) | `--geeky-mark` | 1.5rem de alto, 47:27 | recorte `tight` | 42 px de ancho | Barra superior de las herramientas |

Color: la raíz lleva `text-geeky` (lila `#b79cff` en escenario, 7.97 / 6.80 / 5.58:1; la montura original `#34314f` en herramienta, 11.03 / 12.37 / 9.92:1) y el actor recibe `frameColor: "currentColor"`. El renderizador SVG escribe ese valor tal cual en `fill` y `stroke` **[V]**; es comportamiento no documentado (el tipo dice «hex»), así que una prueba de contrato lo fija (15.2). Blancos de los ojos, pupilas, corazones, rubor y confeti propios de Geeky son fijos del paquete; por eso Geeky va siempre sobre `canvas`, `surface` o `surface-2`, donde sus partículas pastel tienen entre 8 y 12:1.

Marcado y accesibilidad:

```html
<span class="geeky text-geeky pointer-events-none" data-geeky data-size="lg" data-action="nod" data-mood="happy">
  <span class="geeky-stage size-(--geeky-lg)" aria-hidden="true">      <!-- o role="button" si interactive -->
    <span class="geeky-still" aria-hidden="true" data-geeky-still><svg …/></span>
    <span class="geeky-live"></span>                                   <!-- el actor añade aquí su <svg>; React no pinta hijos -->
  </span>
  <span class="geeky-balloon-slot"><span class="geeky-balloon geeky-balloon--end" data-geeky-balloon data-visible="true" aria-hidden="true">Ya la tengo.</span></span>
</span>
```

- `data-action` y `data-mood` los pinta React: pruebas y e2e leen la intención sin ejecutar animación. `data-live` (cuerpo vivo montado) y `data-awake` (bucle corriendo) se ponen de forma imperativa.
- Decorativo → `aria-hidden="true"`. Con `label` → `role="img" aria-label`. Con `interactive` → `role="button" tabIndex={0} aria-label={label ?? "Saludar a Geeky"}`, `cursor: pointer`, `-webkit-tap-highlight-color: transparent`, `user-select: none`, `focus-visible:focus-ring`; Enter y Espacio lo tocan (se ignora `e.repeat`). El actor se crea siempre con `label: null`: hay un solo nombre accesible.
- **El envoltorio es dueño de todos los toques**: el actor se crea con `interactive: false` y `onClick` llama a `controller.poke(lado)` con `lado = e.detail === 0 ? 0 : Math.sign(e.clientX − centro)` (que hace `actor.poke(lado * 12.5, 0)`). Toda la caja responde antes y después de que llegue el chunk, y no se llama a `getScreenCTM()`.
- No interactivo → `pointer-events: none` en la raíz: lo que Geeky dibuja fuera de su caja nunca intercepta un toque vecino.
- Nunca `<img>`, nunca `role="img"` en el proyector, nunca `role="status"` propio salvo el caso de `announce` (9.6).

CSS global, una vez, en `theme.css` (`@layer components`): `.geeky { display: inline-flex; align-items: center; gap: 0.75rem; vertical-align: middle; }`, `.geeky-stage { position: relative; display: block; flex: none; }`, `.geeky-still, .geeky-live { position: absolute; inset: 0; display: block; }`, `.geeky[data-live] .geeky-still { visibility: hidden; }`, `.geeky:has(.geeky-balloon--below) { flex-direction: column; }`, `.geeky:has(.geeky-balloon--above) { flex-direction: column-reverse; }`.

Carga diferida sin salto de layout:

1. Primer render: caja cuadrada de tamaño fijo con `GeekyStill` (el SVG llega con `import raw from "@guategeeks/geeky/assets/static/Geeky.svg?raw"`, preparado una vez por instancia con `useMemo` e ids de `useId()`).
2. Un `IntersectionObserver` vigila la raíz. La primera vez que Geeky se ve, espera tiempo libre (`requestIdleCallback` con 1 500 ms de tope, o `setTimeout(200)`) **solo si el chunk aún no está cargado** (`isGeekyLiveLoaded()`), y llama a `loadGeekyLive()`.
3. Al resolverse, en la misma tarea: `createGeekyLive(host, opciones)` (pinta la primera pose de forma síncrona **[V]**), `new GeekyController(actor)` y `data-live`. No hay fotograma con dos Geekys ni con ninguno. Todo lo posterior a `createGeekyLive` va en un `try`; si algo lanza, se destruye el actor, se quita `data-live` y queda el estático.
4. Si el import falla, queda el estático y se reintenta en el siguiente cambio de visibilidad (que el navegador vuelva a pedir un módulo fallido depende del motor **[I]**; no se prueba). Geeky nunca lanza hacia la pantalla.
5. **Sin `IntersectionObserver` no hay Live** (jsdom): todas las pruebas de pantalla existentes ven el Geeky estático y no tocan la librería.

Opciones del actor (comprobadas contra los valores por defecto de `actor.mjs` **[V]**): `{ renderer: "svg", label: null, actionLabels: false, frameColor: "currentColor", shadow: false, zoom, reducedMotion: true, autonomous: false, followPointer: false, reactions: false, dragMode: "none", interactive: false }`. `shadow: false` porque la sombra es la montura al 12 % y sobre oscuro es una mancha; `reducedMotion: true` porque nace en reposo y el controlador decide cuándo se mueve.

El efecto de montaje depende de `[size]`; guarda `cancelled` para StrictMode (un solo actor tras efecto-limpieza-efecto **[V]**), y en la limpieza desconecta observadores, quita oyentes y llama a `controller.dispose()` (que destruye el actor: anfitrión vacío, 0 oyentes en `window`, `document` y la media query **[V]**). Un aviso `console.warn` solo de desarrollo, contado en un efecto con limpieza, salta si hay dos `<Geeky>` montados.

### 9.5 Controlador: despertar, actuar, reposar

```ts
/** Lo único que el controlador usa del actor real (subconjunto de `GeekyActor` 1.2.0, comprobado contra `src/live/actor.mjs` y `types/index.d.mts` [V]). */
export interface GeekyActorLike {
  play(action: string, options?: { loop?: boolean; blend?: number; restart?: boolean; params?: object; then?: string }): Promise<unknown>;
  stop(): Promise<unknown>;
  setMood(mood: string): unknown;
  setSpeed(rate: number): unknown;
  pause(): unknown;
  resume(): unknown;
  setReducedMotion(value: boolean | "system"): unknown;
  poke(x?: number, y?: number): unknown;
  on(type: string, listener: (data: any) => void): () => unknown;        // se usa "end": { id }
  getState(): { action: string; [key: string]: unknown };                 // `particles` (número) viene en el resto
  brain: { blinkState: { t: number }; blinkNow(): unknown };              // parpadeo en curso ⇔ blinkState.t >= 0
  destroy(): void;
}
export type ControllerEnv = { now(): number; setTimeout(fn: () => void, ms: number): unknown; clearTimeout(handle: unknown): void; random(): number };   // por defecto Date.now, setTimeout, clearTimeout, Math.random
export type PlayCue = { action: GeekyActionId; then?: GeekyActionId; params?: { angle?: number; dir?: 1 | -1 }; at: number; ttlMs: number };
export class GeekyController {
  constructor(actor: GeekyActorLike, env?: ControllerEnv, onState?: (awake: boolean) => void);
  setGates(next: { visible: boolean; reduced: boolean }): void;
  perform(cue: PlayCue): void;
  setMood(mood: GeekyMood): void;
  setAmbient(mode: "none" | "calm"): void;
  poke(side?: -1 | 0 | 1): void;
  dispose(): void;
}
```

| Estado | Llamadas, en este orden | Resultado |
|---|---|---|
| **Reposo** | `actor.pause()`, `actor.setReducedMotion(true)`, y `actor.play("idle", { blend: 0 })` si la acción actual no es `idle` | Pose canónica pintada una vez, sin partículas, 0 rAF, 0 temporizadores |
| **Despierto** | `actor.setReducedMotion(false)`, `actor.resume()`, `actor.play(id, { restart: true, params, then })` | El bucle corre; la acción entra mezclándose desde el reposo en 0.24 s |

Reglas:

1. `play()` **nunca se espera** (su promesa queda pendiente para siempre tras `destroy()` y en un bucle **[V]**); un `throw` síncrono (id desconocido, actor destruido) o un rechazo se tragan.
2. **Acción única:** tras el evento `end` de la última acción de la cadena espera 600 ms y asienta; un temporizador de seguridad de `duración + 1 500 ms` asienta de todos modos.
3. **Asentar:** si la acción no es `idle` (`actor.getState().action !== "idle"`), quedan partículas (`Number(actor.getState().particles) > 0`) o hay un parpadeo en curso (`actor.brain.blinkState.t >= 0`), reintenta cada 120 ms hasta 8 veces. Luego **reposa dentro de un parpadeo** (`actor.brain.blinkNow()`, 70 ms, reposo), para que las pupilas no salten al pasar a la pose quieta (a confirmar en un navegador **[I]**).
4. **Bucle** (`thinking`, `searching`, `review`, `running`, `listen`, `writing`, `tech-network`, `tech-focus`): tope `min(2 × ciclo, 5 000 ms)`, luego `actor.stop()`, 600 ms y asentar. `loopBudgetMs = 5000` y `loopCycles = 2` se definen una vez en `timing.ts` y los importa `cueQueue.ts`. Contenido completo de `timing.ts` (tiempos de comportamiento, no tokens de interfaz): `GEEKY_TIMING = { settleMs: 600, settleRetryMs: 120, settleMaxRetries: 8, settleBlinkMs: 70, loopCycles: 2, loopBudgetMs: 5000, maxActionMs: 5000, reducedHoldMs: 2400, failSafeMs: 1500, pokeAwakeMs: 700, cueTtlMs: 4000, enterTtlMs: 15000, ambientWindowMs: 60000, ambientBlinkMinMs: 4000, ambientBlinkMaxMs: 7000, blinkAwakeMs: 320, ambientFidgetMinMs: 12000, ambientFidgetMaxMs: 20000 } as const` y `balloonMs(text)` (9.6). `blinkAwakeMs` es lo que el actor queda despierto para un parpadeo de ambiente.
5. **Acciones únicas de más de 5 s** (`tech-peek` 5.2, `tech-blueprint` 5.4, `tech-debug` 5.6, `tech-compile` 5.8, `gg-mentor` 6.0 s): se reproducen con `actor.setSpeed(ms / 5000)` (como mucho 1.2×) y el reposo devuelve la velocidad a 1. Así **ningún movimiento automático pasa de 5 segundos** (WCAG 2.2.2).
6. **Señal vieja:** `now − cue.at > cue.ttlMs` → no se reproduce (Live que llega tarde: una celebración 6 s después es peor que ninguna).
7. **No visible:** las acciones únicas se descartan. Un bucle se recuerda con `loopStartedAt`; al volver a verse solo se retoma si le queda al menos 1 s de su tope y la señal sigue dentro de `ttlMs + tope`; se reproduce con el tope restante.
8. `action: "idle"` → si está despierto, mezcla de vuelta y asienta. `setMood()` repinta incluso en reposo **[V]**: la pose quieta lleva el ánimo (por ejemplo `worried` sin conexión).
9. **Toque:** `poke()` despierta al actor 700 ms y asienta (si está en reposo, visible y sin movimiento reducido), para que el aplastamiento se vea bajo el dedo aunque el director descarte la señal y no quede un impulso guardado.

Puertas (todas deben cumplirse; si no, reposo inmediato): en el viewport (`IntersectionObserver`); documento visible (`visibilitychange`); si la raíz está dentro de `.reveal .slides section[data-slide-id]`, que esa sección tenga la clase `present` (`MutationObserver` sobre su `class`; no se pide ningún evento a Reveal); movimiento permitido (`matchMedia`, con `?.`).

**Ambiente acotado** (`ambient="calm"`, solo las dos salas de espera): en reposo y con las puertas abiertas, cada 4–7 s un parpadeo (despierta, `blinkNow()`, asienta) y cada 12–20 s un gesto de `look-around` (3.6 s), `adjust` (1.8 s) o `polish` (3.4 s); la ventana dura **60 s** desde la última señal, toque o vuelta a la vista, y después Geeky queda quieto hasta que pase algo. Cada movimiento es de menos de 5 s y termina solo; se acepta sin botón de pausa, con `prefers-reduced-motion` como interruptor.

**Movimiento reducido:** el actor nace con `reducedMotion: true`, en pausa, y nunca se reanuda (0 rAF, 0 temporizadores **[V]**). Una señal de acción única pinta la pose quieta de esa acción (`actor.play(id)` la repinta sin bucle **[V]**) y a los `min(duración, 2 400 ms)` el controlador pinta el reposo; `then` se ignora. Las acciones con `reducedStill: false` en el catálogo (**`jumping`**, cuya pose quieta es Geeky girado −130° en el aire **[V]**) saltan directo al reposo con su ánimo. Un bucle mantiene su pose quieta hasta la siguiente señal. Sin partículas, sin ambiente. El globo aparece y desaparece sin transición. El toque sigue funcionando (pose quieta y frase).

### 9.6 Globo

`GeekyBalloon(props: { text: string | null; turn?: string | number; side?: "end" | "below" | "above"; announce?: boolean })`.

| Propiedad | Regla |
|---|---|
| Posición | En flujo normal, hermano flex de la caja: `end` al lado (filas del teléfono, sala de espera del proyector), `below` bajo un Geeky centrado, `above` en el margen del proyector. Nunca `absolute`, `fixed`, portal ni `actor.anchor()`: no puede tapar un control |
| Sin salto | `.geeky-balloon-slot` ocupa siempre su sitio (`flex: 1; min-inline-size: 0`). Reserva: con `below` / `above`, `min-block-size: calc(3 * 1.3em + 1.25rem)`; en las filas `sm` y `md`, `calc(4 * 1.3em + 1.25rem)` (una frase de 52 caracteres ocupa cuatro líneas en un teléfono de 320 px). Solo cambian opacidad y 4 px de `translate` |
| Largo | `clipLine(text, 90)`: corta en el último espacio y añade «…». La frase más larga del banco tiene 53 caracteres |
| Ancho y tipo | 7.2 |
| Tiempo en pantalla | `balloonMs(text) = min(9000, 2600 + 55 × caracteres)` ms. **La frase tiene vida propia**: no desaparece cuando termina la acción (9.8, cola). Una señal nueva la sustituye al instante |
| Tras desvanecerse | El nodo de texto se quita `motionMs("base")` ms después: un globo invisible no debe casar con localizadores ni lectores |
| Lectores de pantalla | `aria-hidden="true"` por defecto: toda frase automática está junto a un texto de estado que ya dice el hecho. Con `announce` (solo la respuesta a un toque): no se oculta; si hay un ancestro `aria-live` distinto de `off` lo anuncia esa región y el globo no lleva rol; si no, lleva `role="status"` |

### 9.7 Banco de frases

`src/lib/geeky/lines.ts`: `GEEKY_LINES` (30 momentos, 122 frases; texto completo en el **Anexo B**), `GeekyLineKey`, `clipLine(text, max = 90)`. La elección de variante es **pura**: `GEEKY_LINES[key][(index + lineOffset) % n]`, donde `index` es el turno de ese momento guardado en el estado de la cola y `lineOffset` un número al azar por dispositivo fijado una vez al montar el director (40 teléfonos no muestran la misma variante y nadie ve la misma dos veces seguidas). No hay contador mutable ni `resetLineTurns()`.

Reglas del banco, que una prueba hace cumplir (15.2): al menos 4 variantes por momento; máximo 90 caracteres; como mucho un `!`; sin emoji ni `<`, `>`, `&`; puntuación final; sin duplicados en una superficie; y **ninguna frase contiene un texto que las pruebas usan como localizador** (el guion extrae cada cadena y expresión regular de `getByText`, `findByText`, `toHaveText`, `toContainText`, `hasText:`… en `tests/e2e` y `tests/unit/web`: 190 cadenas y 44 expresiones, 0 choques hoy **[V]**). Subcadenas vetadas, entre otras: `gracias`, `entra en`, `respuesta recibida`, `ya respondiste`, `mira la pantalla principal`, `esperando a que empiece`, `la actividad se cerró`, `la sesión terminó`, `entraste como`, `correcto`, `correcta`, `respuestas`, `conectado`, `acertaron`, `resultados`, `tu misión`, `tu equipo`, `participante`, `pts`, `puesto`, `conectando`, `cargando`, `enviando`, `ya estás dentro`, `ana` (alias de un e2e: descarta «mañana», «ganas»), `ahora`. **Los textos nuevos de interfaz de la sección 11.6 pasan por el mismo guion.**

### 9.8 Director

Decide qué hace Geeky y cuándo. Tres piezas puras y un gancho.

```ts
// src/lib/geeky/director.ts
export type Surface = "phone" | "projector" | "presenter";
/** Lo que pasó en la sala o en este dispositivo. Nunca lleva alias, texto libre ni id de respuesta (D7). */
export type RoomEvent =
  | { type: "appEntered" } | { type: "joinPending" } | { type: "joinFailed" }
  | { type: "connecting" } | { type: "lobbyEntered" } | { type: "arrival" }
  | { type: "sessionStarted"; slideHasGeeky: boolean }
  | { type: "slideChanged"; slideId: string; hint: boolean; geeky: { action: GeekyActionId; say?: string } | null }
  | { type: "sendingSlow" } | { type: "responseAccepted"; editable: boolean } | { type: "responsesArriving" }
  | { type: "activityClosed" }
  | { type: "resultsPublished"; activityId: string; quizRatio: number | null }
  | { type: "quizVerdict"; correct: boolean }
  | { type: "timerLast10"; relevant: boolean } | { type: "timeUp" }
  | { type: "teamsFormed" } | { type: "ownTeamAssigned" }
  | { type: "scoreboardShown"; slideId: string; hasPoints: boolean }
  | { type: "celebrate" } | { type: "cheerStarted" } | { type: "cheerEnded" }
  | { type: "connectionLost" } | { type: "connectionRestored" } | { type: "error" }
  | { type: "sessionEnded" } | { type: "sessionGone" }
  | { type: "poked"; count: number; total: number };

export type GeekyCue = {
  key: string;                                       // identidad para enfriamiento y fusión; por defecto el tipo de evento
  action: GeekyActionId; then?: GeekyActionId; params?: { angle?: number; dir?: 1 | -1 };
  mood: GeekyMood;                                   // mientras dura la señal
  say?: { line: GeekyLineKey } | { text: string };   // momento del banco, o el texto literal de un slide
  announce?: true;                                   // solo las filas `poked`
  priority: 0 | 1 | 2 | 3 | 4 | 5;
  cooldownMs: number; ttlMs: number;
  scope?: string;                                    // la PANTALLA a la que pertenece la señal
  cancels?: readonly string[];                       // claves que esta señal retira al ofrecerse
};
export type DirectorContext = { screen: string; controlsNearby: boolean };
export function directGeeky(surface: Surface, event: RoomEvent, ctx: DirectorContext): GeekyCue | null;
export function baseMood(surface: Surface, s: { offline: boolean; lobby: boolean; ended: boolean; activityOpen: boolean; answered: boolean }): GeekyMood;

// src/lib/geeky/cueQueue.ts
export type QueueState = {
  current: { cue: GeekyCue; seq: number; startedAt: number; until: number; eventAt: number } | null;
  next: { cue: GeekyCue; eventAt: number } | null;                 // un solo puesto de espera
  lastAt: Readonly<Record<string, number>>;                        // último inicio por clave
  said: { line: GeekyCue["say"]; seq: number; index: number; at: number; scope?: string } | null;   // la frase vive aparte de la acción; `at` = inicio de su señal
  turns: Readonly<Record<string, number>>;                         // turno por momento del banco
  seq: number;
};
export type QueueAction = { type: "offer"; cue: GeekyCue; now: number } | { type: "tick"; now: number } | { type: "scope"; scope: string | null; now: number } | { type: "reset" };
export function busyMs(cue: GeekyCue): number;    // acción (bucles: min(2 ciclos, 5 s)) + encadenada + 400 ms
export function reduceCueQueue(state: QueueState, action: QueueAction): QueueState;

// src/lib/geeky/roomEvents.ts
export type RoomSnapshot = {
  state: PublicState | null;
  connection: "connecting" | "live" | "offline";
  ownOptionId: string | null;      // teléfono: opción propia en el quiz actual (la recién enviada aquí, o `useOwnResponse`)
  teamId: string | null;
  memberLoaded: boolean;           // `useOwnMember().loaded`: falso hasta su primera instantánea y tras un error
  cheerRound: number | null;       // `cheerRunning(state.cheer, serverNow()) ? state.cheer.id : null`
};
export function deriveRoomEvents(prev: RoomSnapshot | null, next: RoomSnapshot, surface: Surface): RoomEvent[];

// src/lib/geeky/useGeekyDirector.ts
export type GeekyDirection = { action: GeekyActionId; then?: GeekyActionId; params?: { angle?: number; dir?: 1 | -1 };
  playKey: number; cueAt?: number; ttlMs?: number; mood: GeekyMood; say: string | null; sayAt?: number; announce: boolean };
// `sayAt` = `said.at`: el globo cuenta la vida de la frase desde ahí (un montaje nuevo en otro hueco solo muestra lo que le queda)
export function useGeekyDirector(surface: Surface, mood: GeekyMood, scope: string | null, ctx: DirectorContext):
  { direction: GeekyDirection; emit: (...events: RoomEvent[]) => void };
```

**Cola.** Reglas de `offer`, en orden: (0) retirar `current` y `next` cuya clave esté en `cue.cancels` y subir `seq`; (1) si la actual terminó (`now >= until`), promover la que espera si sigue dentro de su `ttlMs`, o vaciar; (2) **enfriamiento:** si una señal con la misma clave empezó hace menos de `cooldownMs`, descartar; (3) nada en curso, o la oferta tiene **más prioridad**: empieza ya (interrumpe); (4) misma clave que la actual: descartar; (5) prioridad 0: descartar si hay algo sonando; (6) si no, toma el puesto de espera si está libre, si lo ocupa una señal que ya no sonaría (al terminar la actual, `max(now, until)`, habrá pasado su `ttlMs`: cuenta como libre) o si lo ocupa una prioridad igual o menor.

- **La frase no muere con la acción:** al empezar una señal, `said` toma su frase (o `null`), el turno y `at` (la hora de inicio de la señal); `tick` **no** borra `said`. El gancho devuelve, en reposo, `{ action: "idle", playKey: queue.seq, say: textoDe(queue.said), sayAt: queue.said.at }`: como `playKey` no cambia, el efecto `[text, turn, at]` del globo no se reinicia. La vida de la frase es `balloonMs`, **contada desde `sayAt`**: es lo único que la oculta, y un globo que se monta después (Geeky cambió de hueco) solo muestra lo que le queda, o nada si ya se cumplió.
- **`scope` es la pantalla:** `scope = screen === "live" ? "slide:" + currentSlideId : screen`, con `screen` en `"join" | "connecting" | "lobby" | "live" | "ended" | "gone" | "forbidden" | "error"`. Las señales de entrada y de espera llevan `scope: ctx.screen`; las de slide, `"slide:" + slideId`. Al cambiar el `scope`, se retiran las señales (actual o en espera) y la frase de otro ámbito, y se promueve la que espera. Así «Estoy buscando la sala.» no sigue sonando sobre «¡Ya estás dentro!». `screen` se calcula con las mismas condiciones, y en el mismo orden, que los retornos de cada página **[V, `ParticipantPage.tsx:34-69`, `ProjectorPage.tsx:60-105`]**:

  | Superficie | Condición (en orden) | `screen` | Hueco de Geeky |
  |---|---|---|---|
  | Teléfono | `error?.code === "FORBIDDEN"` | — (redirige a `/join`, como hoy) | ninguno |
  | | `error?.code === "SESSION_ENDED"` | `gone` | héroe |
  | | `!state && error` | `error` | héroe, sobre el aviso |
  | | `!state` | `connecting` | héroe (con `connection === "offline"` el texto es solo «Reconectando…» y el ánimo base es `worried`) |
  | | `state.status === "ended"` / `"lobby"` / `"live"` | `ended` / `lobby` / `live` | héroe / héroe de la sala / fila de slide, de estado o del aplauso |
  | Proyector | `error?.code === "SESSION_ENDED"` o sesión inexistente | `gone` | pantalla completa |
  | | algún fallo `FORBIDDEN` | `forbidden` | pantalla completa |
  | | cualquier otro fallo | `error` | pantalla completa, sobre el aviso |
  | | `!state`, o `status === "lobby"` sin `session` cargada | `connecting` | pantalla completa |
  | | `state.status === "ended"` / `"lobby"` (con `session`) / `"live"` | `ended` / `lobby` / `live` | pantalla completa / sala / `stage`, panel o barra |

  Un error del oyente con `state` ya leído no cambia de pantalla: se emite `error` y reacciona el Geeky del hueco actual. `/join` usa `screen = "join"` (su Geeky lo monta `JoinPage`).
- **`seq` sube cuando se cancela** una señal (cambio de ámbito o `cancels`), no cuando termina por `tick`. El envoltorio guarda la clave con la señal: sin controlador, un `idle` con el **mismo** `playKey` conserva la señal guardada (terminó su tiempo nominal; se reproducirá si Live llega dentro de su `ttlMs`) y un `idle` con `playKey` **distinto** la borra (fue cancelada).
- El temporizador del gancho despacha `{ type: "tick", now: Math.max(Date.now(), until) }` (un reloj que retrocede, o los temporizadores falsos de las pruebas, no dejan una señal eterna).

Prioridades: 5 fin de sesión; 4 lo que debe verse ya (veredicto, se acabó el tiempo, sin conexión, error, celebrar); 3 respuesta a la acción propia y noticias de equipo; 2 transiciones de la sala; 1 entradas, pistas y toques; 0 ambiente.

**De dónde sale cada evento.** Dos reglas para todo lo derivado de un `diff`: la primera instantánea no es un evento (`prev === null` o `prev.state === null` → nada: recargar a mitad de sesión no celebra ni anuncia nada), y un `diff` puede traer varios (la cola decide).

| Evento | Lo detecta | Regla |
|---|---|---|
| `appEntered` | Montaje de `JoinPage` | Señal de entrada |
| `joinPending` | `JoinPage`: 800 ms después de `pending` y sigue pendiente | |
| `joinFailed` | `catch` de `JoinPage` | El aviso lleva el motivo |
| `connecting` | Página montada con `state === null` y `connection === "connecting"` | Entrada |
| `lobbyEntered` | Primer render de la sala de espera | Entrada |
| `arrival` | Proyector, sala de espera: sube `usePresenceCount` | El primer valor es la línea base |
| `sessionStarted` | `diff`: `status` `lobby` → `live` | `slideHasGeeky` = el primer slide trae `geeky` |
| `slideChanged` | `diff`: cambia `currentSlideId` | `hint` = sin actividad, sin contenido `phone` útil y sin tabla de puntos (`isHintSlide` del teléfono). `geeky` solo en el proyector, de `state.slide?.geeky`; `null` en un slide de tabla y `null` si `toGeekyAction(action)` no conoce el id. **En el teléfono siempre `null`** |
| `sendingSlow` | `ActivityView`: 1 500 ms después de `pending` y sigue | |
| `responseAccepted` | `ActivityView`: se resolvió `submitResponse` | Nunca desde la instantánea de la respuesta propia. `editable` = `allowUpdate && activityPhase === "open"` |
| `responsesArriving` | Proyector: creció `records.length` tras `loaded`, base por actividad | Solo el conteo |
| `activityClosed` | `diff`: `open` → `closed`, misma actividad | |
| `resultsPublished` | `diff`: `resultsVisible` falso → verdadero con `results` | `quizRatio` = `correctCount / respondents` si `results.type === "quiz"` y `respondents > 0`; `null` en cualquier otro caso (otro tipo, o quiz sin respuestas: se trata como «no quiz») |
| `quizVerdict` | `diff`, teléfono: resultados de quiz visibles y `ownOptionId` conocido, en la instantánea en que se publican | Al recargar no hay veredicto |
| `timerLast10`, `timeUp` | `useClockMoments(endsAtMs, { last10, timeUp })` (firma en 9.3): dos `setTimeout`, a `endsAtMs − 10 000` y a `endsAtMs`, desde la hora que eligió `pickClock` (`null` sin reloj) | Solo si el cruce se observa: un cruce que ya pasó al programar no se programa; en cada callback, `if (document.hidden \|\| Math.abs(Date.now() - objetivo) > 1500) return;` (un temporizador vencido con el teléfono bloqueado no dispara al desbloquear). Solo en vivo: el cronómetro «Empezamos en» de la sala de espera no tiene momentos. `relevant` = slide sin actividad abierta, o actividad abierta ya respondida y editable |
| `teamsFormed` | `diff`: `teams` `null` → lista | |
| `ownTeamAssigned` | `diff`, teléfono: `conocido(s) = s.memberLoaded && s.state !== null`; se emite solo si `conocido(prev) && conocido(next)`, hay equipo y antes no lo había o cambió | No dispara al recargar ni tras un error del oyente |
| `scoreboardShown` | `diff`: `scoreboard` `null` → objeto | `hasPoints` = `individuals.length > 0` |
| `celebrate` | **El `onFire` de `useRoomEffect`** (10.5), no un `diff` | Confeti y Geeky comparten un solo predicado |
| `cheerStarted`, `cheerEnded` | `diff` de `cheerRound` (`cheerStarted` solo si la ronda no estaba ya en el estado anterior: recargar a mitad de ronda no la anuncia); el gancho lo reevalúa con un temporizador al `endsAtMs` (reloj de servidor, con la misma guarda de 1 500 ms) | `cheerEnded` solo si la ronda acabó por tiempo o `stopCheer` (`next.state.cheer !== null`) **y** `currentSlideId` no cambió en el mismo `diff` |
| `connectionLost` | `connection === "offline"` durante 1 500 ms seguidos | `"connecting"` no es «perdida» |
| `connectionRestored` | `offline` → `live` con un estado ya leído | Cancela `connectionLost` |
| `error` | `catch` de envío; `error` del oyente | |
| `sessionEnded` | `diff`: `status` → `ended`; también entrada de la pantalla final | Misma clave: suena una vez |
| `sessionGone` | Montaje de la pantalla «La sesión ya no existe» | |
| `poked` | `<Geeky onPoke>` | |

**Teléfono.** Enfriamiento 0 y `ttl` 4 s salvo que se diga. Con `controlsNearby` (hay una actividad abierta editable o un Aplausómetro en curso: a tamaño `sm` las partículas pueden salirse unos 12 px de la caja) se usan acciones contenidas.

| Momento | Evento | Acción (duración) | Ánimo | Frase | P | Enfriamiento, `ttl`, otros |
|---|---|---|---|---|---|---|
| `/join`, primera vista | `appEntered` | `greet` (2.4 s) | `happy` | `greet` | 1 | `ttl` 15 s; ámbito `join` |
| Unirse tarda | `joinPending` | `thinking` (bucle, tope 5 s) | `focused` | `joinPending` | 1 | ámbito `join` |
| Unirse falló | `joinFailed` | `shake` (1.2 s) | `worried` | `joinError` | 4 | ámbito `join` |
| Conectando | `connecting` | `running` (bucle, tope 5 s) | `curious` | `connecting` | 1 | `ttl` 15 s; ámbito `connecting` |
| Sala de espera | `lobbyEntered` | `waving` (3.2 s), luego ambiente | `happy` | `lobby` | 1 | `ttl` 15 s; ámbito `lobby` |
| Toque a Geeky | `poked` | `(["giggle", "nod", "surprised"])[total % 3]` | `happy` | `poke` (anunciada) | 1 | 700 ms |
| Cinco toques en 2.2 s | `poked` con `count >= 5` | `dizzy` (3.2 s) | `surprised` | `poke` (anunciada) | 2 | clave `poked:dizzy`, 3.2 s |
| Empieza la sesión | `sessionStarted` | `jumping` (2.6 s) | `joy` | `sessionStarted` | 2 | |
| Slide sin nada que hacer en el teléfono | `slideChanged` con `hint` | `point`, `angle: 90` (2.2 s) | `curious` | `slideHint` | 1 | 12 s; ámbito del slide |
| Slide con contenido para el teléfono | `slideChanged` sin `hint` | — | | | | |
| Se abre una actividad | (cambio de fase) | — (Geeky no está en pantalla mientras se responde) | | | | |
| Envío lento | `sendingSlow` | `thinking` (tope 5 s) | `focused` | `sendingSlow` | 1 | ámbito del slide |
| Respuesta aceptada | `responseAccepted` | `nod` (1.1 s) | `happy` | `responseAcceptedEditable` si `editable`, si no `responseAccepted` | 3 | |
| Actividad cerrada | `activityClosed` | `adjust` (1.8 s) | `curious` | `activityClosed` | 2 | |
| Resultados publicados | `resultsPublished` | `review` (bucle 4 s, tope 5 s) | `curious` | `resultsPublished` | 2 | 30 s por actividad (clave `results:<id>`) |
| Quiz: acertó | `quizVerdict` correcto | `celebrate` (2.6 s) | `joy` | `quizCorrect` | 4 | |
| Quiz: falló | `quizVerdict` incorrecto | `adjust` (1.8 s) | `neutral` | `quizWrong` | 4 | |
| Últimos 10 s | `timerLast10` con `relevant` | `get-attention` (2.6 s) | `focused` | `timerLast10` | 2 | |
| Se acabó el tiempo | `timeUp` | `surprised` (1.6 s) | `neutral` | `timeUp` | 4 | |
| Equipo propio asignado | `ownTeamAssigned` | `waving`; `nod` con `controlsNearby` | `happy` | `ownTeamAssigned` | 3 | |
| Tabla de puntos | `scoreboardShown` | `review` (tope 5 s) | `curious` | `scoreboardShown` | 2 | 60 s por slide |
| «Celebrar» | `celebrate` | `celebrate`; `giggle` (1.3 s) con `controlsNearby` | `joy` | `celebrate` | 4 | 3 s; `ttl` 5 s |
| Empieza el Aplausómetro | `cheerStarted` | `listen` (bucle 3 s, tope 5 s) | `happy` | `cheer` | 3 | |
| Termina el Aplausómetro | `cheerEnded` | `giggle` | `happy` | — | 2 | |
| Sin conexión (1.5 s) | `connectionLost` | `searching` (tope 5 s), luego reposo `worried` | `worried` | `connectionLost` | 4 | 10 s |
| Vuelve la conexión | `connectionRestored` | `nod` | `happy` | `connectionRestored` | 3 | 10 s; `cancels: ["connectionLost"]` |
| Error | `error` | `failed` (3.6 s) | `worried` | `error` | 4 | 5 s |
| Fin de la sesión | `sessionEnded` | `waving` (3.2 s); queda en reposo con ánimo `love` | `love` | `sessionEnded` | 5 | `ttl` 15 s |
| Sesión borrada | `sessionGone` | `shrug` (1.7 s) | `neutral` | `sessionGone` | 5 | `ttl` 15 s |
| Llegadas, respuestas ajenas, equipos (general) | `arrival`, `responsesArriving`, `teamsFormed` | — | | | | |

Decisiones que merecen una frase: fallar un quiz es `adjust` (subirse los anteojos: «déjame ver otra vez»), no `failed` (sobresalto con gota de sudor) ni `sad` (lágrima); `failed` queda para errores reales. Ninguna fila del teléfono usa acciones con utilería (`tech-*`, `gg-*`): son ilegibles por debajo de 144 px, `fitAction()` las cambia por `nod` bajo `lg` y una prueba lo comprueba.

**Proyector.** Ninguna fila usa `label`, `announce` ni un rol de estado. Como en el teléfono: enfriamiento 0, `ttl` 4 s y clave = tipo de evento salvo que la fila diga otra cosa; «30 s por actividad» es la clave `results:<activityId>` y «60 s por slide» la clave `scoreboard:<slideId>` (también en el teléfono). `controlsNearby` es siempre `false` en el proyector.

| Momento | Evento | Acción | Ánimo | Frase | P | Enfriamiento, `ttl`, otros |
|---|---|---|---|---|---|---|
| Conectando | `connecting` | `tech-network` (bucle, tope 5 s) | `curious` | — | 1 | `ttl` 15 s |
| Sala de espera | `lobbyEntered` | `greet`, luego ambiente | `happy` | `projectorLobby` | 1 | `ttl` 15 s |
| Alguien se conecta | `arrival` | `waving` | `happy` | `projectorArrival` | 0 | 10 s |
| Empieza la sesión | `sessionStarted` | `jumping`; **nada si `slideHasGeeky`** (manda la señal del slide) | `joy` | — | 2 | |
| Slide con `geeky` | `slideChanged` | la acción del slide (`point` recibe `angle: 160`) | `neutral` | el `say` del slide, tal cual | 2 | `ttl` 6 s; ámbito del slide |
| Slide sin `geeky` | `slideChanged` | — (reposo) | | | | |
| Llegan respuestas | `responsesArriving` | `nod` | `happy` | — | 0 | 8 s |
| Resultados publicados (no quiz) | `resultsPublished` | `review` (tope 5 s) | `curious` | — | 2 | 30 s por actividad |
| Quiz revelado | `resultsPublished` con `quizRatio` | `celebrate` si ≥ 60 % acertó; si no, `nod` | `joy` / `happy` | — | 3 | 30 s por actividad |
| Últimos 10 s | `timerLast10` | `get-attention` | `focused` | — | 2 | |
| Se acabó el tiempo | `timeUp` | `surprised` | `neutral` | `projectorTimeUp` | 4 | |
| Equipos formados | `teamsFormed` | `tech-connect` (4.8 s); en barra o panel (`size="md"`) `fitAction` la baja a `nod` (el director pide siempre `tech-connect`) | `joy` | — (la franja tiene el texto) | 3 | |
| Tabla de puntos | `scoreboardShown` | `celebrate` con puntos; `look-around` (3.6 s) vacía | `joy` / `curious` | — | 3 | 60 s por slide |
| «Celebrar» | `celebrate` | `celebrate` | `joy` | — | 4 | 3 s; `ttl` 5 s |
| Empieza el Aplausómetro | `cheerStarted` | `listen` (tope 5 s) | `happy` | `projectorCheer` (en la barra no hay globo: sin frase) | 3 | |
| Termina el Aplausómetro | `cheerEnded` | `celebrate` | `joy` | — | 3 | |
| Conexión perdida o recuperada | | — (el proyector no muestra texto de conexión y Geeky no puede ser el único portador) | | | | |
| Pantalla de error | `error` | `failed` | `worried` | — | 4 | 5 s |
| Fin de la sesión | `sessionEnded` | `waving`; reposo con `love` | `love` | — (el localizador «Gracias» es de subcadena y la palabra es el mensaje) | 5 | `ttl` 15 s |
| Sesión borrada | `sessionGone` | `shrug` | `neutral` | — | 5 | `ttl` 15 s |

El proyector calla en los cambios de slide corrientes: son 52 slides y el contenido es el espectáculo. Geeky se mueve cuando el autor del deck lo pidió o cuando la sala hizo algo.

**Presentador.** `directGeeky("presenter", …)` devuelve `null` para todo evento. Su único Geeky es `GeekyStill tight` en la barra superior (9.10).

**Cableado.**

```ts
// src/features/participant/usePhoneGeeky.ts — se llama una vez en `ParticipantPage`, antes de los retornos tempranos
export type PhoneGeekySlot = "hero" | "lobby" | "slide" | "status" | "cheer" | null;   // null solo con la redirección FORBIDDEN
export function usePhoneGeeky(input: {
  state: PublicState | null; connection: Connection; errorCode: ErrorCode | null;
  ownOptionId: string | null;      // quiz actual: `lastSent` de esta pestaña si es de esta actividad; si no, `own.optionIds[0]` de `useOwnResponse`
  answered: boolean;               // `own !== null` o `lastSent` de esta actividad
  teamId: string | null; memberLoaded: boolean;
}): { direction: GeekyDirection; emit: (...events: RoomEvent[]) => void; slot: PhoneGeekySlot };

// src/features/projector/useProjectorGeeky.ts — una vez en `ProjectorPage`, antes de los retornos tempranos
export function useProjectorGeeky(input: {
  state: PublicState | null;
  screen: "connecting" | "lobby" | "live" | "ended" | "gone" | "forbidden" | "error";
  connected: number;                                   // `usePresenceCount(sessionId)`; el primer valor es la línea base de `arrival`
  responses: { count: number; loaded: boolean };       // `records.length` y `loaded` de `useResponses`; base por `activityId`
}): { direction: GeekyDirection };
```

- `slot` del teléfono, por `screen`: `gone`, `error`, `connecting`, `ended` → `"hero"`; `lobby` → `"lobby"`; `live` → `"cheer"` si corre un Aplausómetro, si no `"status"` si el slide tiene actividad, si no `"slide"`. La página crea **un** elemento `<Geeky {...direction} />` (con el `size`, `balloon`, `interactive` y `ambient` del hueco, 9.10) y lo entrega al hueco: `SlideCard mascot`, `WaitingRoom`, la tarjeta del aplauso o `ActivityView mascot`. En `"status"`, `ActivityView` solo lo pinta si `pending || sent || answered || state.activityPhase !== "open"` (por eso no hay Geeky mientras se responde).
- `ParticipantPage` guarda `lastSent: { activityId: string; value: ResponseValue } | null` (estado nuevo); `ActivityView` gana `onSent(value)` y `emit`, y llama a `onSent` y a `emit({ type: "responseAccepted", editable })` al resolverse `submitResponse`. Así el veredicto del quiz no depende de cuándo llegue la instantánea de `useOwnResponse`.
- `JoinPage` no usa `usePhoneGeeky`: llama a `useGeekyDirector("phone", "neutral", "join", { screen: "join", controlsNearby: false })` y emite `appEntered` al montar, `joinPending` a los 800 ms de `pending` y `joinFailed` en el `catch`.

`baseMood` (ánimo del reposo, primera coincidencia): `presenter` → `neutral`; `ended` → `love`; teléfono y `offline` → `worried`; `lobby` → `curious` en el teléfono y `happy` en el proyector (que en su sala de espera, fuera de la función, reposa `neutral`: ver Anexo E); teléfono con actividad abierta sin responder → `curious`; resto → `neutral`. Única excepción, fuera de la función: en el proyector con `screen === "forbidden"` el ánimo base es `curious`.

`usePhoneGeeky` y `useProjectorGeeky` comparten el resto: cada uno guarda la `RoomSnapshot` anterior en un `ref`; en un efecto con las claves que importan (`state?.revision`, `connection`, `ownOptionId`, `teamId`, `memberLoaded`, `cheerRound`) emite `deriveRoomEvents(prev, next, surface)` y guarda `next` (la segunda pasada de StrictMode ve `prev === next` y no emite); emite la señal de entrada al cambiar de pantalla; llama a `useClockMoments`; y pasa `baseMood(…)`, el `scope` y el contexto a `useGeekyDirector`. `useOwnMember` gana `loaded: boolean`: `false` hasta su primera instantánea, tras un error del oyente, sin `uid` y al cambiar de `uid`; `true` tras cualquier instantánea correcta, exista o no el documento (15.1).

### 9.9 Campo `geeky` por slide (D6)

```ts
// shared/src/geeky.ts — única ubicación del catálogo; `shared` no importa el paquete de Geeky
export const GEEKY_SLIDE_ACTIONS = [
  "greet", "waving", "thinking", "idea", "searching", "review", "look-around", "writing", "listen",
  "point", "get-attention", "nod", "shake", "shrug", "confused", "surprised", "failed", "dizzy",
  "celebrate", "jumping", "love", "giggle", "yawn",
  "running", "tech-network", "tech-connect", "tech-portal", "tech-peek", "tech-blueprint", "tech-build",
  "tech-compile", "tech-debug", "tech-deploy", "tech-compress", "tech-reboot", "tech-focus",
  "gg-mentor", "gg-certificate",
] as const;                                                    // 38 ids, tal cual los de Geeky Live 1.2.0
export type GeekySlideAction = (typeof GEEKY_SLIDE_ACTIONS)[number];
export const GEEKY_SAY_MAX = 90;                               // unidades UTF-16
export type SlideGeeky = { action: GeekySlideAction; say?: string };
```

Esquema (`shared/src/schema/presentation.ts`, dentro de `slideSchema`): `geeky: z.strictObject({ action: z.enum(GEEKY_SLIDE_ACTIONS, { error: "acción de Geeky desconocida" }), say: geekySay.optional() }).optional()`, con

```ts
const geekySay = trimmedText(1, GEEKY_SAY_MAX)                      // mensajes de `trimmedText`: «debe tener al menos 1 carácter(es)», «no puede superar 90 caracteres»
  .refine((s) => s.trim() !== "", "no puede estar en blanco")
  .refine((s) => !/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/.test(s), "debe ser una sola línea, sin caracteres de control");
```

Vale en cualquier slide. `schemaVersion` sigue en 1. El tipo `Slide` (mismo archivo) gana `geeky?: SlideGeeky`. `shared/src/index.ts` exporta `GEEKY_SLIDE_ACTIONS`, `GEEKY_SAY_MAX`, `type GeekySlideAction`, `type SlideGeeky` y, de 10.1, `type CheerState`, `type EffectState` y todo `shared/src/live.ts`.

Transporte: `buildPublicState` copia `slide.geeky: current.geeky ? { action: current.geeky.action, say: current.geeky.say ?? null } : null` a `PublicState.slide`, cuyo tipo gana `geeky: { action: GeekySlideAction; say: string | null } | null` (nunca `undefined`: Firestore no lo guarda); el proyector lo lee como `state.slide?.geeky ?? null` y pasa `action` por `toGeekyAction` antes de usarla.

| Regla | Detalle |
|---|---|
| La lista solo crece | Las versiones son inmutables: quitar un id dejaría decks guardados sin validar |
| Ids desconocidos se ignoran | Un deck importado con un bundle más nuevo puede llegar a una pestaña vieja: `toGeekyAction(id)` devuelve `null` y no hay señal |
| `say` es un nodo de texto | Nunca Markdown ni `dangerouslySetInnerHTML`. Es texto del presentador: no se modera (D7). Recomendado ≤ 50 caracteres |
| Slides de tabla | El proyector ignora `geeky` ahí: manda la señal de la tabla |
| Slides con actividad | La señal suena al entrar, en el hueco `stage`; al abrirse un panel Geeky pasa a la barra y reacciona a la sala |
| El teléfono | No hace nada con `slide.geeky` (su Geeky ya tiene señal propia según lo que la persona puede hacer; la utilería es ilegible en pequeño; dos Geekys haciendo lo mismo partirían la atención). Una prueba lo comprueba |
| Guía para el deck | Más o menos uno de cada tres slides; nunca dos acciones de bucle seguidas |

Catálogo web (`GEEKY_ACTIONS` en `catalog.ts`): los 38 ids anteriores más `idle`, `adjust` y `polish` = 41, cada uno con `{ ms, loop, min, reducedStill? }` comprobado contra `ACTIONS` del motor **[V]**:

| Para decir… | Acciones (duración; ↻ = bucle, con su ciclo) |
|---|---|
| Saludar | `greet` 2.4 s · `waving` 3.2 s |
| Pensar | `thinking` ↻ 4 s · `idea` 2.4 s |
| Buscar, observar | `searching` ↻ 5 s · `review` ↻ 4 s · `look-around` 3.6 s |
| Escribir, escuchar | `writing` ↻ 3 s · `listen` ↻ 3 s |
| Leer, aprender | `gg-mentor` 6.0 s · `tech-peek` 5.2 s |
| Señalar, llamar la atención | `point` 2.2 s · `get-attention` 2.6 s |
| Sí, no, quién sabe | `nod` 1.1 s · `shake` 1.2 s · `shrug` 1.7 s |
| Duda, sorpresa, tropiezo | `confused` 2.8 s · `surprised` 1.6 s · `failed` 3.6 s · `dizzy` 3.2 s |
| Celebrar | `celebrate` 2.6 s · `jumping` 2.6 s (`reducedStill: false`) · `love` 3.2 s · `giggle` 1.3 s |
| Descanso | `yawn` 3.0 s |
| Procesar, red | `running` ↻ 3 s · `tech-network` ↻ 5 s · `tech-connect` 4.8 s |
| Tecnología | `tech-portal` 4.8 s · `tech-blueprint` 5.4 s · `tech-build` 5.0 s · `tech-compile` 5.8 s · `tech-debug` 5.6 s · `tech-deploy` 5.0 s · `tech-compress` 4.6 s · `tech-reboot` 4.8 s · `tech-focus` ↻ 4 s |
| Certificado, logro | `gg-certificate` 5.0 s |
| Solo internas | `idle` · `adjust` 1.8 s · `polish` 3.4 s |

Las acciones `tech-*` y `gg-*` llevan `min: "lg"`. Quedan fuera a propósito las 9 restantes del motor: `running-right`, `running-left`, `bicycle` (se salen del escenario), `goodbye` (termina desaparecido y así se queda), `waiting` (se lee como aburrimiento), `sleep` y `wake` (solo tienen sentido como bucle sin fin), `sad` (lágrima) y `reading` (necesita señales de tecleo).

### 9.10 Dónde está Geeky, pantalla por pantalla

**Huecos del teléfono** (en la vista en vivo existe como mucho uno):

| Hueco | Pantalla | Posición | Tamaño, globo |
|---|---|---|---|
| **héroe** | `/join`, conectando, fin, sesión borrada | Primer hijo del bloque, centrado, arriba a 2rem | `lg`, `below`. En `/join` con `@media (max-height: 700px)`: `md` con el globo `end`, para no empujar el campo del código bajo el teclado |
| **héroe de la sala** | Sala de espera | Primer hijo de `WaitingRoom`, centrado, sobre el `<h1>` | `xl`, `below`, `interactive`, `ambient="calm"`; el globo se solapa con el 16 % inferior vacío de la caja |
| **fila de slide** | En vivo, slide sin actividad (incluida la tabla de puntos) | Dentro de `SlideCard` (`mascot?: ReactNode`), fila bajo la pista o el título: `[Geeky][globo]`. Si el estado público no trae `slide` (documento antiguo) no hay `SlideCard`: la fila va como hermano siguiente del `<p>` suelto «Mira la pantalla principal» | `md`, `end` |
| **fila de estado** | En vivo, slide con actividad, **solo cuando ya no se está respondiendo**: `pending`, enviada, ya respondida, cerrada o con resultados | Dentro de la tarjeta de la actividad, tras la línea de estado («Enviando…», confirmación, «La actividad se cerró») y antes de los resultados; hermano del `<p role="status">`, nunca dentro | `sm`, `end` |
| **fila del aplauso** | Aplausómetro en curso | Sobre el botón gigante: `[Geeky][globo]` | `md`, `end` |

Mientras la persona tiene delante una actividad abierta sin responder **no hay Geeky**: la pantalla es la pregunta, las opciones y «Enviar».

**Huecos del proyector** (un solo Geeky, fuera de Reveal):

| Hueco | Cuándo | Posición | Tamaño | Globo |
|---|---|---|---|---|
| **sala** | Sala de espera | Pie de la columna izquierda: `[Geeky][globo]` (`Lobby` gana `mascot?: ReactNode` y `connected: number`, 10.5) | `clamp(10rem, 22vh, 15rem)` | `end`, máx. 24ch |
| **stage** | En vivo, sin panel de resultados, sin Aplausómetro, margen derecho ≥ 152 px | Dentro del contenedor del deck, `position: absolute; right: 0; bottom: clamp(1rem, 3vh, 2.5rem)`, centrado en el margen | `--geeky-stage: min(margen − 24px, tope)`, tope 16rem en `content` y 22.5rem en `title`, `section`, `statement` | `above`, ancho del hueco |
| **panel** | Tabla de puntos abierta | Cabecera del panel, a la derecha del `<h2>` (`ScoreboardPanel` gana `mascot`); la cabecera no recorta | `size="md"` con `--geeky-md: clamp(6rem, 8vw, 9.5rem)` redefinida en la cabecera | ninguno |
| **barra** | Cualquier otro caso: panel lateral o ancho, Aplausómetro, 4:3, margen no medible | En `JoinBar` (`mascot`), entre el texto de unión y el QR | `md` | ninguno |
| **pantalla completa** | Conectando (también la sala de espera mientras no carga el documento de sesión), «Gracias», sesión borrada, cuenta equivocada, otro fallo | Centrado sobre el texto o el aviso | `size="stage"` con `--geeky-stage: clamp(10rem, 26vh, 22.5rem)` | ninguno |

Propiedad `size` de cada hueco: **sala**, **stage** y **pantalla completa** usan `size="stage"` y redefinen `--geeky-stage` con el valor de su fila; **panel** y **barra** usan `size="md"`. Así `fitAction` baja sola a `nod` cualquier acción con utilería (`tech-*`, `gg-*`) cuando Geeky está en la barra o en el panel, y `[data-size="stage"]` identifica los huecos grandes.

Por qué existe el margen: Reveal usa 960 × 700 con `margin: 0.04` y centrado; en 16:9 el slide escalado deja una banda libre a cada lado (≈ 290 px a 1920 × 1080, 230 a 1366 × 768, 220 a 1280 × 720, 66 en 4:3 → barra) **[I]**. La izquierda la ocupa el carril de reacciones; la derecha, Geeky.

```ts
// src/features/projector/geekySlot.ts
export type ProjectorGeekySlot = "stage" | "panel" | "bar";   // solo en vivo; sala y pantalla completa las decide `screen`
export const MIN_STAGE_GUTTER_PX = 152;   // entra a `stage` con ≥ 152 px; vuelve a `bar` por debajo de 136 px
export function pickProjectorSlot(input: { panel: "none" | "side" | "wide" | "scoreboard"; gutterPx: number; meter: boolean }): ProjectorGeekySlot;
// src/features/projector/useDeckGutter.ts
export function useDeckGutter(): { ref: (el: HTMLElement | null) => void; gutterPx: number };
```

`useDeckGutter` usa un **ref de callback** (el contenedor del deck no existe en los primeros renders) y vuelve a medir, en un solo `requestAnimationFrame`, ante tres cosas: el tamaño del contenedor (`ResizeObserver`), la aparición de `.reveal .slides` en su subárbol (`MutationObserver`, `childList`, `subtree`) y el atributo `style` de ese `.slides` (Reveal escribe ahí ancho, alto, posición y escala en cada layout **[V]**). No pide eventos a Reveal. Margen = borde derecho del contenedor − borde derecho de `.slides`; 0 si no se puede medir. El hueco nunca cambia mientras hay una señal activa (se aplica en el siguiente reposo). En jsdom todo mide 0 → barra. `ProjectorPage` llama a `loadGeekyLive()` al montar, solo si `typeof IntersectionObserver === "function"` y tragándose el rechazo (`void loadGeekyLive().catch(() => undefined)`): el chunk se pide al abrir el proyector, del mismo origen, y en jsdom no se importa la librería.

**Cada pantalla** (las filas «No» son deliberadas):

| Pantalla o estado | Geeky | Entrada, luego | Frase |
|---|---|---|---|
| `index.html` antes de JavaScript | SVG estático, `lg` | entrada CSS y seis respiraciones | — |
| `/join` | héroe | `greet`; pendiente → `thinking`; error → `shake` | `greet`, `joinPending`, `joinError` |
| Barra superior de las herramientas (inicio, presentaciones, panel, reportes, 404) | marca quieta `GeekyStill tight` a la izquierda de «Geek Slides»; oculta en `/s/*` y `/present/*` | — | — |
| «Cargando proyector…» | **`GeekyStill`** en una caja `size-(--geeky-lg)`, sobre el texto (página clara: montura original). Estático y sin ánimo: es una página de herramienta y allí nunca se pide el chunk de Live (14, punto 11) | — | — |
| Teléfono «Conectando…» | héroe | `running` | `connecting` |
| Proyector «Conectando…» | pantalla completa | `tech-network` | — |
| «Enviando…» (lento) | fila de estado | `thinking` a los 1.5 s | `sendingSlow` |
| «Reconectando…» | el Geeky del hueco actual reacciona; nada dentro del aviso | `searching`, reposo `worried` | `connectionLost` |
| Sala de espera del teléfono | héroe de la sala | `waving`, ambiente; los toques reaccionan | `lobby`, `poke` |
| Sala de espera del proyector | sala | `greet`, ambiente; `waving` en llegadas | `projectorLobby`, `projectorArrival` |
| «Mira la pantalla principal» | fila de slide | `point` hacia arriba | `slideHint` |
| «La actividad se cerró» | fila de estado | `adjust` | `activityClosed` |
| Confirmación de envío | fila de estado | `nod` | `responseAccepted…` |
| Veredicto del quiz | fila de estado | `celebrate` o `adjust` | `quizCorrect`, `quizWrong` |
| «Equipos formados» | Geeky del proyector en su hueco; nada dentro de la franja | `tech-connect` o `nod` | — |
| «¡Tiempo!» | en su hueco; nada dentro de `role="timer"` ni de la ficha del reloj | `surprised` | `timeUp`, `projectorTimeUp` |
| Tabla de puntos (proyector) | panel | `celebrate`; `look-around` si está vacía | — |
| Tabla de puntos (teléfono) | fila de slide | `review` | `scoreboardShown` |
| «Iniciar» | los dos Geekys | `jumping` | `sessionStarted` (teléfono) |
| Error con aviso (`ErrorBanner`) | el del hueco actual; nada dentro del aviso | `failed` (`shake` en `/join`) | `error`, `joinError` |
| «La sesión ya no existe» | teléfono: héroe; proyector: pantalla completa | `shrug` | `sessionGone` (teléfono) |
| Proyector: otro fallo (`ErrorBanner` + «Reintentar») | pantalla completa, sobre el aviso | `failed` | — |
| Teléfono sin acceso (`FORBIDDEN`) | ninguno: redirige a `/join` como hoy | — | — |
| «Abre el proyector con la cuenta del presentador» | pantalla completa, reposo `curious` | — | — |
| Teléfono, sesión terminada | héroe, sobre la tarjeta | `waving`, reposo `love` | `sessionEnded` |
| Proyector «Gracias» | pantalla completa, sobre la palabra | `waving`, reposo `love` | — |
| **No:** todo lo del presentador (panel, moderación, cronómetro, lista de slides, equipos, reportes, listados, inicio de sesión) y la isla oscura «Slide actual» | solo la marca quieta | | |
| **No:** dentro de `ErrorBanner`, `Countdown`, la ficha del reloj, la franja de equipos y cualquier `role="status"` o `role="timer"` | | | |
| **No:** dentro de componentes de resultados (`ResultsBars`, `Donut`, `Histogram`, `WordCloud`, `TextList`, `TeamGallery`, `QuizResults`, cuerpo de `Scoreboard`) ni de entradas (opciones, escala, áreas de texto, plano de pines, voto, enlace) | | | |
| **No:** dentro de los slides de Reveal, como fondo, en la cabecera fija del teléfono, en la barra de reacciones, en «Próximamente», en el error de carga del proyector | | | |

## 10. Interactividad nueva

| | Función | Transporte | Estado duradero | Comandos nuevos | Ruta RTDB nueva | Escrituras de Firestore por uso |
|---|---|---|---|---|---|---|
| a | Reacciones | El teléfono escribe en RTDB; lee el proyector | `reactionsEnabled` | `setReactions { enabled }` | `reactions/{uid}` | 0 por reacción, 3 por interruptor |
| b | Estado rápido | El teléfono escribe en RTDB; lee el panel | ninguno | ninguno | `status/{uid}` | 0 |
| c | Aplausómetro | Un comando abre una ventana en el estado público; los teléfonos escriben aplausos en RTDB; el proyector calcula nivel y pico | `cheer` | `startCheer { seconds }`, `stopCheer`, `clearCheer` | `claps/{uid}` | 3 por comando, 0 por aplauso |
| d | Celebrar | Un comando deja una marca de un solo disparo | `effect` | `celebrate` | — | 3 por uso |
| e | Tabla en el teléfono | Ya viaja en `PublicState.scoreboard` | — | — | — | 0 |
| f, g | Tocar a Geeky, vibración | Solo en el dispositivo | — | — | — | 0 |

Principios: **un nodo por persona y por ruta**, con clave `uid`, sobrescrito en cada envío (almacenamiento acotado, «como mucho uno por persona» estructural, límite de frecuencia imposible de esquivar con una actualización multirruta). **Las reglas no conocen el estado de la sesión** (RTDB no puede leer Firestore) y no hace falta: los únicos lectores de datos ajenos son proyector y panel, que corren con la cuenta anfitriona, ya tienen el estado público, se suscriben solo cuando la función está activa y filtran. Una escritura hecha con la función apagada es aceptada por las reglas y no la ve nadie. **Cinco comandos sobre el invocable existente `controlSession`**: sin invocable nuevo, sin código de error nuevo, sin cambios en `firestore.rules` ni índices.

### 10.1 Modelo de datos

```text
liveSessions/{sid}/
  hostId                    escrito por el servidor (existe)
  members/{uid} = true      escrito por el servidor (existe)
  presence/{uid}/{connId}   escrito por el teléfono (existe; `connId` pasa a ser dos caracteres hexadecimales)
  reactions/{uid} = { e: 0..4, at: <ms del servidor> }                                   escribe ese miembro; lee y borra (entero) el anfitrión
  status/{uid}    = { s: "pregunta" | "perdido" | "listo" | "ninguno", h: 0..199, v: 0..199, at }   escribe ese miembro; lo lee él y el anfitrión; borra (entero) el anfitrión
  claps/{uid}     = { c: <id del aplausómetro, entero ≥ 1>, n: 1..8, at }                  escribe ese miembro; lee y borra (entero) el anfitrión
```

Nada que un asistente haya tecleado entra en estos nodos: solo enteros y cuatro cadenas fijas. Esto es cierto **porque** las reglas rechazan prioridades de nodo y comprueban los tipos de las hojas en `.write` (10.9).

```ts
// shared/src/session/types.ts
/** Aplausómetro. `id` es la revisión en que se lanzó: única y creciente dentro de la sesión. */
export interface CheerState { id: number; endsAtMs: number; totalSec: number }   // endsAtMs: reloj del servidor
/** Efecto de un solo disparo («Celebrar»). */
export interface EffectState { id: number; kind: "confetti"; atMs: number }
```

| Campo | `SessionState` | `initialSessionState` | `sessionStateFromDoc` | `buildPublicState` | Lectura en el cliente |
|---|---|---|---|---|---|
| `reactionsEnabled` | `boolean` | `true` | `data.reactionsEnabled ?? true` | tal cual | `state.reactionsEnabled ?? true` |
| `cheer` | `CheerState \| null` | `null` | `(data.cheer as CheerState \| null \| undefined) ?? null` | tal cual | `state.cheer ?? null` |
| `effect` | `EffectState \| null` | `null` | `(data.effect as EffectState \| null \| undefined) ?? null` | tal cual | `state.effect ?? null` |
| `slide.geeky` | no está (se deriva de la versión, inmutable) | — | — | 9.9 | `state.slide?.geeky ?? null` |

Nunca se escriben como `undefined`. La interfaz `PublicState` los declara obligatorios (`reactionsEnabled: boolean; cheer: CheerState | null; effect: EffectState | null;`, y `geeky` dentro de `slide`, 9.9; el servidor siempre los escribe) y los clientes los leen con `??`, porque un documento escrito por la versión anterior no los trae: mismo trato que `timer`, `teams` y `scoreboard`. `formTeams` y `moderateResponse` reconstruyen el estado público a partir de `{ ...session.state }`, así que los tres campos sobreviven sin tocar esos manejadores **[V]**. Tamaño: como mucho 142 bytes más en `public/state`, y 136 de `slide.geeky`.

```ts
// shared/src/live.ts — solo lo que el esquema y las reglas reflejan. Cambiar un rango exige cambiar `database.rules.json`.
export const REACTION_COUNT = 5;                                   // regla: e 0..4. La lista solo crece por el final
export const QUICK_STATUSES = ["pregunta", "perdido", "listo"] as const;
export type QuickStatus = (typeof QUICK_STATUSES)[number];
export type QuickStatusValue = QuickStatus | "ninguno";           // «ninguno» se escribe en vez de borrar
export const REACTION_RULE_GAP_MS = 700;                           // separación mínima entre escrituras del mismo uid (reloj del servidor)
export const STATUS_RULE_GAP_MS = 1000;
export const CLAP_RULE_GAP_MS = 300;
export const CLAP_MAX_PER_WRITE = 8;
export const CHEER_MIN_SECONDS = 5;
export const CHEER_MAX_SECONDS = 30;

// src/lib/live.ts — textos y ritmos del cliente (no viajan a las funciones)
export const REACTIONS = [
  { emoji: "👏", label: "Aplauso" },        // U+1F44F
  { emoji: "❤️", label: "Me encanta" },     // U+2764 U+FE0F (el selector de variación es obligatorio para el color)
  { emoji: "😂", label: "Me da risa" },     // U+1F602
  { emoji: "🤯", label: "Me sorprende" },   // U+1F92F
  { emoji: "🔥", label: "Buenísimo" },      // U+1F525
] as const;                                  // REACTIONS.length === REACTION_COUNT (prueba)
export type ReactionIndex = 0 | 1 | 2 | 3 | 4;
export const QUICK_STATUS_LABELS: Record<QuickStatus, string> = { pregunta: "Tengo una pregunta", perdido: "Me perdí", listo: "Listo" };
export const REACTION_COOLDOWN_MS = 1000;   // siempre más lento que la regla, para absorber la red
export const STATUS_DEBOUNCE_MS = 1500;
export const CLAP_FLUSH_MS = 500;
export const REACTION_MAX_AGE_MS = 5000;
export const CLAP_MAX_AGE_MS = 1500;
export const EFFECT_MAX_AGE_MS = 5000;      // un «Celebrar» más viejo que esto (reloj de servidor) no se reproduce
export const MAX_FLOATERS = 24;
export const CHEER_WINDOW_MS = 2000;
export const CHEER_FULL_RATE = 5;           // aplausos por segundo y persona que llenan el medidor
export const CHEER_UID_MAX_RATE = 5;        // tope por persona: una cuenta nunca vale más que una persona entusiasta
export const CHEER_MIN_AUDIENCE = 4;
export const CHEER_GRACE_MS = 1000;
```

Comandos (miembros nuevos de `commandSchema`, todos `z.strictObject`). Cada uno hereda del manejador existente, sin cambios: solo el anfitrión (`FORBIDDEN`), `expectedRevision` (`REVISION_CONFLICT`), recibo por `requestId` (un reintento de red devuelve el resultado guardado y no escribe: reintentar `celebrate` no dispara otro confeti y reintentar `startCheer` no alarga la ventana), `SESSION_ENDED`. Cada éxito suma 1 a `revision` y cuesta 3 escrituras. `recomputeResults` y `recomputeScoreboard` son `false` en los cinco.

| Comando | Esquema | Permitido cuando | Efecto | Fallo |
|---|---|---|---|---|
| `setReactions` | `{ command: z.literal("setReactions"), enabled: z.boolean() }` | `lobby`, `live` | `reactionsEnabled = enabled` (repetir el valor actual se acepta) | — |
| `startCheer` | `{ command: z.literal("startCheer"), seconds: z.number().int().min(CHEER_MIN_SECONDS).max(CHEER_MAX_SECONDS) }` | `live` y sin actividad abierta | `cheer = { id: revision + 1, endsAtMs: nowMs + seconds * 1000, totalSec: seconds }`; sustituye al anterior | `INVALID_ARGUMENT` «La sesión no ha iniciado»; «Cierra la actividad antes de lanzar el aplausómetro» |
| `stopCheer` | `{ command: z.literal("stopCheer") }` | `live` con `cheer !== null` | En curso: `cheer = { ...cheer, endsAtMs: nowMs }` (termina ya y sigue en pantalla con su pico). **Ya vencido: se acepta sin cambio** (`next({}, false)`, como `stopTimer` con un cronómetro vencido) | `INVALID_ARGUMENT` «No hay un aplausómetro en pantalla» |
| `clearCheer` | `{ command: z.literal("clearCheer") }` | `live` con `cheer !== null` | `cheer = null` | igual |
| `celebrate` | `{ command: z.literal("celebrate") }` | `live`, cualquier fase | `effect = { id: revision + 1, kind: "confetti", atMs: nowMs }` | «La sesión no ha iniciado» |

**La puerta de la sala de espera es una lista explícita** (`shared/src/session/commands.ts:71` **[V]**): hay que añadirle `cmd.command !== "setReactions"`, o el interruptor fallaría en `lobby` con «La sesión no ha iniciado». Los otros cuatro comandos quedan fuera de esa lista a propósito: en `lobby` responden «La sesión no ha iniciado» (también `stopCheer` y `clearCheer`, antes de mirar `cheer`).

Cambios en comandos existentes: `start` y `navigate` (a través de `enterSlide`, que añade `cheer: null` a su resultado), `openActivity` y `end` ponen `cheer = null` (el medidor pertenece al slide donde se lanzó y no puede tapar una entrada). **`effect` no se limpia nunca**: el id y la antigüedad ya impiden repetirlo, y limpiarlo era la única forma de perder un confeti al navegar en el mismo segundo. `functions/src/sessions/sessionStore.ts` gana las tres líneas de `sessionStateFromDoc`. No cambian `controlSession.ts`, `formTeams.ts`, `moderateResponse.ts`, `createSession.ts`, `importPresentation.ts`, `firestore.rules`, índices, `storage.rules` ni los códigos de error.

El panel no puede fiarse de los mensajes de fallo (el cliente muestra el texto genérico del código): **deshabilita los controles**. Todos se deshabilitan además mientras hay un comando en vuelo (`pending`), como el resto del panel.

| Control (texto exacto) | Elemento | Habilitado cuando |
|---|---|---|
| «Reacciones en el proyector» | `<input type="checkbox">` dentro de un `<label>`, como los interruptores actuales | `!pending && (status === "lobby" \|\| status === "live")` |
| «Aplausómetro 10 s», «Aplausómetro 20 s» | `Button` | `!pending && status === "live" && activityPhase !== "open"` |
| «Terminar ahora» | `Button` | `!pending && useCheerRunning(cheer)` (10.5) |
| «Quitar medidor» | `Button` | `!pending && cheer !== null` |
| «Celebrar» | `Button` | `!pending && status === "live"` |
| «Limpiar» (estado rápido) | `Button` | `!pending && status === "live"` |

«Limpiar» no es un comando de `controlSession`: borra en RTDB (10.4). Mientras su promesa está pendiente el botón queda deshabilitado, y si falla el panel muestra el aviso de `new AppError("UNAVAILABLE").message` en el `ErrorBanner` de fallos que ya existe. Los tramos laterales «Momentos» y «Estado de la sala» **solo se dibujan con `status === "live"`** (en `lobby` todos sus botones estarían deshabilitados y en `ended` no hacen nada); la casilla «Reacciones en el proyector» vive en la tarjeta de actividad, que se dibuja siempre. En pantalla estrecha van tras «Cronómetro» y se renumeran las clases `order-*` siguientes (hay hasta `order-12`).

En la sala de espera ningún botón nuevo está habilitado ni dibujado (la prueba que fija los botones activos en `lobby`, `ControlPage.test.tsx:335-343`, no cambia: una casilla no es un `button`).

### 10.2 Reloj de servidor y predicados compartidos

```ts
// src/lib/serverClock.ts
export function startServerClock(): void;          // idempotente; dos oyentes `.info` que no se quitan nunca
export function serverNow(): number;               // Date.now() + desfase; arranca el reloj si hace falta
export function isRealtimeConnected(): boolean;    // sigue `.info/connected`; arranca el reloj si hace falta
export function isServerClockSettled(): boolean;   // ya hay desfase real, o pasaron 3 s sin conexión (entonces vale el reloj del dispositivo)

// src/lib/roomFeatures.ts — única fuente de estas reglas para teléfono, proyector, panel y Geeky
export const reactionsActive = (state: PublicState): boolean => state.status === "live" && (state.reactionsEnabled ?? true);
export const quickStatusActive = (state: PublicState): boolean => state.status === "live";
export const cheerRunning = (cheer: CheerState | null | undefined, serverNowMs: number): boolean => cheer != null && serverNowMs < cheer.endsAtMs;
```

`.info/serverTimeOffset` no tiene valor hasta el saludo de la conexión; mientras tanto el desfase es 0 y `isServerClockSettled()` es falso. Las funciones (`Date.now()` en `controlSession`) y el servidor de RTDB son máquinas distintas, sincronizadas por NTP muy por debajo de un segundo **[I]**. Cada fábrica de emisor (`createReactionSender`, `createQuickStatusSender`, `createClapSender`) llama a `startServerClock()` en su primera línea: ningún emisor depende de que otro gancho lo haya arrancado.

### 10.3 Reacciones (D5a)

**Teléfono.** Barra `nav` con `aria-label="Reacciones"`, pegada abajo con `position: sticky; bottom: 0` (en flujo: nunca tapa el final del contenido), fondo `surface` y línea superior; cinco teclas de 56 × 48 px con 12 px de separación (caben en 360 px: 5 × 56 + 4 × 12 = 328). Cada tecla: emoji `aria-hidden` y nombre «Enviar reacción: » + etiqueta. **Se muestra solo si** `reactionsActive(state) && state.activityPhase !== "open" && !cheerRunning(…)`: no compite con «Enviar» ni con el botón de aplauso, y no existe en la sala de espera (allí la pantalla es el QR) ni al terminar. **Esta condición es además un contrato de pruebas:** los tres e2e existentes pulsan `getByRole("button", { name: "Enviar" })`, que en Playwright casa por subcadena, y cada tecla se llama «Enviar reacción: …»; si la barra coexistiera con un botón «Enviar» el localizador fallaría por ambigüedad **[V]**. El botón «Enviar» solo existe con `activityPhase === "open"`, así que la regla basta; no se relaja sin cambiar esos nombres. La barra lleva `aria-live="off"` (está dentro de la región viva de la página y no debe leerse cada vez que aparece).

`src/features/participant/reactions.ts`: `createReactionSender(sessionId, uid): { send(e: ReactionIndex): boolean; stop(): void }`. Escribe siempre el nodo entero: `set(ref(rtdb, "liveSessions/{sid}/reactions/{uid}"), { e, at: serverTimestamp() })`. Ritmo del cliente: una cada `REACTION_COOLDOWN_MS` (durante ese segundo las cinco teclas muestran el aspecto deshabilitado y llevan `aria-disabled="true"`, no el atributo `disabled`: así no pierden el foco del teclado; un toque en ese tiempo se ignora y `send` devuelve `false`). Un toque sin conexión RTDB **se descarta, no se encola** (si no, una reacción de hace un minuto llegaría sellada «ahora»). El teléfono muestra su propio toque de forma optimista (la tecla hace `travel` y el emoji un `stamp`); no puede leer el nodo, así que nunca ve reacciones ajenas: están en la pantalla grande. Una escritura rechazada se pierde en silencio.

**Proyector.** `src/features/projector/useReactionStream.ts`: `useReactionStream(sessionId, active, onReaction: (e: ReactionIndex) => void, isFull: () => boolean): void`. Se suscribe (`onChildAdded` + `onChildChanged` sobre `reactions`) solo con `active = reactionsActive(state)`. Antes de llamar a `onReaction`, y antes de cualquier `setState`:

1. Validar `e` (entero 0..4) y `at` (número).
2. **Antigüedad:** ignorar si `|serverNow() − at| > REACTION_MAX_AGE_MS` (cubre la repetición de `onChildAdded` al suscribirse y lo acumulado tras una reconexión).
3. Pestaña oculta → descartar.
4. **Por uid:** como mucho una cada 600 ms, y un cubo de 5 fichas que recupera una cada 2 000 ms (ráfaga de 5, luego 30 por minuto): unas pocas cuentas no pueden acaparar la pantalla.
5. **Global:** como mucho 12 por segundo; y si `isFull()` (ya hay `MAX_FLOATERS`), descartar.

El `uid` (la clave del hijo) solo se usa como clave de mapa dentro del gancho: no se pasa, no se pinta, no se registra.

**Carril.** `--reaction-lane` es una franja vertical pegada al borde izquierdo del área en vivo. Cuando `reactionsActive`, la raíz del proyector en vivo lleva `data-reactions="on"` (si no, `"off"`) y: el contenedor del deck gana `padding-inline-start: var(--reaction-lane)`; el panel ancho (`absolute inset-6`) gana ese mismo desplazamiento a la izquierda. Así **ni el texto del slide ni un panel ocupan nunca el carril** y las reacciones no cruzan texto ni a Geeky (que está a la derecha o en la barra). Encender o apagar las reacciones mueve el layout una vez (Reveal se reajusta con su `ResizeObserver`). El componente `ReactionLane` (`aria-hidden="true"`, `data-reaction-lane`, `pointer-events: none`) pinta cada reacción como un disco `surface-2` con aro `inverse` de `0.2em` y contorno `edge`, diámetro al azar entre `clamp(3rem, 3.2vw, 4rem)` y `clamp(4.5rem, 4.8vw, 6rem)`, en una altura al azar del 80 % inferior del carril; cada disco lleva `data-reaction="<e>"`. Movimiento: 8.2 («flotar»).

**Interruptor.** `setReactions`. Apagado: el proyector se desuscribe (los discos en pantalla terminan) y la barra desaparece de los teléfonos. Las reglas seguirían aceptando una escritura; nadie la lee.

### 10.4 Estado rápido (D5b)

**Teléfono.** Fila en flujo al final de la vista en vivo (después de la tarjeta del slide o de la actividad y antes de «Tu misión»), visible con `quickStatusActive(state)`: rótulo «Avisar al presentador» y tres teclas quietas de alto ≥ 48 px con `aria-pressed`: «Tengo una pregunta», «Me perdí», «Listo». La activa pasa a `accent` con tinta y queda hundida. Tocar la activa envía `"ninguno"`. El grupo es un `<div role="group" aria-label="Avisar al presentador" aria-live="off">`. Es una fila propia y no una tecla dentro de la barra de reacciones: un estado dura lo que dura el slide; una reacción, un segundo.

`src/features/participant/quickStatus.ts`: `createQuickStatusSender(sessionId, uid): { set(value: QuickStatusValue, h: number, v: number): void; stop(): void }` y `useOwnQuickStatus(sessionId, uid): { s: QuickStatusValue; h: number; v: number } | null`. Valor: `{ s, h, v, at: serverTimestamp() }` con `h`, `v` = `PublicState.horizontalIndex` / `verticalIndex` en el momento del toque (dos enteros en vez del id del slide: ninguna cadena libre entra al nodo). Ritmo: una escritura cada `STATUS_DEBOUNCE_MS`, gana el último valor. La interfaz guarda su valor optimista junto con el `(h, v)` en que se puso, para que también se reinicie al cambiar de slide.

**Panel.** Tarjeta lateral «Estado de la sala» con el componente hoja `<QuickStatusCounts>`: tres cifras con su etiqueta y el botón «Limpiar». Marcado: `<ul aria-label="Estado de la sala">` con tres `<li class="numerals">` cuyo único nodo de texto es «Tengo una pregunta: N», «Me perdí: N» y «Listo: N» (mismo patrón que «Equipo 1 · Jaguares: 1»; así lo localizan las pruebas unitarias y el e2e). `useQuickStatusCounts(sessionId, h, v, active): { pregunta: number; perdido: number; listo: number }`: cuenta **dentro del callback** de la instantánea solo los nodos cuyo `(h, v)` es el slide actual, guarda tres números (nunca el nodo crudo) y confirma al estado de React como mucho una vez cada 500 ms y solo si cambiaron. Los `uid` no salen del gancho.

| Disparador | Qué pasa | Escrituras |
|---|---|---|
| Cambio de slide | Los conteos caen a cero porque el `(h, v)` guardado ya no coincide; el control del teléfono vuelve a «ninguno» | 0 |
| «Limpiar» | `remove(ref(rtdb, "liveSessions/{sid}/status"))`: cada teléfono recibe `null` en su oyente y se reinicia | 1 |
| Volver a un slide ya visitado | Los estados de ese slide vuelven a contar. Aceptado: «Limpiar» está a un toque | 0 |

Privacidad: el proyector **nunca** se suscribe a `status`; nada del estado rápido se dibuja en el proyector ni en otros teléfonos. El panel muestra **solo conteos**. La regla da a la cuenta anfitriona el nodo entero, `uid` incluidos: se afirma «el panel muestra conteos», no «nadie puede saber quién se perdió».

### 10.5 Aplausómetro (D5c)

Secuencia pensada para el slide `pitches`: pitch con el cronómetro de 60 s → «Aplausómetro 10 s» → el pico queda en pantalla mientras la sala reacciona → «Quitar medidor» → siguiente equipo. «Terminado» no es un estado guardado: es `cheer !== null && serverNow() >= cheer.endsAtMs`.

**Teléfono.** Mientras `state.status === "live" && isServerClockSettled() && cheerRunning(state.cheer, serverNow())`, la vista en vivo muestra, encima de todo lo demás, una tarjeta con la fila del aplauso de Geeky, el botón gigante y «Quedan N s» (`Math.max(0, Math.ceil((cheer.endsAtMs − serverNow()) / 1000))`). El botón: círculo de `min(72vw, 18rem)`, relleno `primary`, emoji 👏 (`aria-hidden`), nombre accesible «Aplaudir», texto «¡Aplaude!» debajo, `travel` en cada toque. No hay `role="timer"` ni «¡Tiempo!» aquí (el cronómetro de la sala puede seguir en pantalla). La tarjeta lleva `aria-live="off"`: «Quedan N s» cambia cada segundo y la página es una región viva. Recargar durante una ronda muestra el botón por el tiempo que queda (es estado, no evento). Al terminar, el botón desaparece.

La condición la da un gancho compartido, **`src/lib/useCheerRunning.ts`**: `useCheerRunning(cheer: CheerState | null): boolean`. Devuelve `isServerClockSettled() && cheerRunning(cheer, serverNow())` y se reevalúa con **un** `setTimeout` a `cheer.endsAtMs − serverNow()` (y con un sondeo de 250 ms solo mientras hay ronda y el reloj no está asentado); sin `cheer` no hay ningún temporizador. `LiveView` y el panel **no** llaman a `useNow` para esto (volvería a pintar toda la vista, con sus entradas, cuatro veces por segundo): «Quedan N s» usa `useNow(250)` dentro de las hojas que solo existen durante una ronda (`ClapCard`, `CheerMeter`, `MomentsControls`). `usePhoneGeeky` y `useProjectorGeeky` derivan `cheerRound` del mismo gancho. «Quedan N s», «Ronda terminada» y «Pico de esta ronda: N» son cada uno un solo nodo de texto con `numerals`, como los demás contadores.

`src/features/participant/claps.ts`: `createClapSender(sessionId, uid, cheerId): { tap(): void; stop(): void }`. Acumula toques y escribe como mucho una vez cada `CLAP_FLUSH_MS`: `{ c: cheerId, n: min(toques, CLAP_MAX_PER_WRITE), at: serverTimestamp() }`. El primer toque tras `CLAP_FLUSH_MS` sin escribir sale en el acto; los siguientes esperan al resto de la ventana (un `setTimeout`). Tras cada escritura el acumulador vuelve a 0 (lo que pase de 8 se descarta, no se arrastra). Sin conexión, los toques se descartan. Un emisor por `cheer.id`; `stop()` al terminar, cambiar o desmontar.

**Proyector.** `src/lib/cheerMeter.ts`: `cheerLevel(samples: { uid: string; n: number; atMs: number }[], nowMs: number, audience: number): number` = `Math.round(100 × min(1, Σ_uid min(aplausos del uid en la ventana, CHEER_UID_MAX_RATE × 2) / (max(audience, CHEER_MIN_AUDIENCE) × CHEER_FULL_RATE × 2)))` sobre una ventana deslizante de `CHEER_WINDOW_MS`. Comprobaciones: 40 personas a 5 aplausos/s dan 100; media sala da 50; una cuenta al máximo de la regla en una sala de 40 da 3.

`src/features/projector/useCheerMeter.ts`: `useCheerMeter(sessionId, cheer, audience): { level: number; peak: number; running: boolean } | null`.

- Dependencias del efecto: **`[sessionId, cheerId]`**. `endsAtMs` y `audience` se leen por `ref` en cada tic (10 Hz): `stopCheer` no vuelve a suscribir ni vacía las muestras.
- Tres oyentes sobre `claps` que comparten una escucha: `onChildAdded`, `onChildChanged` y un `onValue` de una sola vez que marca `primed = true` (los eventos `value` llegan siempre al final **[I, a probar]**). **Lo que llega antes de `primed` ya estaba guardado al suscribirse: solo se anota su `at`, no cuenta.**
- Una muestra cuenta si `c === cheer.id`, `n` es entero 1..8, su `at` es distinto del último de ese uid, `|serverNow() − at| <= CLAP_MAX_AGE_MS` y la ventana no ha cerrado (`endsAtMs + CHEER_GRACE_MS`). El tiempo de la muestra es el de llegada al proyector (`performance.now()`).
- **Audiencia:** `usePresenceCount(sessionId)` se llama arriba de `ProjectorPage` (junto a `useTeamsBanner`), para que ya esté cargado cuando empiece una ronda. En cada tic, `room = max(room, audienceRef.current, clappers.size)` (solo crece durante una ronda). **No se registra pico** hasta conocer la audiencia o 1 000 ms desde el inicio, lo que ocurra antes; ni mientras `!isServerClockSettled()`. «Conocer la audiencia» es `audienceRef.current > 0`: `usePresenceCount` sigue devolviendo solo un número (0 hasta su primera instantánea), y no gana una bandera `loaded`. `Lobby` deja de llamar a `usePresenceCount` y recibe `connected: number` de `ProjectorPage` (un solo oyente de presencia por pestaña); la ruta del módulo no cambia (`src/features/presenter/usePresenceCount.ts`, la que las pruebas simulan).
- **Pico:** el mayor nivel visto para ese `cheer.id`; se congela `CHEER_GRACE_MS` después de `endsAtMs`, cuando el gancho se desuscribe. Mientras `cheer` exista y haya terminado devuelve `{ level: 0, peak, running: false }`. Se guarda en `sessionStorage` (`gs.cheerPeak.{sessionId}.{cheerId}`) para sobrevivir a una recarga.
- El pico existe solo en el proyector. El panel no monta el gancho.

**Medidor** (`CheerMeter`, proyector): franja opaca `surface` con línea superior, anclada sobre la barra de unión, a todo el ancho, de alto `clamp(9rem, 20vh, 14rem)`; **tapa el quinto inferior del slide mientras `cheer !== null`** (la guía lo dice: lanzarlo en slides con poco texto). Contenido: título «Aplausómetro» (Bricolage 800, 88 %); pista de 24 celdas en pozo que se llenan de izquierda a derecha (`sky`; las seis últimas `accent`); la celda del pico marcada en `inverse`; «Quedan N s» mientras corre y «Ronda terminada» después; «Pico de esta ronda: N». Elemento: `role="meter"`, `aria-label="Aplausómetro"`, `aria-valuemin="0"`, `aria-valuemax="100"`, `aria-valuenow={level}`, `data-peak`, `data-running`. Las celdas cambian por `background-color` (`fast` · `standard`); sin sacudidas. Geeky pasa al hueco de la barra mientras hay medidor. El texto nunca presenta el pico como resultado, puesto o ganador.

| Con | Comportamiento |
|---|---|
| Cronómetro del presentador | Independientes. `pickClock` no cambia; el medidor muestra sus propios segundos |
| Navegación, `openActivity`, `end` | Quitan el medidor |
| Actividad abierta | `startCheer` se rechaza; el panel lo deshabilita |
| Resultados visibles o tabla de puntos | Permitido; el medidor va encima del panel, al pie |
| Reacciones | Rutas y límites aparte; la barra de reacciones se oculta mientras el botón gigante está en pantalla |
| Quiz, votos, puntos | Ninguno. Ninguna función lee aplausos; no se guardan en Firestore |

### 10.6 Celebrar (D5d)

```ts
// src/lib/roomEffects.ts
export function shouldFireEffect(input: { firstSnapshot: boolean; seenId: number | null; effect: EffectState | null; serverNowMs: number }): boolean;
// src/lib/useRoomEffect.ts
export function useRoomEffect(state: PublicState | null, onFire: (effect: EffectState) => void): void;
```

Se reproduce cuando se cumplen las tres: (1) no es la primera instantánea que recibe la página; (2) `effect.id` es mayor que el último id visto; (3) `|serverNow() − effect.atMs| <= EFFECT_MAX_AGE_MS`. El gancho se llama **una vez a nivel de página, antes de los retornos tempranos**: en `ProjectorPage` junto a `useTeamsBanner(state)` y en `ParticipantPage` (no en la vista en vivo). `seen` se reinicia si cambia `sessionId` (los ids son revisiones y vuelven a empezar en cada sesión). `onFire` monta la capa de confeti (8.3) y emite `{ type: "celebrate" }` al director de Geeky.

| Situación | Resultado |
|---|---|
| Recargar justo después de celebrar | No se repite (1) |
| `formTeams`, una moderación u otro comando reescriben el estado con el mismo `effect` | No se repite (2) |
| StrictMode ejecuta el efecto dos veces | Un solo disparo (2) |
| Teléfono tres minutos sin conexión | Sin confeti tardío y sin Geeky celebrando solo (3) |
| Reloj del teléfono 10 minutos mal | Suena a tiempo: se compara con `serverNow()` |
| RTDB aún sin conectar y reloj del dispositivo desviado más de 5 s | No suena. Aceptado: un confeti perdido es inofensivo; uno tardío, no |

### 10.7 Tabla de puntos en el teléfono (D5e)

Sin cambios en servidor: `PublicState.scoreboard` ya llega a todos los miembros y solo es no nulo mientras el slide actual tiene `scoreboard: true` **[V]**. Cuando existe, la vista en vivo muestra bajo la tarjeta del slide una tarjeta con el componente `Scoreboard` (el mismo del proyector; hereda `currentColor`) con la propiedad nueva `ownTeamId?: string | null`, que viene de `useOwnMember().teamId`.

- La fila de `scoreboard.teams` cuyo `teamId` coincide lleva `data-own="true"`, fondo `surface-2`, borde `--stroke` en `inverse` y la etiqueta «Tu equipo». Los nombres y el orden salen de `state.teams`.
- **No hay fila individual propia** (las filas solo traen `name`, sin uid, y los alias no son únicos) **ni puntos propios** (el teléfono no puede listar los quiz). No se adivina.
- Casos: `teams === null` (solo individuales); equipo propio ausente (sin resalte hasta que el presentador actualice); `individuals` vacío («Aún no hay puntos», el texto actual).
- En el teléfono `Scoreboard` va a una columna (individuales arriba, equipos debajo; ya lo hace por debajo de `md` **[V]**) con el tamaño base de 16 px; las barras conservan sus clases `motion-safe:`. La tarjeta lleva `aria-live="off"`: la región viva de la página no debe leer la tabla entera cada vez que el presentador la actualiza (el título del slide y la fila de Geeky ya anuncian el cambio).

### 10.8 Tocar a Geeky y vibración (D5f, D5g)

- **Tocar:** solo el Geeky de la sala de espera del teléfono es `interactive`. Reacciona según la tabla de 9.8 (`giggle` → `nod` → `surprised` por turno; cinco toques en 2.2 s → `dizzy`) y responde con una frase `poke`, que es la única anunciada a lectores de pantalla. Sin red, sin estado.
- **Vibración:** `src/lib/haptics.ts`, `buzz(kind: "sent" | "timeUp"): void` → `navigator.vibrate?.(kind === "sent" ? 20 : [40, 60, 40])` dentro de `try`, y nada si `prefersReducedMotion()`. `sent` al resolverse `submitResponse`; `timeUp` desde `useClockMoments` (solo si el cruce se observó con la página visible). Donde el navegador no lo permite (Safari en iOS) no pasa nada.

### 10.9 Reglas, seguridad y abuso

`database.rules.json` completo en el **Anexo C**. No se ha ejecutado en un emulador **[I]**: las pruebas de 15.3 se corren **antes** de construir ningún cliente.

Cómo leer cada regla `$uid/.write` (las tres siguen el mismo molde):

| Cláusula | Qué impide |
|---|---|
| `auth.uid === $uid` y `members/$uid === true` | Escribir el nodo de otro; escribir sin ser miembro de esa sesión |
| `newData.hasChildren([...])` | Borrar el nodo propio (borrar y reescribir reiniciaría el límite); nodos incompletos |
| `getPriority() === null` en el nodo y en cada hoja | Adjuntar una **prioridad** (cadena arbitraria que `$other` no ve): era la vía para meter megabytes de texto en RTDB y en la pestaña del proyector |
| `isNumber()` / `isString()` de cada hoja, en `.write` | Escribir **debajo** de una hoja (`…/e/x`) sin depender de que se evalúen los `.validate` de los ancestros |
| `newData.child('at').val() === now` | Sellos de tiempo del cliente; escribir solo un campo de valor |
| `!data.exists() \|\| data.child('at').val() + N <= now` | Más de una escritura cada 700 / 1 000 / 300 ms, medido con el reloj del servidor. Si la suma no compilara, usar `data.child('at').val() <= now - N` y ajustar la prueba de deriva |
| `.validate` por hoja y `$other: false` | Rangos, enteros (`% 1 === 0`), los cuatro valores de `s`, campos de más |
| `.write` del padre: anfitrión y solo borrado | Que un miembro escriba el nodo padre; que el anfitrión escriba valores |

`presence` (existente, se endurece porque el proyector pasa a leerla durante todo el vivo): la clave de conexión debe ser de dos caracteres hexadecimales en minúscula (en la regla, `$connId.matches(/^[0-9a-f][0-9a-f]$/)`: se escribe sin el cuantificador `{2}`, que no está en la lista corta de expresiones regulares que documenta RTDB **[I]**) en toda escritura que no sea un borrado (256 nodos por uid como mucho; los nodos viejos de 20 caracteres se pueden seguir borrando) y no admite prioridades. Cliente: `src/features/participant/presence.ts` sustituye `push(…)` por `child(ref(…), hex2())` con dos caracteres hexadecimales al azar; una colisión entre dos pestañas de la misma persona (1/256) subcuenta a una persona hasta que reconecte, lo que cabe en «aproximado». `usePresenceCount` guarda la última cuenta en un `ref` y confirma al estado como mucho cada 500 ms; en el panel vive en un componente hoja `<ConnectedCount>`. `functions/src/retention/deleteSessionData.ts` sustituye la lectura completa de `liveSessions/{sid}` por `child("hostId").get()`.

Limpieza: cuando el panel ve que `status` pasa a `"ended"` desde `"lobby"` o `"live"` (y al tener éxito el comando `end`) borra, sin esperar y sin bloquear, `status`, `reactions` y `claps` (`remove` de cada nodo; los fallos se tragan). Vale también al terminar desde la sala de espera: las reglas aceptan escrituras de miembros en cualquier estado. Lo demás se va con la sesión (`deleteSession` o la retención de 30 días, que ya borran `liveSessions/{sid}` entero **[V]**).

Lo que un atacante aún puede hacer, y el tope:

| Riesgo residual | Tope |
|---|---|
| Unirse con muchas cuentas anónimas (hasta la capacidad de 300) para saturar o desinflar el medidor, inflar los conteos de estado rápido o llenar el carril | La misma exposición que ya tienen los votos. Medidor: una cuenta vale como mucho una persona; 25 cuentas en una sala de 40 llegan a 63. Carril: cubo por uid y tope global. El presentador tiene «Reacciones en el proyector», «Limpiar» y «Quitar medidor» |
| Marcar «Me perdí» por adelantado para un slide que no ha llegado (`h`, `v` los elige el cliente) | Uno por cuenta y slide; «Limpiar» |
| Escribir en las rutas con la sesión en espera, terminada o con la función apagada | Nadie lo lee; un nodo pequeño por persona y ruta; se borra al terminar |
| Hacer que el servidor envíe bytes sin escrituras aceptadas (errores de permiso, relecturas del nodo propio) | No lo acotan las reglas, ni antes ni ahora. El control del costo es una **alerta de presupuesto** en el proyecto (16) |

Costo (estimado, 80 bytes por acuse y 170 por entrega a un oyente **[I]**): una charla normal (80 reacciones y 30 cambios de estado por persona, 8 rondas de aplausos) son unas 14 000 escrituras y 3.7 MB de descarga, dentro de la capa gratuita de RTDB (360 MB al día). El peor caso con 40 cuentas escribiendo al límite de las tres reglas durante los 180 minutos son 2.5 millones de escrituras y unos 457 MB: alrededor de US$0.10. Firestore: unos 32 comandos nuevos en una charla, 96 escrituras.

### 10.10 Archivos de la sección 10

Las rutas en negrita son nuevas. Los nombres de los componentes de esta tabla los fija este documento para que plan, pruebas y `vi.mock` hablen de lo mismo; su estructura interna queda a criterio de quien implementa (19).

| Archivo | Contenido |
|---|---|
| **`shared/src/geeky.ts`**, **`shared/src/live.ts`** | 9.9 y 10.1 |
| `shared/src/session/types.ts`, `commands.ts`, `public-state.ts`, `shared/src/schema/presentation.ts`, `shared/src/index.ts` | Campos, comandos, puerta de `lobby`, esquema y exportaciones (9.9, 10.1) |
| `functions/src/sessions/sessionStore.ts`, `functions/src/retention/deleteSessionData.ts`, `database.rules.json` | 10.1, 10.9, Anexo C |
| **`src/lib/live.ts`**, **`serverClock.ts`**, **`roomFeatures.ts`**, **`useCheerRunning.ts`**, **`roomEffects.ts`**, **`useRoomEffect.ts`**, **`cheerMeter.ts`**, **`haptics.ts`**, **`motion.ts`** | 10.1, 10.2, 10.5, 10.6, 10.8, 8.3 |
| **`src/features/participant/reactions.ts`**, **`quickStatus.ts`**, **`claps.ts`**; `presence.ts` | Emisores y `useOwnQuickStatus` (10.3–10.5); claves de presencia (10.9) |
| **`src/features/participant/ReactionBar.tsx`**, **`QuickStatusRow.tsx`**, **`ClapCard.tsx`** | Barra «Reacciones», fila «Avisar al presentador», tarjeta del botón «Aplaudir» |
| **`src/features/projector/useReactionStream.ts`**, **`ReactionLane.tsx`**, **`useCheerMeter.ts`**, **`CheerMeter.tsx`** | 10.3, 10.5 |
| **`src/features/presenter/quickStatusCounts.ts`** | Pura: `countQuickStatus(value: unknown, h: number, v: number): { pregunta: number; perdido: number; listo: number }` (recibe el valor crudo de `status`, ignora nodos mal formados y `"ninguno"`) |
| **`src/features/presenter/useQuickStatusCounts.ts`**, **`QuickStatusCounts.tsx`**, **`MomentsControls.tsx`**, **`ConnectedCount.tsx`**; `usePresenceCount.ts` | Gancho y componentes hoja del panel (10.1, 10.4, 10.9) |
| **`src/components/Confetti.tsx`**, **`TimerFuse.tsx`**, **`SubmitBar.tsx`** | 8.3, 8.4, 11.1 |

## 11. Rediseño pantalla por pantalla

Todas las pantallas pasan a tokens (7.10), `focus-ring` (7.8) y a las piezas de 7.6. Las tablas dicen solo lo específico de cada una. «Se conserva» incluye siempre los textos, roles y nombres accesibles actuales.

### 11.1 Teléfono

| Pantalla o estado | Qué cambia | Qué se conserva |
|---|---|---|
| Antes de JavaScript | Splash con Geeky y logo (9.2) en vez de página en blanco | — |
| Inicio `/` | Página clara con tokens; «Unirme a una sesión» es una tecla `primary` grande, «Mis presentaciones» una tecla quieta; marca de Geeky en la barra | Clases `bg-primary` y `text-ink` del enlace (comprobadas) |
| `/join` | Tablero con Geeky héroe sobre el título; palabra «Geek Slides» en Bricolage 800 al 80 %; campo del código como pozo grande (Atkinson 800, espaciado `0.3em`) con borde inferior `primary`; campo de alias y nota de privacidad; tecla «Unirme» | Etiquetas «Código de sesión» y «Alias (opcional)», botón «Unirme», prellenado por `?code=` |
| `/join` enviando | El botón toma el aspecto deshabilitado (ya no `opacity-50`); a los 800 ms Geeky piensa y dice una frase | El texto del botón no cambia |
| `/join` con error | `ErrorBanner` como bloque `danger`; Geeky niega con la cabeza | Mensajes de `errors.ts` |
| Sesión: conectando | Geeky héroe (`running`) sobre el texto | `<p role="status">Conectando…</p>` |
| Sesión: sin conexión | Aviso «Reconectando…» como ficha `warning` con tinta (el glifo ⟳ sigue quieto); Geeky busca | `role="status"`, texto exacto |
| Sesión: error del oyente | `ErrorBanner` + tecla quieta «Reintentar»; Geeky `failed` | |
| Sesión sin acceso (`FORBIDDEN`) | Nada: sigue redirigiendo a `/join` | `<Navigate to="/join" replace />` |
| Sesión borrada | Geeky héroe (`shrug`); texto en Bricolage | «La sesión ya no existe» |
| Sala de espera | `phone-waiting.png`: barra con «Geek Slides» (la de `Layout`, sin cambios de estructura) y ficha «Conectado» (punto `success`). **La ficha la dibuja `WaitingRoom`**, no `Layout` (que no conoce la conexión): es su primera fila, alineada al final, y solo existe con `connection === "live"` (`WaitingRoom` gana `connection`, `teams` y `teamId`); sin conexión no se dibuja y manda el aviso «Reconectando…». Es texto normal dentro de la región viva: al recuperar la conexión un lector de pantalla oye «Conectado». Geeky héroe tocable con su globo; `<h1>` a 48 px; «Entraste como **alias**» con el alias en `fg` 700; si ya hay equipo, tarjeta «Tu equipo» con la pegatina y la misión; indicador de tres pasos **estático** (un punto `success` y dos `line-strong`, sin pulso) junto a la línea de espera; pista «Mientras tanto, toca a Geeky.»; dos bloques y tres piezas de confeti de escenografía | «¡Ya estás dentro!», «Entraste como Ana» exacto en un párrafo, «Esperando a que empiece la presentación» |
| Sala de espera con cronómetro | Tarjeta `surface-2` con «Empezamos en» y la cifra a 44 px | `Countdown size="lg" label="Empezamos en"`, `aria-live="off"` |
| En vivo: cabecera fija | `surface` opaca con línea inferior (sin `backdrop-blur`); a la izquierda la pegatina de equipo; a la derecha el cronómetro en ficha de 44 px; debajo, la mecha cuando hay total | `sticky top-0`, `aria-live="off"`, un solo `role="timer"` |
| Pegatina de equipo (`TeamBadge`) | Aspecto de 7.3. Marcado: `<span class="…pegatina"><b aria-hidden="true">N</b><span>Equipo N · Nombre</span></span>`: **el texto vive en su propio `<span>`**, para que el localizador `/^Equipo [1-8] · /` siga encontrando un solo elemento. Entra con `stamp` al asignarse | Texto «Equipo N · Nombre» |
| En vivo: tarjeta del slide | El `kicker` es una cinta; título 28 px Bricolage; el contenido entra con `rise` al cambiar de slide (`key` = id); fila de slide de Geeky | Markdown, sin `<img>` |
| «Mira la pantalla principal» | Geeky señala hacia arriba en la fila de slide (dentro de `SlideCard`; con un estado público sin `slide`, junto al `<p>` suelto, 9.10) | Texto exacto en un elemento, en sus dos variantes de hoy |
| Enlaces del teléfono | Teclas quietas a todo el ancho, alto 56 px, con `travel` | Texto exacto «Etiqueta ↗» y «↗» como primer hijo `aria-hidden` |
| «Tu misión» | Tarjeta con punto `accent`; el `▾` conserva su giro `motion-safe` | `<details>` con `summary` «Tu misión» |
| Tarjeta de actividad | Cinta con el tipo (y «· N puntos» en un quiz); pregunta a 26 px | `ActivityView` con `key` = `activityId` |
| Entrada: opción múltiple y quiz | `phone-quiz.png`: fichas de 7.6. La opción elegida se vuelve entera de su color | `fieldset` / `legend`, `label` por opción con su `input` nativo, nombres accesibles |
| Entrada: escala (≤ 11 valores) | Fila de teclas quietas de 56 × 56 px; la elegida en `primary` con tinta, hundida | Radios `sr-only`, etiquetas de extremos; el subrayado se quita (el relleno, el hundido y `aria-checked` bastan) |
| Entrada: escala (> 11) | `input type="range"` con `accent-color: var(--color-primary)` sobre un pozo; «Valor: N» en `numerals` | Textos «Elige un valor» / «Valor: N» |
| Entrada: texto libre | Área de texto como campo de 7.6; contador en `numerals` | Etiqueta = pregunta |
| Entrada: nube de palabras | Campos de 7.6, contador por campo | «Palabra N» |
| Entrada: pin | Plano sobre pozo con retícula en `line`; pin de 28 px `accent` con contorno `edge` (sin sombra difusa); al colocarlo hace `stamp`; «Enviar» pasa al tamaño grande como en las demás entradas | `role="application"` con el nombre de la pregunta, «Toca o arrastra para mover tu pin.» |
| Entrada: voto entre equipos | Una tecla por equipo con su color, tinta y la tecla del número; la elegida, hundida con ✓; la propia, deshabilitada con «Tu equipo» | `aria-pressed`, nombres `^Equipo N · …` |
| Entrada: enlace del equipo | Campos de 7.6; error en línea en `danger-fg` | Etiquetas «Enlace», «Nota (opcional)», `role="alert"` con su texto |
| «Enviar» (todas las entradas) | Componente compartido `SubmitBar`. En las entradas **sin teclado** (opción múltiple, quiz, escala, voto, pin) y mientras la persona **aún no ha respondido** es `sticky; bottom: 0` con fondo `canvas` y línea superior (las opciones pasan por debajo; comprobado a 360 × 640 con seis opciones); después de responder, y siempre en las entradas con teclado (texto, palabras, enlace), va en el flujo. Encima, cuando la actividad no admite cambios: «Solo puedes responder una vez.» | Botón «Enviar» presente y con el mismo estado deshabilitado que hoy |
| Enviando | Línea de estado + fila de estado de Geeky (a los 1.5 s piensa) | `<p role="status">Enviando…</p>` |
| Enviada / ya respondió | Bloque `success` con «✓» en disco de tinta, `drop-in` + `stamp`; la confirmación se trae a la vista (`scrollIntoView({ block: "nearest" })`); vibración corta; Geeky asiente | «Respuesta recibida» / «Ya respondiste»; «✓» sigue siendo el primer hijo `aria-hidden` del `role="status"` |
| Envío fallido | `ErrorBanner` `danger`; Geeky `failed` | |
| Actividad cerrada | Línea en `muted` 600; Geeky se ajusta los anteojos | «La actividad se cerró» |
| Resultados en el teléfono | Componentes de 7.6 a 16 px; barras que crecen | El componente `Results` de cada tipo |
| Veredicto del quiz | `phone-feedback.png`: cinta `success` «Quiz · respuesta revelada»; fila de estado (Geeky + frase); «¡Correcto!» a 60 px; si acertó, «+N» a 108 px en `accent-fg` con «puntos» (`activity.config.points`, que ya es público **[V]**); debajo las filas con letra, rótulo, «conteo · %», etiquetas «Correcta» y «Tu respuesta». Si falló: «La respuesta era …» a 28 px en `fg`, sin rojo en el titular | `<p role="status">` con «¡Correcto!» o «La respuesta era …» dentro de `QuizResults` |
| Tabla de puntos en el teléfono | **Nueva** (10.7) | — |
| Barra de reacciones, fila «Avisar al presentador», botón de aplauso, confeti | **Nuevos** (10.3–10.6) | — |
| Sesión terminada | Geeky héroe (`waving`, queda con `love`); tarjeta con el texto; dos bloques de escenografía | «La sesión terminó. ¡Gracias por participar!» |
| Tipo de actividad no soportado, «Aún no tienes equipo.» | Solo tokens | Textos |

### 11.2 Proyector

| Pantalla o estado | Qué cambia | Qué se conserva |
|---|---|---|
| «Cargando proyector…» | `GeekyStill` en caja `lg`, estático, sobre el texto (página clara) | `ProjectorLoading` como `HydrateFallback`, `<p role="status">` con su texto |
| Error de carga | Bloque `danger` + tecla «Reintentar»; sin Geeky | Textos, `errorElement` |
| Conectando | Geeky a pantalla completa (`tech-network`) sobre el texto. Igual en la sala de espera mientras no carga el documento de sesión (`ProjectorPage.tsx:100-102`): misma pantalla, mismo Geeky | `<p role="status">Conectando…</p>` en los dos casos |
| Sala de espera | `proj-lobby.png`. Columna izquierda: logo sobre el tablero; `<h1>` con el título de la presentación (112–128 px, 78 %, `text-wrap: balance`); «Entra en **host/join** con el código»; el código en teclas crema de 122 × 142 px (Atkinson 800, 104 px) que caen escalonadas; al pie, Geeky con su globo. Columna derecha: ficha del cronómetro arriba; QR de 516 px sobre una loseta **blanca, recta, con su zona de silencio**, con dos bloques detrás (uno `secondary` inclinado y un disco `primary`); «Apunta la cámara de tu teléfono» con un icono de cámara; «N conectados» a 76 px en `success-fg` con `tick` | `<main>` propio como último `main`, con el código y el conteo dentro; QR con `width` ≥ 320 y una sola imagen con alt «Código QR…»; «N conectado(s)» como un solo nodo de texto con `numerals`; sin `role="timer"` si no hay cronómetro |
| Sala de espera con cronómetro | Ficha arriba a la derecha: «Empezamos en» + cifra de 84 px (ya no flota en posición absoluta sobre el contenido: es el primer elemento de la columna derecha) | `Countdown size="lg" label="Empezamos en"` |
| En vivo: deck | Tablero con puntos en la banda izquierda; layouts de 7.5; carril de reacciones a la izquierda y hueco `stage` de Geeky a la derecha | `RevealDeck` intacto: estructura `.slides > section[data-slide-id][data-layout]`, `.slide-kicker` antes del `h2`, configuración bloqueada, ningún oyente |
| Franja «Equipos formados» | Tira `accent` con tinta que entra con `drop-in`; sale sin animación | Un solo `role="status"` con ese texto exacto y ningún otro nodo dentro; fuera del DOM a los 20 s |
| Ficha del reloj | Solo la pastilla del cronómetro (104 px de alto, cifra de 84 px) | `[data-clock-chip]`, arriba a la derecha, fuera del `<aside>` |
| Barra de unión | `surface` opaca con línea superior; código en Atkinson 800 `accent-fg`; pastilla «N respuestas» (`numerals`, `tick`); hueco `bar` de Geeky; QR de 96 px | Texto «Entra en … con el código», QR con `width="96"`, «N respuesta(s)» en un nodo |
| Panel de resultados, lateral | `proj-results.png`: tarjeta `surface` con borde `line`; título 48 px; filas con tecla de letra de 60 px, rótulo 38 px / 600, «conteo · %» a 60 px, pista de 40 px; «Más votada» a 30 px en `inverse`; entra con `rise` | `<aside aria-label="Resultados" data-variant="side">`, clases `max-h-full min-h-0 overflow-y-auto` y la de `clamp(…vw…)`, `<h2>` = pregunta; el deck se encoge, no se tapa |
| Panel de resultados, ancho | Igual, con desplazamiento a la izquierda por el carril si hay reacciones | `data-variant="wide"`, `--cloud-max` en línea |
| Dona, histograma, nube, plano de pines, lista de textos | Colores de la paleta nueva; contorno de la dona en `edge` (`stroke="var(--color-edge)"` en los `circle[data-outline]`; cambia una aserción, 15.1); el histograma solo cambia `NOW_COLOR` y `BEFORE_COLOR` y **conserva** sus clases `border-current/60`, `border-current/40` y `border-current` (`ScaleResults.test.tsx:88-93` no cambia); palabras de la nube con su tono (los 8 pasan como texto); pines en `accent` con contorno | Todos los ganchos de DOM de las pruebas salvo los de 15.1 |
| Galería de entregas | Tarjetas `surface-2` con la tecla del número del equipo; QR sobre blanco; «Sin entrega todavía» en `muted` (sin `opacity-60`) | Sin enlaces dentro; una fila para ≤ 4 equipos, cuatro columnas para 5–8 |
| Tabla de puntos | `proj-scoreboard.png`: panel ancho con el título del slide y Geeky en la cabecera. «Mejores puntajes»: 1.º en losa `accent` con tinta (nombre a 96 px, «N pts» a 56 px, ficha de puesto en tinta); 2.º y 3.º en filas `surface-2` con borde `line-strong`; 4.º y 5.º en filas con borde `line`; fichas de puesto **neutras** (`well` con cifra `fg`). «Promedio por equipo»: tecla de 64 px con el número en el color del equipo, nombre en `fg` a 35 px, barra del equipo sobre pozo, «N pts» a 44 px | Regiones «Mejores puntajes» y «Promedio por equipo»; `[data-bar]` con ancho en %, fondo `teamColor(i).bg` y clases `motion-safe:`; nombres con `truncate`; «N pts» en un nodo `numerals` |
| Tabla vacía | Texto en `muted`; Geeky mira alrededor | «Aún no hay puntos» |
| Sesión terminada | «Gracias» en Bricolage 800 al 78 % (`clamp(5rem, 14vw, 14rem)`), título de la presentación, logo, Geeky sobre la palabra, dos bloques de escenografía | «Gracias» entero en un `<h1>` |
| Sesión borrada, cuenta equivocada, otro fallo | Geeky a pantalla completa en los tres (`shrug`; reposo `curious`; `failed`); en el tercero, sobre el `ErrorBanner` `danger` + «Reintentar» | Textos |
| Carril de reacciones, medidor del Aplausómetro, confeti | **Nuevos** (10.3, 10.5, 10.6) | — |

### 11.3 Presentador (herramientas claras)

Referencia: `components-light.png`. Sin Geeky animado, sin escenografía, sin entradas animadas.

| Pantalla o estado | Qué cambia | Qué se conserva |
|---|---|---|
| «Cargando…», inicio de sesión con Google | Tokens; botón como tecla | Textos |
| Mis presentaciones, importación, mis sesiones | Tarjetas `surface` con borde `line`; aviso de validación como bloque con borde `danger`; «Presentación importada» como bloque `success` | Todos los textos, `role="alert"` / `role="status"`, el campo «Importar presentación (JSON)» |
| Panel: «Conectando…», «La sesión ya no existe», errores de carga y de comando | Solo tokens: `ErrorBanner` como bloque `danger`, «Reintentar» como tecla; sin Geeky | Textos, `role="status"`, `role="alert"` |
| Panel: cabecera | Pastilla de estado con tokens: «Sala de espera» (`surface-2`), «En vivo» (`success`), «Finalizada» (`inverse`) | Textos y botones |
| Tarjeta «Slide actual» | Sigue siendo una isla `.theme-dark` (lee los tokens del escenario): fondo `canvas`, cinta, título, cronómetro en pastilla | Región «Slide actual», «n de N», botones «Iniciar», «Anterior», «Siguiente», «Atajos: ← →» |
| «Notas privadas» | `surface-2` con borde `warning` | |
| Tarjeta de actividad | Teclas con jerarquía: la acción siguiente en `primary`, el resto quietas; casillas con `accent-color: var(--color-secondary)`. **Nuevo:** casilla «Reacciones en el proyector» junto a las otras dos | Textos de botones y casillas |
| Moderación | Filas en tarjetas `surface`; punto del equipo con contorno `edge` | Encabezados «Pendientes (n)», «Aprobados (n)», `details` «Ocultos (n)», botones |
| «Resultados (privados)», vista previa de la tabla | Paso profundo de la paleta sobre pozo claro; rellenos de equipo con contorno de 2 px | Regiones y textos |
| Lateral «Ritmo» | Pastillas «Vas atrasado» (`warning`) / «Vas adelantado» (`secondary`) | Textos |
| Lateral «Cronómetro» | Teclas quietas para los preajustes | «Iniciar m:ss», «1 min», «2 min», «5 min», «10 min», «Detener» |
| **Nuevo:** lateral «Momentos», debajo de «Cronómetro», solo con `status === "live"` | Botones «Aplausómetro 10 s», «Aplausómetro 20 s», «Terminar ahora», «Quitar medidor», «Celebrar» (10.1). Con `cheer !== null` muestra una línea de texto: «Quedan N s» mientras `cheerRunning` (misma fórmula que el teléfono, 10.5; con `useNow`), y «Aplausómetro en pantalla» cuando ya terminó; sin `cheer`, nada | — |
| **Nuevo:** lateral «Estado de la sala», solo con `status === "live"` | Tres conteos con su etiqueta y «Limpiar» (10.4) | — |
| Lateral «Slides» | El slide actual en `inverse` / `on-inverse`; el resto con `hover:bg-surface-2` | `navigation` «Slides», botones `^n\. título`, `aria-current="true"` |
| Lateral «Equipos» | Punto del color del equipo con contorno `edge` | Texto exacto de cada elemento («Equipo 1 · Jaguares: 1»): no se añade la tecla del número dentro del elemento |
| Lateral código | Código en Atkinson 800; QR; «Conectados (aprox.): N» en su componente hoja | Etiqueta «Código de la sesión», texto del conteo en un nodo |
| Reportes | Tokens; `Results` con el paso profundo | Textos y botones |

### 11.4 Compartido

| Pieza | Qué cambia | Qué se conserva |
|---|---|---|
| `Layout` | `bg-canvas`; marca de Geeky en la barra (no en `/s/*` ni `/present/*`); llama a `dismissSplash`; **sin transición de ruta** | `.theme-dark` en `/join` y `/s/*`, anchos, ausencia de barra en `/join` |
| `Button` | 7.6. `ghost` pasa a ser la tecla quieta. **Se elimina la propiedad `tone`**: ningún archivo de `src/` ni de `tests/` la pasa **[V]**, con tokens que ya cambian bajo `.theme-dark` no haría nada, y el repo no admite propiedades muertas (`Countdown.test.tsx:70-78`) | `variant` (`primary`, `secondary`, `ghost`), `size` (`md`, `lg`), `className` y los atributos nativos; sin propiedades nuevas |
| `Card` | `surface`, borde `line`, sin caída | Sin propiedad `tone` (la prueba la prohíbe) |
| `ErrorBanner` | Bloque `danger` con tokens del contexto | `role="alert"`, mensaje |
| `Countdown` | 8.4 | Sin propiedad `totalSec`; `role="timer"`, `data-state`, `aria-label` «Tiempo restante: …», texto exacto de la hora y «¡Tiempo!» |
| `QrCode` | Loseta blanca con radio y contorno `edge`; mientras llega la imagen, un cuadro `surface-2` del mismo tamaño (sin salto) | `<img>` con su alt y `width` |
| 404, «Próximamente» | Tokens | Textos |

### 11.5 Textos que cambian

**Ninguno de los textos que hoy se comprueban cambia.** No se cambia «Enviar» ni «Respuesta recibida».

### 11.6 Textos nuevos

Teléfono: «Conectado», «Tu equipo» (rótulo de la tarjeta de la sala de espera y etiqueta en la tabla), «Mientras tanto, toca a Geeky.», «Solo puedes responder una vez.», «Quiz · N puntos», «Quiz · respuesta revelada», «+N» y «puntos», «Tu respuesta», «Avisar al presentador», «Tengo una pregunta», «Me perdí», «Listo», «Enviar reacción: Aplauso / Me encanta / Me da risa / Me sorprende / Buenísimo» (nombres accesibles), «Reacciones» (nombre de la barra), «Aplaudir» (nombre accesible), «¡Aplaude!», «Quedan N s», «Saludar a Geeky» (nombre accesible), y las 122 frases del Anexo B.
Proyector: «Apunta la cámara de tu teléfono», «Aplausómetro», «Quedan N s», «Ronda terminada», «Pico de esta ronda: N».
Panel: «Reacciones en el proyector», «Momentos», «Aplausómetro 10 s», «Aplausómetro 20 s», «Terminar ahora», «Quitar medidor», «Aplausómetro en pantalla», «Celebrar», «Estado de la sala», «Limpiar».
General: «Esto está tardando. Revisa tu conexión y recarga la página.», «Geek Slides necesita JavaScript para funcionar.», «Algo salió mal.», «Recargar».

Antes de fijarlos, todos pasan por el guion de choques con localizadores (9.7); si alguno choca en modo estricto de Playwright, se cambia el texto nuevo, no la prueba.

## 12. Contenido: deck y guía del facilitador

### 12.1 `presentaciones/ia-en-tus-manos.json`

Se añade `geeky` a 19 de los 52 slides (se reimporta como versión nueva). Ninguna frase habla de datos de la charla ni repite un localizador de las pruebas, ni repite lo que dice el slide. Tras la revisión final (Anexo E) cambian también el contenido y las notas: `equipos` ya no lleva Geeky, cuatro frases son nuevas (`como-participar`, `seccion-prompt`, `pausa`, `seccion-reto`), los textos de Wi-Fi, reconocimientos y kit se ven sin marcadores (`[POR DEFINIR]` solo queda en las notas), `quiz-seguridad` tiene un cuerpo nuevo, y las notas de 8 slides ganan los «Momentos» y los textos de Wi-Fi, kit y reconocimientos, para que coincidan con la guía.

| Slide (`id`) | `action` | `say` |
|---|---|---|
| `portada` | `greet` | «Hola. Soy Geeky y hoy los acompaño.» |
| `como-participar` | `point` | «A mí también me vas a ver en tu pantalla.» |
| `seccion-ia` | `thinking` | «Empecemos por lo básico.» |
| `ia-en-simple` | `idea` | — |
| `reglas` | `nod` | «Son pocas y se cumplen fácil.» |
| `seccion-quickdraw` | `writing` | «A dibujar se ha dicho.» |
| `quickdraw-idea` | `idea` | — |
| `seccion-prompt` | `gg-mentor` | «Yo aprendí a preguntar a fuerza de intentos.» |
| `prompt-plantilla` | `tech-blueprint` | — |
| `seccion-verificar` | `searching` | «Antes de creer, miremos de cerca.» |
| `caso-revelacion` | `surprised` | «Yo también me la creí.» |
| `pausa` | `yawn` | «Me tomo un respiro con ustedes.» |
| `seccion-reto` | `tech-build` | «Yo pongo las herramientas; las ideas son suyas.» |
| `trabajo-investigar` | `tech-focus` | — |
| `entrega` | `tech-deploy` | «Hora de entregar.» |
| `pitches` | `listen` | «Soy todo oídos.» |
| `reconocimientos` | `gg-certificate` | — |
| `kit` | `point` | «Esto se lo llevan a casa.» |
| `cierre` | `love` | «Fue un gusto. Hasta la próxima.» |

`tests/unit/shared/charla.test.ts` añade: el deck sigue pasando `parsePresentation`; cada `say` tiene como mucho 90 unidades; no hay dos slides consecutivos con `geeky` cuyas acciones sean ambas de bucle. `examples/presentacion-demo.json` gana `"geeky": { "action": "waving", "say": "Hola. Qué bueno verlos." }` en `slide-01` («Bienvenida», el único sin actividad **[V]**), para el e2e (15.5); nada más cambia en ese archivo, que también usan `flujo.spec.ts` y `entrega2.spec.ts`.

### 12.2 `docs/charla/guia-del-facilitador.md`

| Sección de la guía | Añadido |
|---|---|
| 1. Qué hace la app | Geeky acompaña en teléfono y proyector; reacciones, estado rápido, Aplausómetro y «Celebrar» |
| 2. Las tres pantallas | Teléfono: barra de reacciones (no aparece mientras se responde) y «Avisar al presentador». Proyector: carril de reacciones a la izquierda y Geeky a la derecha o en la barra. Panel: «Momentos», «Estado de la sala», casilla «Reacciones en el proyector» |
| 3. Lista de preparación | Desplegar en el orden de la sección 16 y reimportar el deck. En la máquina del proyector: abrir una sesión de prueba, mandar las cinco reacciones desde un teléfono y comprobar que **salen en color**; lanzar un Aplausómetro de 10 s; pulsar «Celebrar». Ensayar con la sala iluminada como estará |
| 4. Agenda minuto a minuto | Min 140 (`pitches`), por cada equipo: «Iniciar 1:00» → al terminar, «Aplausómetro 10 s» → comentar el pico («cuánto ruido hicimos», **no** es un puntaje ni decide nada; decide el jurado) → «Quitar medidor» → siguiente equipo. Min 160 (`puntos`): Geeky celebra solo al aparecer la tabla. Min 161 (`reconocimientos`): «Celebrar» al anunciar cada reconocimiento. Min 179 (`cierre`): «Celebrar» una vez. En bloques de trabajo (min 90 y 115): mirar «Estado de la sala» cada pocos minutos; «Listo» indica quién terminó, «Me perdí» a quién acercarse |
| 5. Moderación | Las reacciones no llevan texto y no se moderan; si distraen, se apagan con la casilla. El estado rápido solo lo ve el presentador, como conteo |
| 8. Contingencias | Geeky no se mueve (el chunk no cargó o el equipo pide menos movimiento): sigue quieto y todo funciona. Reacciones que no llegan: revisar la casilla y la red; no afectan a nada más. El medidor tapa texto del slide: «Quitar medidor». Alguien satura el medidor o el carril con muchas cuentas: apagar reacciones; el medidor no es un voto |
| Por definir | Se quita lo que esta entrega resuelve (logo y colores de GuateGeeks) |

## 13. Accesibilidad

- **Contraste:** sección 7.4 y Anexo A; prueba `themeContrast.test.ts`. Texto ≥ 4.5:1, gráficos, bordes de control y foco ≥ 3:1, en los dos contextos.
- **Color nunca solo:** equipo = número + nombre; opción = letra + rótulo; elegida = relleno + hundido + ✓ + `aria-checked`; correcta = ✓ + «Correcta»; incorrecta = ✕; cronómetro = franjas + texto; estado rápido = `aria-pressed` + relleno; pico del medidor = celda marcada + número.
- **Objetivos táctiles:** teclas 60 y 48 px; opciones ≥ 66 px; reacciones 56 × 48 px con 12 px de separación; estado rápido ≥ 48 px; botón de aplauso ≥ 260 px; Geeky tocable 176 px. Ninguno bajo 44 px (la maqueta lo comprueba por guion).
- **Foco visible:** contorno real (7.8), también con colores forzados. Orden de foco = orden del DOM; la barra de reacciones va al final.
- **Movimiento:** `prefers-reduced-motion` deja todo quieto o instantáneo, también lo de JavaScript (8.3). Ningún movimiento automático dura más de 5 s (9.5); el ambiente de la sala de espera son gestos cortos durante 60 s como mucho. Nada parpadea más de tres veces por segundo.
- **Lectores de pantalla:** Geeky, bloques, confeti, carril, mecha y capa de confeti son `aria-hidden`. Las frases de Geeky no se anuncian (el texto de estado vecino ya lo dice), salvo la respuesta a un toque. La página del teléfono sigue siendo una región `aria-live="polite"`; cabecera y cronómetro siguen en `aria-live="off"`. El medidor es `role="meter"` con nombre. Las reacciones tienen nombre en texto; el emoji es `aria-hidden`. El splash no es `aria-hidden` entero: su aviso de texto sí se lee.
- **Semántica que se conserva:** `fieldset` / `legend` y entradas nativas en las opciones; un solo `role="timer"` y un solo `role="status"` donde hoy se exige; `role="alert"` en errores.
- **Región viva del teléfono:** todo bloque nuevo que cambia solo o que aparece y desaparece sin que la persona lo pida lleva `aria-live="off"`: barra «Reacciones», grupo «Avisar al presentador», tarjeta del aplauso («Quedan N s») y tarjeta de la tabla de puntos. Los globos de Geeky ya son `aria-hidden`.
- **Teclado:** Geeky tocable responde a Enter y Espacio; estado rápido y reacciones son `<button>`; nada nuevo depende del puntero.
- **Vibración:** opcional, nunca el único aviso, apagada con movimiento reducido.
- **Texto:** mínimo 14 px en el teléfono (etiquetas) y 28 px en el proyector; cuerpo a 17 px; `text-wrap: balance` en titulares; nada en mayúsculas sostenidas salvo «TU EQUIPO» del voto, que ya existe.

## 14. Presupuesto de rendimiento

| Pieza | Límite | Medido o estimado |
|---|---|---|
| Chunk diferido de Geeky Live, gzip | ≤ 46 KB | 40.6 KB **[V, esbuild; el build usa Rolldown]** |
| Crecimiento del chunk de entrada atribuible a Geeky (envoltorio, SVG estático, controlador, director, frases), gzip | ≤ 13 KB | 10.8 KB **[V]** (+2.7 % sobre los 398 KB actuales) |
| `index.html` (SVG del splash, logo, CSS) | ≤ 20 KB sin comprimir | ≈ 17 KB: 9 154 B del SVG de Geeky + 6 018 B del logo **[V]** + ≈ 2 KB de CSS y marcado (el límite anterior de 16 KB quedaba por debajo de la propia estimación) |
| Fuente: eje de ancho de Bricolage (latín) | +37 KB respecto a hoy | 78 156 B frente a 41 344 B **[V]** |
| Resto de la entrega (tokens, interactividad, movimiento), gzip | ≤ 12 KB en el chunk de entrada; lo exclusivo del proyector (carril, medidor) va en el chunk de `ProjectorPage` | **[I]** |
| three.js, asistente de Geeky | 0 bytes: ningún chunk contiene `precision highp float` ni `What would you like to do` | **[V]** |

Una comprobación sobre `dist/` tras `npm run build` hace cumplir el presupuesto: **`tests/build/bundle-budget.mjs`**, guion de Node sin dependencias, expuesto como `"check:bundle": "node tests/build/bundle-budget.mjs"` en `package.json` (no forma parte de `test:unit`: necesita un build). Lee `dist/index.html`, toma como **entrada** el `.js` de su `<script type="module">` y como **chunk de Live** el único `.js` de `dist/assets` que contiene `geeky-live-` (el prefijo de ids del renderizador), mide con `zlib.gzipSync` y falla si: no hay exactamente un chunk de Live o pesa más de 46 000 B; la entrada contiene `geeky-live-`; la entrada pesa más de **424 000 B** (398 794 B de hoy **[V, `dist/` actual]** + 13 000 de Geeky + 12 000 del resto: las filas 2 y 5 no se pueden separar midiendo, así que se comprueba su suma); algún `.js` contiene `precision highp float` o `What would you like to do`; o `dist/index.html` pesa más de 20 000 B.

Reglas de CPU y pintado:

1. **En reposo Geeky no cuesta nada:** actor en pausa, 0 fotogramas, 0 temporizadores en la librería **[V]**; el envoltorio tiene como mucho un `setTimeout` pendiente (ambiente) y observadores pasivos.
2. **Un actor vivo por página** (prueba por pantalla y aviso de desarrollo).
3. **Despierto solo dentro de una señal:** 1.1–5 s más ≈ 0.7 s de asentado. En una sesión de 180 minutos, del orden de 5 minutos despierto en un teléfono.
4. **No visible = no corre** (fuera de pantalla, pestaña oculta, teléfono bloqueado).
5. **Sin seguimiento del puntero** ni `getScreenCTM()`.
6. **Tasa de fotogramas:** la librería dibuja en cada fotograma sin tope **[V]**. Puerta en `tests/e2e/geeky-motion.spec.ts`: con `Emulation.setCPUThrottlingRate { rate: 6 }` por CDP, reproducir `celebrate` a `xl` y `review` a `sm`, muestrear los intervalos de `requestAnimationFrame` y fallar si el percentil 95 pasa de 33 ms o un fotograma de 100 ms. Si falla, plan B: conducir `GeekyBrain.update` y `SvgRenderer.render` a 30 fps desde `@guategeeks/geeky/brain` y `/svg`.
7. **Sin desenfoques, filtros, `backdrop-filter`, grano ni sombras difusas** en ninguna parte. Solo se animan `transform`, `opacity`, `background-color` y el `width` de las barras.
8. **Como mucho** 24 discos de reacción y 48 piezas de confeti a la vez; ambos se quitan por temporizador.
9. **Sin trabajo de layout:** cajas de Geeky de tamaño fijo, huecos de globo reservados, el carril reservado mientras las reacciones están encendidas.
10. **Oyentes del anfitrión con freno:** conteos de presencia y de estado rápido confirman al estado de React como mucho cada 500 ms y en componentes hoja; el medidor repinta a 10 Hz fijos.
11. Sin `modulepreload` ni service worker: precargar Geeky pondría 40 KB por delante de la entrada en el Wi-Fi de la sede. En el teléfono el chunk se pide con el primer Geeky visible (normalmente `/join`); en el proyector, al montar `ProjectorPage`; en las herramientas, nunca.

## 15. Pruebas

Las pruebas pueden cambiar cuando el diseño lo exige, pero **los textos exactos que hoy se comprueban se conservan** (D10). jsdom no tiene `IntersectionObserver`, `ResizeObserver`, `matchMedia` ni `Element.animate`: el diseño lo absorbe (sin observador no hay Live; sin `matchMedia`, «movimiento permitido»; sin `animate`, no se anima), así que **no hace falta ningún `setupFiles` ni simulación global** y las pruebas de pantalla existentes siguen corriendo con un Geeky estático en el DOM. El Geeky estático necesita que `import raw from "@guategeeks/geeky/assets/static/Geeky.svg?raw"` funcione bajo Vitest **[I]**; si no, se añade a `vitest.config.ts` un alias de esa ruta a `tests/unit/fixtures/geeky-still.ts`, cuyo SVG debe tener exactamente un `<svg>` y contener `#34314f` (si no, `prepareGeekySvg` lanza en todas las pruebas de pantalla). Las pruebas de pantalla comprueban a Geeky por atributos (`[data-geeky]`, `data-action`) y que el texto del globo **pertenece** a las frases del momento, nunca una frase exacta (la variante depende de un desfase al azar por dispositivo).

Lo que sí hace falta en las tres pruebas de página, porque los módulos nuevos importan `rtdb` de `src/lib/firebase` (que inicializa Firebase al importarse): `vi.mock` de `src/lib/serverClock` (`serverNow: () => Date.now()`, `isServerClockSettled: () => true`, `isRealtimeConnected: () => true`, `startServerClock: () => undefined`) y además, en `ParticipantPage.test.tsx`, de `src/features/participant/reactions`, `quickStatus` y `claps`; en `ProjectorPage.test.tsx`, de `src/features/projector/useReactionStream` y `useCheerMeter`; en `ControlPage.test.tsx`, de `src/features/presenter/useQuickStatusCounts` y de `firebase/database` (`ref`, `remove`) para «Limpiar» y la limpieza final. `usePresenceCount` ya está simulado en las dos últimas y su ruta no cambia.

### 15.1 Aserciones existentes que cambian, y por qué

| Prueba | Hoy comprueba | Pasa a comprobar | Motivo |
|---|---|---|---|
| `Countdown.test.tsx:53-67` (única prueba con clases del reloj **[V]**; `ParticipantPage.test.tsx` y `ProjectorPage.test.tsx` solo comprueban texto, `data-state` y `[data-clock-chip]`, y no cambian) | `warn`: `text-amber-800`, `dark-ctx:text-accent`; `danger`: `text-red-700`, `dark-ctx:text-danger` | `warn`: `bg-warning`, `text-on-warning`; `danger`: `bg-danger`, `text-on-danger`, `motion-safe:animate-pop`; `done`: `text-danger-fg`. El estado `ok` (`text-ink`, `dark-ctx:text-fg`) **no cambia** | El cronómetro pinta su estado con tokens (8.4); se elimina el pulso infinito |
| `ResultsBars.test.tsx:56-71`, `Quiz.test.tsx:70-80`, `TeamVote.test.tsx:92-98` | `[data-track]` con `bg-current/10`, `border-current/60` (solo `ResultsBars`), `h-[0.75em]`; `[data-bar]` de `ResultsBars` con `border-current`; barras de quiz `bg-primary` / `bg-current/40` | `[data-track]` con `bg-well`, `h-[1em]`, `p-[0.12em]` (en las tres); `[data-bar]` de `ResultsBars` con `rounded-full` y sin `border-current`; quiz: `bg-success` / `bg-line-strong`. Siguen: `[data-track]` y `[data-bar]` en el DOM (la barra de `TeamVoteResults`, que hoy no lo lleva **[V]**, gana `data-bar` para el crecimiento inicial de 8.2; ninguna prueba depende de su ausencia), ancho en % y color de serie en `style`, `motion-safe:transition-[width]`, y las aserciones `not.toMatch(/slate\|indigo/)` | La pista es un pozo; la paleta de dos pasos ya no necesita contorno; el quiz usa colores de estado |
| `Scoreboard.test.tsx:38-55` | `[data-bar]` con `border-current` y su padre con `border-current` | `[data-bar]` con `border-edge`; su padre (la pista) con `bg-well`. El resto de esa prueba no cambia (ancho en %, `backgroundColor` = `teamColor(i).bg`), ni `:80-85` (clases de movimiento, 8.2) | Contorno de los rellenos de equipo con una sola clase para los dos contextos (7.3) |
| `Donut.test.tsx:32-37` | `svg circle[data-outline][stroke='currentColor']` (2) | `svg circle[data-outline][stroke='var(--color-edge)']` (2) | Contorno de la dona en `edge` (11.2). El anillo de fondo y la muestra de la leyenda siguen en `currentColor` |
| `useOwnMember.test.tsx:28-49` | `toEqual({ teamId, alias })` | Los mismos objetos con `loaded`: `false` en `:28`, `:35`, `:43` y `:49` (antes de la primera instantánea, tras un error, sin uid y al cambiar de uid) y `true` en `:31`, `:33` y `:46` | `useOwnMember` gana `loaded` (9.8). El simulacro de `ParticipantPage.test.tsx:28` sigue devolviendo `{ teamId, alias }`: `loaded` ausente vale como falso y solo apaga `ownTeamAssigned` |
| `WordCloud.test.tsx` | `TEXT_ON_DARK_PALETTE.length === 7` | `=== 8` | Los ocho tonos del escenario pasan 4.5:1 como texto. El `className` exacto `dark-ctx:text-(--word-color)` no cambia |
| `themeTokens.test.tsx` | `focus-visible:ring-secondary` (enlace de inicio, campo de importación); en la etiqueta del quiz `has-[:checked]:border-secondary` y `has-[:focus-visible]:ring-secondary` | `focus-visible:focus-ring`; `has-[:checked]:bg-(--option-color)` y `has-[:focus-visible]:focus-ring`. Siguen `bg-primary`, `text-ink` y «ninguna clase con `indigo`» | Foco como contorno real; la opción elegida se rellena de su color |
| `presence.test.ts` | Simula `push` | Simula `child` y comprueba una clave de dos caracteres hexadecimales | Claves de presencia acotadas (10.9) |
| `session.test.ts:116, :120-125` | `slide` sin `geeky` | `geeky: null` en los dos objetos esperados | Campo nuevo en el estado público |
| `ParticipantPage.test.tsx:38-58`, `ProjectorPage.test.tsx:54` (literal `base`), `ControlPage.test.tsx:83-103`, `usePublicState.test.ts:21-41` | Fixtures tipadas `PublicState` | Añadir `reactionsEnabled: true, cheer: null, effect: null` (y `geeky: null` en los `slide` literales de `ParticipantPage.test.tsx:135,168,177,275` y `ProjectorPage.test.tsx:334`) | El typecheck exige los campos obligatorios |
| «estado público antiguo» (`ParticipantPage.test.tsx:186-191`, `ProjectorPage.test.tsx:224-225`) | Borra las llaves de la Entrega 3 | Borra también `reactionsEnabled`, `cheer`, `effect` | Que sigan probando que un documento viejo se dibuja |
| Aserciones de `disabled:opacity-50` o de clases `slate-*` / `bg-white` | **No hay ninguna positiva** **[V, búsqueda en `tests/`]**: solo existen las negativas `not.toMatch(/slate\|indigo/)` (`ResultsBars`, `Quiz`) y `not.toMatch(/bg-white\|slate/)` (`TextList`) | Sin cambio | La migración a tokens no toca más aserciones que las de esta tabla |

No cambian, y deben seguir pasando tal cual: todos los contratos T1–T22 no citados arriba (sin `<img>`; un `role="img"` en barras y dona; un `role="status"` con texto exacto en el proyector en vivo, fuera del DOM a los 20.5 s; `role="timer"` con la hora exacta, dentro de `[data-clock-chip]`; contadores en un nodo de texto con `numerals`; titulares enteros; «✓» y «↗» como primer hijo `aria-hidden`; «Entraste como Ana»; contrato del `<aside>` de resultados; nube, dona e histograma; `teamColor` con 8 fondos distintos, cíclico y tinta ≥ 4.5:1; tabla de puntos; rutas; contrato de Reveal; etiquetas de formularios; textos y roles del presentador), `ControlPage.test.tsx:171-178` (todo control deshabilitado con `pending`) y `:335-343` (botones activos en la sala de espera), `ScaleResults.test.tsx:88-93` (bordes `currentColor` del histograma), `ScaleInput.test.tsx:24` y `Quiz.test.tsx:21-29` (el `<label>` solo contiene el rótulo, 7.6), `presence` en `tests/rules/database.rules.test.ts` (sus claves `c1` ya son dos hexadecimales **[V]**) y `projectorRoute.test.tsx` (la ruta raíz gana `errorElement`; la del proyector conserva los suyos).

### 15.2 Pruebas unitarias nuevas

| Archivo | Comprueba |
|---|---|
| `tests/unit/web/themeContrast.test.ts` | Lee `src/styles/theme.css` (bloques `@theme` y `.theme-dark`), `teamColors.ts` y la paleta, y recalcula los pares del Anexo A: 0 fallos. Además recorre `src/**/*.{ts,tsx,css}` y falla si encuentra: un color hex (`/#[0-9a-fA-F]{3,8}\b/`) fuera de `src/styles/theme.css`, `src/lib/teamColors.ts`, `src/components/geeky/prepareGeekySvg.ts` (lleva `#34314f`, el color que sustituye), `src/build/geekySplash.ts` y `src/assets/**` (las máscaras de `projector.css` pasan de `#000` a `black` **[V, hoy usan `#000`]**); una clase `/\b(?:slate\|amber\|red\|emerald\|violet\|indigo)-\d{2,3}\b/`; `bg-white` o `ring-white` fuera de `QrCode.tsx`; o una duración suelta `/\b(?:duration\|delay)-\d+\b/` (se escribe `duration-(--duration-*)`; objetivo 3) |
| `tests/unit/web/Geeky.test.tsx` (jsdom; simula `loadGeekyLive`, `IntersectionObserver` y `matchMedia`; el actor falso devuelve de `play` una promesa que nunca se resuelve) | Antes de verse: sin actor, SVG estático `aria-hidden`, sin `<img>`. Tras verse: un actor con las opciones de 9.4 y `data-live`. StrictMode: un actor; desmontar llama a `destroy` una vez. Desmontar antes de resolverse el import: ningún actor. Señal previa al chunk: se reproduce si está fresca, se omite si pasó su `ttlMs`, y se **borra** si llegó un `idle` con otro `playKey`. Decorativo por defecto; `label` → `role="img"`; `interactive` → `role="button"`, nombre «Saludar a Geeky», Enter llama a `onPoke`, toda la caja responde. Un error tras `createGeekyLive` destruye el actor. Globo: `aria-hidden`; con `announce` dentro de un `aria-live` no lleva rol y fuera lleva `role="status"`; corte a 90 con «…»; **el globo de `responseAcceptedEditable` sigue visible a los 1 600 ms** y su nodo desaparece a `balloonMs + 240` ms |
| `geekyController.test.ts` (actor falso, reloj inyectado) | Reposo = `pause` y `setReducedMotion(true)`; despertar = `setReducedMotion(false)`, `resume`, `play`. Acción única: reposo 600 ms tras `end`; sin `end`, a `duración + 1 500`. Bucle: `stop` exactamente a los 5 000 ms. `setSpeed(1.2)` para `gg-mentor` y vuelta a 1. Señal vieja no suena. Oculto: acción única descartada; bucle retomado solo con ≥ 1 s de tope restante. Reducido: nunca `resume`; reposo a los 2 400 ms; `jumping` va directo al reposo. Ambiente: parpadeos y gestos dentro de 60 s, cero temporizadores después. `poke()` despierta 700 ms. `dispose`: limpio e idempotente |
| `geekyDirector.test.ts` | Presentador: `null` para todo evento. Toda acción es llave de `GEEKY_ACTIONS` y toda frase existe. Ninguna fila del teléfono usa una acción `min: "lg"`. Con `controlsNearby`, ninguna señal usa `celebrate`, `jumping`, `love` ni `idea`. `sessionStarted` con `slideHasGeeky` no da señal en el proyector. Instantánea de las dos tablas |
| `geekyCueQueue.test.ts` | 40 llegadas en 2 s → una señal. Enfriamiento por clave. Mayor prioridad interrumpe; igual espera; prioridad 0 se descarta; misma clave se funde. La que espera empieza en `tick` si está fresca. **Tras `tick` en `until`, `said` sigue puesto; tras `scope` a otra pantalla es `null`.** `connecting` a 0 ms + cambio a `lobby` y `lobbyEntered` a 600 ms → la actual es `lobbyEntered` a 600 ms. `connectionRestored` 1.2 s después de `connectionLost` la cancela. `seq` sube al cancelar y no al terminar. Toques: cinco cada 300 ms → `dizzy` suena; toques aislados alternan `giggle`, `nod`, `surprised`. `tick` con `now < until` no deja la señal colgada |
| `geekyRoomEvents.test.ts` | `prev === null` → `[]`. Sala de espera → vivo con quiz abierto → `slideChanged, sessionStarted`. Publicar un quiz con respuesta propia → `activityClosed, resultsPublished, quizVerdict`. Respuesta propia que llega con resultados ya visibles → `[]`. **Recarga con equipos ya formados, en los dos órdenes de llegada → sin `ownTeamAssigned`**; asignación real → sí. `connectionLost` / `connectionRestored`. `cheerEnded` no sale si el slide cambió en el mismo `diff`. En el teléfono `slideChanged.geeky` es siempre `null` |
| `geekyLines.test.ts` | Reglas de 9.7, incluido el barrido de `tests/e2e` y `tests/unit/web`, aplicado también a los textos nuevos de 11.6 |
| `prepareGeekySvg.test.ts`, `geekySplash.test.ts` | Sobre el archivo real del paquete: un `<svg>`, `aria-hidden`, sin rol, sin `#34314f`, ids prefijados, `viewBox` para `zoom` 1, 1.3 y `tight`; lanza con `<script>`, con dos `<svg>` y sin el color de la montura. El plugin sustituye los tres marcadores, toma los valores del bloque `.theme-dark` y lanza si falta un marcador, un token o un formato |
| `geekyActions.test.ts` (node, motor real) y `geekyActions.dom.test.ts` (jsdom, actor real una vez) | Contrato con el paquete: cada id de `GEEKY_ACTIONS` existe en `ACTIONS` con la misma duración y bucle y sin `hold`; cada id de `GEEKY_SLIDE_ACTIONS` está en ambos; cada `GeekyMood` está en `EXPRESSIONS`; versión `1.2.x`. Con las opciones del envoltorio: un `<svg aria-hidden>`, algún `fill="currentColor"`, ningún `#34314f`, anfitrión vacío tras `destroy()` |
| `useClockMoments.test.tsx`, `useDeckGutter.test.tsx`, `geekySlot.test.ts` | Guarda de 1 500 ms y de `document.hidden`. Histéresis 152 / 136 y `meter: true` → `bar` |
| `prepareLogoSvg.test.ts`, `splash.test.ts` | Sobre el archivo real del logo: sin `<?xml`, un `<svg` con `role="img"`, `aria-label="GuateGeeks"`, `width="100%"`, mismo `viewBox`, sin `id="Layer_2"`, mismos colores; lanza con `<script>`. `dismissSplash`: sin `#splash` no hace nada; con él lo quita; llamarla dos veces no falla; `instant` lo quita en la misma tarea |
| `motion.test.ts`, `haptics.test.ts`, `TimerFuse.test.tsx` | Guardas sin `matchMedia`, sin `animate`, sin `vibrate`. La mecha es `aria-hidden`, no está dentro de `role="timer"` y no se dibuja sin total |
| `serverClock.test.ts`, `roomFeatures.test.ts`, `useCheerRunning.test.tsx`, `roomEffects.test.ts`, `useRoomEffect.test.tsx` | Dos oyentes una sola vez; desfase nulo → no asentado; asentado con desfase o a los 3 s. Predicados con campos ausentes. `useCheerRunning`: falso sin `cheer` y sin temporizadores; verdadero hasta `endsAtMs` y falso después con un solo `setTimeout`; falso mientras el reloj no está asentado. Los casos de la tabla de 10.6; dentro de StrictMode un disparo; otro `sessionId` reinicia `seen` |
| `cheerMeter.test.ts`, `useCheerMeter.test.tsx` | Vacío 0; sala llena 100; media sala 50; una cuenta al máximo 3; suelo de 4; nunca más de 100. **Hijos entregados antes del primer `value` no cuentan; cambiar `endsAtMs` no vuelve a suscribir y deja el pico igual; audiencia 0 al montar y 40 después → usa 40; no hay pico antes de conocer la audiencia.** Pico restaurado de `sessionStorage` |
| `reactions.test.ts`, `claps.test.ts`, `quickStatus.test.tsx`, `useReactionStream.test.tsx`, `useQuickStatusCounts.test.tsx`, `quickStatusCounts.test.ts` | Crear un emisor arranca el reloj; forma exacta de cada escritura; ritmo del cliente; nada sin conexión; antigüedad, cubo por uid, tope global y pestaña oculta en el flujo de reacciones; conteos solo del `(h, v)` actual, tres llaves, freno de 500 ms; «Limpiar» borra `status` |
| `ParticipantPage.test.tsx`, `ProjectorPage.test.tsx`, `ControlPage.test.tsx` (se amplían; simulan `serverClock` y los ganchos nuevos) | Un `[data-geeky]` por pantalla con el `data-action` esperado y ninguno mientras se responde; barra de reacciones solo cuando toca; estado rápido solo en vivo y reiniciado al cambiar `(h, v)`; botón de aplauso solo con la ronda en curso y presente en el primer render si ya corría; confeti al llegar `effect` con la página abierta y no al cargar con él; tabla en el teléfono con una sola fila `data-own`; proyector no suscrito a reacciones en espera, apagadas o al terminar, y nunca a `status`; cada control del panel envía exactamente su comando y respeta la tabla de 10.1 |
| `Scoreboard.test.tsx`, `PresentationsPage.test.tsx` (se amplían) | `ownTeamId` marca una fila o ninguna. Un deck con `geeky` pasa la validación del cliente; una acción desconocida muestra el problema y no sube nada |
| `tests/unit/shared/session.test.ts`, `presentation.test.ts`, `live.test.ts` (nuevo), `charla.test.ts` | Máquina de estados de los cinco comandos (incluido `stopCheer` vencido sin cambio, `cheer` limpiado por `navigate`, `openActivity` y `end`, `effect` conservado); `geeky` ausente, solo `action`, `say` de 90 y 91, acción desconocida, `say` en blanco o con salto, llave de más, los 38 ids; **guarda de deriva** entre constantes y `database.rules.json` (`+ 700 <= now`, `+ 1000 <= now`, `+ 300 <= now`, `<= 4`, `<= 8`) y `REACTIONS.length === REACTION_COUNT`; lo de 12.1 |

### 15.3 Reglas de RTDB (`tests/rules/database.rules.test.ts`, emulador) — **se ejecutan antes de construir clientes**

Cada prueba usa su propio uid. Reacciones: escritura válida pasa; segunda inmediata falla; a los 800 ms pasa; borrar el nodo propio falla y no reinicia el límite; escribir solo una hoja o una actualización parcial falla; multirruta desde la raíz pasa una vez y falla repetida; sellos del cliente (`Date.now()`, 0, futuro, cadena) fallan; `e` de −1, 5, 1.5, `"0"` o ausente falla; llave de más falla; nodo ajeno, no miembro, anfitrión, sin sesión y miembro de otra sesión fallan; un miembro no puede escribir el padre; el anfitrión lee y el miembro no; escribir solo `at` no crea un nodo incompleto. Estado rápido: lo mismo, más los cuatro valores de `s` y ninguno más, `h` / `v` fuera de 0..199, el anfitrión borra `status` entero pero no escribe valores ni borra un solo hijo, un miembro no lo borra, tras el borrado el miembro escribe sin esperar, el miembro lee solo su nodo. Aplausos: `n` de 0, 9, 1.5 y `c` de 0, −1, 1.5, 1 000 000 001 fallan; separación de 300 ms.

Ataques que deciden el diseño (los dos primeros se corren además contra las reglas **sin** las cláusulas de prioridad y de tipos, para saber si eran necesarias):

| Id | Prueba | Se espera |
|---|---|---|
| X1 | `setWithPriority(nodo, valor, "x")`; una hoja como `{ ".value": 0, ".priority": "x" }`; `setPriority` tras una escritura válida y la espera. En las tres rutas | todo falla |
| X2 | Tras la espera: actualización desde la raíz con `…/e/x: 1` y `…/at: serverTimestamp()`; `set(nodo, { e: { x: 1 }, at })`; `set(…/at/x, 1)` | todo falla y el nodo sigue siendo `{ e, at }` con números |
| X3 | `update(nodo, { e: null, at: serverTimestamp() })` | falla |
| X4 | Una actualización desde la raíz que escribe los tres nodos propios | pasa (tres nodos por petición es el techo previsto) |
| X5 | Nodo propio y nodo ajeno en la misma actualización | falla y el propio no cambia |
| X6 | `e: increment(1)` sobre `e: 4`; `at: increment(1)` | fallan |
| X7 | El anfitrión borra `status/alice` existiendo `status/bob`; el anfitrión escribe `reactions/alice` y `claps/alice`; lectura y escritura sin autenticar | todo falla |
| X8 | `onDisconnect(nodo).set(…)` tras una escritura válida y `goOffline()` dentro de la separación | el nodo no cambia |
| X9 | `members/{uid}` vale `false`, una cadena o `{ a: true }` | toda escritura falla |
| X10 | `presence/alice/zz9` y una clave de 21 caracteres fallan; `presence/alice/c1` pasa; borrar un nodo viejo de 20 caracteres pasa; una prioridad en el nodo o en `connectedAt` falla | como se indica |

Si la igualdad `=== now` no casara con un sello del servidor, toda escritura fallaría en la primera prueba: **parar y rediseñar** (una tolerancia permitiría antedatar `at`). Las esperas añaden unos 6 s a `npm run test:emu`.

### 15.4 Integración (emuladores, manejadores llamados directamente)

`controlSession.test.ts`: `startCheer` escribe `cheer` en el documento de sesión y en `public/state`, igual al `publicState` devuelto; `stopCheer` y `clearCheer`; `startCheer` con actividad abierta y en la sala de espera fallan; `openActivity` y `end` limpian `cheer`; un `requestId` repetido en `startCheer` devuelve el mismo `endsAtMs`; `stopCheer` sobre uno vencido acierta sin cambio; `celebrate` dos veces da ids crecientes; `setReactions` en espera y en vivo; una sesión antigua sin los campos se lee con los valores por defecto. `formTeams.test.ts` y `moderateResponse.test.ts`: conservan `cheer`, `effect` y `reactionsEnabled`. `importPresentation.test.ts`: un deck con `geeky` se guarda con él; acción desconocida → `INVALID_ARGUMENT` con `slides[0].geeky.action: acción de Geeky desconocida`. `sessions.test.ts`: una sesión nueva publica `reactionsEnabled: true`, `cheer: null`, `effect: null`. `retention.test.ts`: siembra también `reactions`, `status` y `claps`.

### 15.5 Extremo a extremo

`playwright.config.ts` gana `use: { reducedMotion: "reduce" }`. Es una opción de primera clase en Playwright 1.65.1 y llega también a los contextos que las pruebas crean a mano con `browser.newContext(devices["Pixel 7"])` **[V]**. Con movimiento reducido las animaciones CSS colapsan, Geeky Live carga y muestra poses quietas, los globos aparecen al instante y nada de lo que las pruebas pulsan se mueve. **Los tres archivos existentes (`flujo`, `entrega2`, `taller`) no se editan y deben pasar.**

`tests/e2e/interactividad.spec.ts` (nuevo; presentador y proyector en un contexto, dos teléfonos Pixel 7, `examples/presentacion-demo.json`):

1. Importar, crear sesión, abrir proyector (1280 × 720, el tamaño por defecto del proyecto), entran Alicia y Beto, iniciar. El slide 1 (`slide-01`) no tiene actividad y lleva `geeky`. Sin panel ni medidor, el proyector tiene `[data-geeky][data-size="stage"]` (el margen del deck alcanza para el hueco grande; riesgo 5).
2. Alicia pulsa «Enviar reacción: Aplauso». El proyector muestra un `[data-reaction-lane] [data-reaction="0"]` (con movimiento reducido el disco está al menos 900 ms).
3. El presentador desmarca «Reacciones en el proyector»: la barra «Reacciones» de Alicia desaparece; la marca de nuevo: vuelve.
4. Beto pulsa «Me perdí»: en el panel, la lista «Estado de la sala» contiene «Me perdí: 1»; el proyector no contiene «Me perdí». «Limpiar»: «Me perdí: 0», y el control de Beto vuelve a no tener nada pulsado (`aria-pressed="false"` en los tres).
5. «Aplausómetro 20 s»: los dos teléfonos muestran el botón «Aplaudir». Alicia lo pulsa 10 veces. El `role="meter"` «Aplausómetro» del proyector tiene `data-running="true"` y `data-peak` mayor que 0.
6. Alicia recarga con la ronda abierta: el botón sigue ahí.
7. «Terminar ahora»: los teléfonos ya no muestran el botón y en 2 s el medidor tiene `data-running="false"` con el **mismo** `data-peak`.
8. «Quitar medidor»: el medidor sale del proyector.
9. «Celebrar»: proyector y los dos teléfonos muestran `[data-effect="confetti"]`.
10. Beto recarga: su página no tiene `[data-effect="confetti"]`.
11. «Siguiente» (a `slide-02`, con actividad abierta): «Aplausómetro 10 s» está deshabilitado y el teléfono de Alicia no tiene `[data-geeky]` ni barra «Reacciones». «Anterior» (de vuelta a `slide-01`): justo después del clic, `await expect(projector.locator("[data-geeky]")).toHaveAttribute("data-action", "waving")` y el globo `[data-geeky-balloon]` contiene «Hola. Qué bueno verlos.». La señal dura 3.6 s (`waving` 3.2 s + 400 ms) y el globo 3.9 s, de sobra para el sondeo de `expect`; por eso se comprueba al **volver** al slide y no minutos después de «Iniciar».

`tests/e2e/geeky-motion.spec.ts` (nuevo; **el único con movimiento**: contexto con `reducedMotion: "no-preference"`; no necesita sesión ni emuladores más allá del servidor de Vite): en `/join`, `#splash` desaparece; hay un `[data-geeky][data-live]`; su SVG vivo tiene algún `[fill='currentColor']`; aparece `[data-geeky][data-awake]` (el saludo) y en menos de 10 s deja de estar (volvió al reposo); sin errores de página. Bloque de CPU de 14, punto 6: como sin sesión solo existe el Geeky de `/join`, el bloque crea sus propios actores dentro de la página con `page.evaluate`, importando `/src/components/geeky/geekyLive.ts` del servidor de desarrollo (el mismo módulo que usa la app) y montando `createGeekyLive` con las opciones de 9.4 en dos cajas, una de 176 px (`xl`, `zoom` 1) que reproduce `celebrate` y otra de 72 px (`sm`, `zoom` 1.3) que reproduce `review`; mientras tanto muestrea los intervalos de `requestAnimationFrame`. La comprobación de `[data-size="stage"]` vive en `interactividad.spec.ts` (paso 1), que ya tiene un proyector en vivo. El presupuesto de 14 se comprueba con `npm run check:bundle`, no en e2e.

## 16. Compatibilidad y despliegue

Solo se agregan campos opcionales y valores por defecto. Qué cambia en producción: `database.rules.json`, todas las funciones (empaquetan `shared`) y la web. No cambian las reglas de Firestore, los índices ni Storage.

Antes de desplegar: `npm run typecheck`, `test:unit`, `test:emu` (con las reglas nuevas), `test:e2e`, `build` y `npm run check:bundle` (14).

Orden, **sin ninguna sesión en vivo**, con tres comandos separados (uno solo con `--only database,functions,hosting` no promete orden **[I]**):

1. `npx firebase deploy --only database --project geek-slides --non-interactive`. Las tres rutas nuevas son aditivas. La regla de `presence` pasa a exigir claves de dos caracteres: hasta el paso 3, una página con el bundle anterior no registra presencia (solo afecta al conteo de conectados).
2. `npx firebase deploy --only functions --project geek-slides --force --non-interactive`. Desde aquí el servidor acepta los cinco comandos y los decks con `geeky`. Los clientes con el bundle anterior siguen funcionando: ignoran los campos que no conocen.
3. `npm run build` (lee `.env.production.local`; `npm ci` necesita alcanzar GitHub por la dependencia de Geeky) y `npx firebase deploy --only hosting --project geek-slides --non-interactive`.
4. **Solo entonces**, desde una pestaña del presentador recargada, importar el deck con `geeky` y crear una sesión nueva.
5. Crear una **alerta de presupuesto** en el proyecto (el costo de descarga de RTDB no lo acotan las reglas).
6. Prueba de humo: el hash del bundle cambió; una sesión de descarte con el equipo real del proyector: una reacción en color, un Aplausómetro de 10 s, «Celebrar», y Geeky moviéndose en `/join`.

| Si en cambio… | Entonces |
|---|---|
| Hosting antes que las funciones | El panel nuevo envía `startCheer`, `celebrate` o `setReactions` y recibe el error genérico de datos inválidos |
| Hosting antes que las reglas | Reacciones, estados y aplausos se rechazan en silencio |
| Se importa un deck con `geeky` antes de desplegar las funciones | El servidor lo rechaza: el esquema del slide es estricto y `geeky` es una llave desconocida |
| Se importa desde una pestaña con el bundle viejo | La página lo rechaza antes de subirlo (valida con su copia del esquema). Recargar |
| Un día se añade una sexta reacción y se despliega hosting antes que las reglas | El índice 5 se rechaza en silencio. La guarda de deriva lo detecta en el repo, no en el orden de despliegue: reglas primero |

Datos existentes: las sesiones creadas antes siguen funcionando (sus documentos no traen los tres campos; se leen como `true`, `null`, `null` y el primer comando los escribe). Las presentaciones importadas antes siguen siendo válidas; para dar Geeky a los slides hay que reimportar (versión nueva) y crear una sesión con ella. **Vuelta atrás** a la Entrega 3 (`b070c84`, procedimiento copiado del README): segura para los datos. **Sin ninguna sesión en vivo**, en el orden inverso al despliegue, los tres pasos seguidos y con tres comandos separados, cada uno desde un árbol de trabajo en `b070c84` (con sus dependencias instaladas y `.env.production.local`): (1) web: volver a la versión de la Entrega 3 en el historial de Hosting, o `npm run build` y `npx firebase deploy --only hosting --project geek-slides --non-interactive`; (2) funciones: `npx firebase deploy --only functions --project geek-slides --force --non-interactive`; (3) reglas de RTDB: `npx firebase deploy --only database --project geek-slides --non-interactive`. Efectos visibles: (1) las reacciones vuelven a «encendidas»; (2) al volver a avanzar, un `cheer` o `effect` guardado antes reaparece hasta el siguiente cambio de slide (el documento de sesión se actualiza por campos y el código viejo no toca esas llaves); (3) **entre los pasos 1 y 3, «conectados» marca 0** (la regla nueva de `presence` exige claves de dos caracteres y el paquete anterior usa claves de 20): no abrir una sesión hasta terminar el paso 3; (4) **desde el paso 2, el servidor rechaza importar cualquier presentación con `geeky`** (el esquema del slide de la Entrega 3 es estricto); las versiones ya importadas siguen abriendo; para importar una nueva, quitar antes todas las llaves `geeky` del JSON. El despliegue a producción se hace cuando el responsable lo indique.

## 17. Riesgos y pendientes

| # | Riesgo o pendiente | Qué se hace |
|---|---|---|
| 1 | **Puede derivar hacia un juego infantil** (teclas con caída, pegatinas, confeti). El panel lo señaló como el mayor riesgo de «Tablero» | Ya sin tapetes ni estrella en el podio; opciones neutras hasta elegir; filas completas en vez de cuadrícula 2 × 2; letras en vez de formas; confeti solo en momentos ganados. Primera palanca si aún se lee así: quitar el giro de pegatinas y cintas |
| 2 | Las reglas de RTDB **no se han ejecutado** | 15.3 antes de cualquier cliente; si `=== now` falla, parar |
| 3 | Rendimiento de Geeky Live en un Android barato **no medido** | Puerta de 14 punto 6 y plan B a 30 fps |
| 4 | `frameColor: "currentColor"` es comportamiento no documentado del paquete | Prueba de contrato; la dependencia está fijada a `v1.2.0` |
| 5 | El margen del proyector (hueco `stage`) depende de que el rectángulo de `.reveal .slides` sea el slide escalado **[I]** | Si no lo es, el margen mide 0 y Geeky usa la barra; aserción e2e a 1280 × 720 |
| 6 | Tailwind 4: tokens compuestos en `@theme inline`, `@starting-style`, utilidad `focus-ring` con variantes **[I]** | Verificar en el primer paso del plan (tokens), antes de migrar componentes |
| 7 | El orden «`value` llega al final» que usa el cebado del medidor es una afirmación de la documentación **[I]** | Prueba unitaria y una vez en el emulador |
| 8 | El medidor tapa el quinto inferior del slide | Guía: lanzarlo en slides con poco texto; «Quitar medidor» |
| 9 | Emoji en color depende de la máquina del proyector | Pila `--font-emoji` y comprobación en la lista de preparación. Si esa máquina no tiene fuente de color, dibujar las cinco reacciones como SVG en línea (pendiente solo en ese caso) |
| 10 | Migrar clases de Tailwind por defecto a tokens toca casi todos los archivos de `src/` | La prueba de `themeContrast` prohíbe hex y clases por defecto: la migración no puede quedar a medias sin que falle |
| 11 | El panel claro es menos festivo (`accent` ocre `#a1830f`) | Aceptado: es una herramienta de trabajo; el color vivo está en la isla «Slide actual» y en los rellenos de equipo |
| 12 | `npm ci` necesita GitHub; las dependencias git no llevan hash de integridad | Etiqueta fijada y SHA en el lockfile |
| 13 | El aro ciruela del logo queda a 2.90:1 sobre el tablero | Aceptado por escrito (6.2); las letras quedan a 8.21 y 7.06:1 |
| 14 | Varias cuentas pueden falsear medidor, conteos y carril | Topes de 10.9 y controles del presentador; no es un voto |
| 15 | Pantallas especificadas y **no dibujadas** en la maqueta: `/join`, slides `title` / `section` / `statement`, medidor a tamaño real, botón de aplauso a tamaño real, pantalla final, tabla en el teléfono completa | Están en `components.png` a escala de componente o descritas con medidas en 7, 10 y 11. Conviene una captura de cada una al construirlas |
| 16 | Poses de Geeky en la maqueta: reposo = SVG estático del paquete; saludo y salto = poses reales del reproductor clásico del kit (`statePose` + `characterSVG`), no de Geeky Live | La app mostrará las acciones de Live; revisar en un navegador las poses quietas de `celebrate` y `greet` con movimiento reducido |
| 17 | El `SubmitBar` fijo puede interferir con el teclado en pantalla en entradas de texto | En entradas con teclado (`free-text`, `word-cloud`, `team-link`) la barra va en flujo, no fija |
| 18 | La carpeta de material de apoyo es temporal | Este documento incluye tokens, tablas, reglas y frases completos; si se quiere conservar la maqueta, copiarla a `docs/` en una tarea aparte |
| 19 | Sintaxis de las reglas: `getPriority()`, la suma `data.child('at').val() + N` y las expresiones regulares solo se han revisado contra la referencia, no compilado **[I]** | El emulador compila las reglas al arrancar `test:emu`: si no compilan, falla la primera prueba de 15.3. La expresión regular ya evita `{2}` |
| 20 | El `<style>` del logo deja las clases `.cls-1` … `.cls-5` globales | Ningún otro marcado usa `cls-*` **[V]**; `prepareLogoSvg.test.ts` fija el contenido del archivo |
| 21 | La puerta de CPU mide actores sueltos, no las pantallas reales (sin barra de reacciones ni confeti encima) | Suficiente para decidir el plan B de 30 fps; la prueba de humo del paso 6 de 16 mira un teléfono real |
| 22 | Las letras de opción generadas por CSS (`content: attr(data-letter)`) no las leen todos los lectores de pantalla | El nombre accesible de cada opción es su rótulo, como hoy; la letra es un apoyo visual que también está en el proyector |

## 18. Decisiones del coordinador y del diseño

Nada de esta lista lo decidió el dueño. **C** = coordinador (decisiones vinculantes D1–D10); **D** = diseño (este documento).

| # | Quién | Decisión |
|---|---|---|
| 1 | C | Geeky real: dependencia git `@guategeeks/geeky#v1.2.0`, Geeky Live con cuerpo SVG, carga diferida, un envoltorio; splash con el SVG estático incrustado al construir; sin 3D ni asistente; textos propios en español (D1) |
| 2 | C | No instalar el sistema de diseño de GuateGeeks; adoptar sus duraciones 100/150/240/420/900 ms, sus curvas y sus reglas de Geeky; solo tokens en componentes (D2) |
| 3 | C | Paleta viva anclada en la marca y en los acentos de Geeky; escenario oscuro y herramientas claras con los mismos nombres de token; AA verificado con cálculo (D3) |
| 4 | C | Sin librería de animación; todo quieto con movimiento reducido (D4) |
| 5 | C | La lista de interactividad nueva (a–g) y lo que queda fuera (D5) |
| 6 | C | Campo `geeky?: { action, say? }` por slide; `schemaVersion` 1 (D6) |
| 7 | C | Garantías que no cambian (D7); tipografías (D8); logo real en splash, sala de espera del proyector y pantalla final (D9); las pruebas pueden cambiar, los textos comprobados no; e2e con movimiento reducido (D10) |
| 8 | D | Dirección visual «Tablero» (B), elegida por un panel de tres lentes; puntajes y motivos en 6.1 |
| 9 | D | **Sin tapetes de color para Geeky**: siempre desnudo sobre el tablero, una sola montura lila. Se aparta de la propuesta B tal como se dibujó y resuelve tres objeciones del panel a la vez |
| 10 | D | `ink` constante y token `canvas` para el fondo; `inverse` / `on-inverse`; `well`; valores por defecto = herramienta clara, `.theme-dark` = escenario |
| 11 | D | `secondary`: lila `#b79cff` en escenario y ciruela de marca `#685599` en herramienta (no el violeta `#7f47ff` de la propuesta) |
| 12 | D | Paleta de gráficas en dos pasos por variables CSS; colores de equipo en un solo hex con contorno en claro; las opciones 9–20 siguen ciclando la paleta (no se agrupan en «Otras») |
| 13 | D | Foco como contorno real blanco (escenario) o violeta (herramienta), utilidad `focus-ring`; cambia aserciones de `themeTokens.test.tsx` |
| 14 | D | Logo directamente sobre el tablero, sin placa, aceptando 2.90:1 en su aro ciruela |
| 15 | D | Slides `statement` no invierten la pantalla y `section` no usa un bloque a sangre: todo dentro de la caja del slide, para no tocar Reveal |
| 16 | D | Se importa el eje de ancho de Bricolage (+37 KB); condensada solo en tamaños grandes; código de unión en Atkinson 800 |
| 17 | D | Cronómetro: `Countdown` pinta su estado (cambian las clases comprobadas de `warn`, `danger`, `done`); mecha aparte y solo en el teléfono; `pop` de CSS con 10 iteraciones en vez de pulso infinito; sin dial |
| 18 | D | Contadores: `tick` por remontaje solo en «N conectados» y «N respuestas»; sin conteo progresivo ni cifras que ruedan |
| 19 | D | Barras: pista como pozo y sin borde en la barra (cambian aserciones); primer crecimiento con `@starting-style` |
| 20 | D | Tarjetas sin caída dura (solo lo que se pulsa la lleva); toda pieza oscura quieta con borde `line-strong` |
| 21 | D | Sin Geeky mientras la persona responde; por tanto no hay señal «se abrió una actividad» en el teléfono y el banco queda en 30 momentos y 122 frases |
| 22 | D | Geeky del proyector fuera de Reveal, en un hueco de tres (margen derecho, cabecera del panel, barra); el teléfono ignora `slide.geeky` |
| 23 | D | Catálogo de 38 acciones por slide en `shared/src/geeky.ts`; 9 acciones del motor excluidas con motivo |
| 24 | D | Tope de 5 s para todo movimiento automático de Geeky (bucles a 5 s, acciones largas aceleradas hasta 1.2×); ambiente de sala de espera de 60 s, aceptado sin botón de pausa |
| 25 | D | La frase de Geeky vive `balloonMs` aunque la acción termine antes; el `scope` de una señal es la pantalla; `celebrate` nace del mismo predicado que el confeti |
| 26 | D | El splash tiene tres salidas y un aviso de texto a los 12 s; se quita de golpe fuera de `/join` |
| 27 | D | Geeky nunca usa `lookAt`, `anchor`, `followPointer` ni arrastre; el envoltorio es dueño de los toques |
| 28 | D | Presentador: solo la marca quieta de Geeky; «Cargando proyector…» lleva un Geeky **estático** (`GeekyStill`), no el animado: en páginas de herramienta nunca se pide el chunk de Live |
| 29 | D | **Cinco reacciones** (👏 ❤️ 😂 🤯 🔥), no seis: caben en 360 px con teclas de 56 px. Emoji de sistema con pila de fuentes de color, no SVG propios |
| 30 | D | La barra de reacciones no existe con una actividad abierta, durante el Aplausómetro ni en la sala de espera |
| 31 | D | El estado rápido es una fila de tres teclas en el contenido («Avisar al presentador»), no una tecla «Avisar» en la barra; se asocia al slide por `(h, v)`; «ninguno» se escribe, no se borra |
| 32 | D | Reacciones, estado y aplausos por RTDB con un nodo por persona; las reglas no conocen el estado de la sesión; sin espejo en RTDB |
| 33 | D | Carril de reacciones reservado a la izquierda del proyector mientras estén encendidas (mueve el layout al cambiar el interruptor) |
| 34 | D | Aplausómetro: preajustes de 10 y 20 s; el medidor es una franja sobre la barra de unión que tapa el quinto inferior del slide; el pico vive solo en el proyector y nunca se presenta como resultado; `stopCheer` lo deja en pantalla, `clearCheer` lo quita; `CHEER_UID_MAX_RATE = 5`; no reutiliza `Countdown` |
| 35 | D | «Celebrar»: `EFFECT_MAX_AGE_MS = 5 000` para confeti y Geeky; `effect` no se limpia al navegar ni al terminar; confeti plano de 24 / 48 piezas |
| 36 | D | Tabla en el teléfono: resalta solo el equipo propio; sin fila individual ni puntos propios |
| 37 | D | Vibración: 20 ms al enviar y `[40, 60, 40]` al acabar el tiempo; apagada con movimiento reducido |
| 38 | D | Se endurece `presence` (claves de dos hexadecimales, sin prioridades, conteo con freno, borrado de sesión sin leer el subárbol), aunque es anterior a esta entrega: el proyector pasa a leerla durante todo el vivo. El revisor de seguridad lo dejó a decisión del coordinador; se adopta |
| 39 | D | El panel borra `status`, `reactions` y `claps` al terminar la sesión. **No** se adopta borrar `members` tras `end` (opcional del revisor): mantiene `end` sin efectos sobre RTDB |
| 40 | D | Se renombra el gancho del efecto a `useRoomEffect` (`src/lib/roomEffects.ts`); los comandos conservan sus nombres (`stopCheer`, `clearCheer`); etiquetas y ritmos del cliente en `src/lib/live.ts`, no en `shared` |
| 41 | D | Ganchos de prueba con roles y `data-*` (`role="meter"`, `data-reactions` en la raíz del proyector, `data-reaction-lane`, `data-reaction`, `data-effect`, `data-geeky`, `data-size`, `data-own`), sin `data-testid` |
| 42 | D | «Enviar» fijo abajo solo mientras no se ha respondido y solo en entradas sin teclado |
| 43 | D | Textos nuevos de 11.6 y frases de `say` del deck de 12.1; qué 20 slides llevan `geeky`; dónde usa el presentador el Aplausómetro y «Celebrar» |
| 44 | D | Orden de despliegue: reglas, funciones, hosting, reimportar; alerta de presupuesto |
| 45 | D | Injertos del panel que no se tomaron (6.2, último párrafo) |
| 46 | D | **Solo el Geeky de la sala de espera del teléfono se puede tocar** (lectura acotada de D5f): en las demás pantallas está junto a controles o en el proyector, donde nadie lo toca |
| 47 | D | «Pantalla final» de D9 se lee como la del proyector («Gracias»). La del teléfono no lleva logo (7.9) |
| 48 | D | D3 permite tokens de degradado y de brillo «si hacen falta»: solo se añaden los dos patrones (`--pattern-pegboard`, `--pattern-stripes`); no hay token de brillo porque el sistema no usa brillos |
| 49 | D | «Momentos» y «Estado de la sala» solo se dibujan con la sesión en vivo; la casilla «Reacciones en el proyector» sí está en la sala de espera |
| 50 | D | La ficha «Conectado» la dibuja la sala de espera del teléfono (primera fila), no la barra de `Layout`; solo existe en esa pantalla |
| 51 | D | `Button` pierde la propiedad `tone` (nadie la usa); `usePresenceCount` no gana bandera de carga y `Lobby` recibe el conteo por propiedad |
| 52 | D | Rellenos con color de equipo: contorno `border-2 border-edge` en los dos contextos; contorno de la dona en `edge`. Cambian `Scoreboard.test.tsx:38-55` y `Donut.test.tsx:32-37`. El histograma conserva sus bordes `currentColor` |
| 53 | D | En las opciones, la letra, el aro y el ✓ no son nodos de texto (CSS o SVG): lo exigen pruebas que no cambian |
| 54 | D | Bloques nuevos del teléfono con `aria-live="off"` (reacciones, estado rápido, aplauso, tabla); la ficha «Conectado» sí se anuncia |
| 55 | D | Presupuesto comprobado por `npm run check:bundle` (`tests/build/bundle-budget.mjs`): Live ≤ 46 000 B, entrada ≤ 424 000 B, `index.html` ≤ 20 000 B (antes 16 KB, menos que su propia estimación) |
| 56 | D | `examples/presentacion-demo.json`: `slide-01` con `waving` y «Hola. Qué bueno verlos.»; el e2e lo comprueba al volver a ese slide |
| 57 | D | Regla de `presence` con `[0-9a-f][0-9a-f]` en vez de `{2}`; el panel limpia RTDB al terminar también desde la sala de espera; `stopCheer` y `clearCheer` en la sala de espera responden «La sesión no ha iniciado» |
| 58 | D | El aviso del splash conserva sus 12 s con movimiento reducido (`animation-delay: 12s !important`); el splash se quita de golpe en `/join` con menos de 700 px de alto |
| 59 | D | Proyector: el fallo genérico también lleva Geeky a pantalla completa (`failed`); huecos grandes con `size="stage"` y barra y panel con `size="md"`, de modo que `fitAction` decide sola cuándo cae la utilería |
| 60 | D | El veredicto del quiz usa la respuesta recién enviada en esta pestaña (`lastSent`) antes que la instantánea; un quiz publicado sin respuestas cuenta como «no quiz» para Geeky (`quizRatio` nulo) |
| 61 | D | Nombres de archivo de la sección 10.10 y de `src/components/brand/`; puerta de CPU del e2e con actores creados en la página (no hay ruta de pruebas en la app) |

## 19. Queda a criterio de quien implementa

Estructura interna de componentes y nombres de archivos no fijados aquí; los valores exactos de `clamp()` que reproducen en `vw` los tamaños dados a 1920 px; las posiciones de bloques y confeti de escenografía dentro de las reglas de 7.5; la lista fija de trayectorias del confeti; la forma de los iconos SVG; cómo se reparte la migración a tokens en tareas; y el detalle de cualquier animación dentro de las duraciones, curvas y propiedades de la sección 8.

---

## Anexo A. Tabla de contraste (salida de `contrast.mjs`, sin editar)

Luminancia relativa y razón de contraste de WCAG 2.x. «Mínimo» 4.5 = texto; 3 = gráficos, límites de componente, foco y texto grande. Las filas con «—» son informativas.

**Escenario: texto**

| Uso | Primer plano | Fondo | Ratio | Mínimo | Resultado |
|---|---|---|---|---|---|
| texto | fg `#fff6e9` | canvas `#1f0d2e` | 16.98 | 4.5 | pasa |
| texto | muted `#c9b6dc` | canvas `#1f0d2e` | 9.70 | 4.5 | pasa |
| texto | primary-fg `#ff7a4d` | canvas `#1f0d2e` | 7.05 | 4.5 | pasa |
| texto | secondary-fg `#b79cff` | canvas `#1f0d2e` | 7.97 | 4.5 | pasa |
| texto | accent-fg `#ffd23f` | canvas `#1f0d2e` | 12.59 | 4.5 | pasa |
| texto | danger-fg `#ff8590` | canvas `#1f0d2e` | 7.80 | 4.5 | pasa |
| texto | success-fg `#4be3ae` | canvas `#1f0d2e` | 11.16 | 4.5 | pasa |
| texto | warning-fg `#ffb02e` | canvas `#1f0d2e` | 9.96 | 4.5 | pasa |
| texto | fg `#fff6e9` | surface `#2f1a45` | 14.48 | 4.5 | pasa |
| texto | muted `#c9b6dc` | surface `#2f1a45` | 8.27 | 4.5 | pasa |
| texto | primary-fg `#ff7a4d` | surface `#2f1a45` | 6.01 | 4.5 | pasa |
| texto | secondary-fg `#b79cff` | surface `#2f1a45` | 6.80 | 4.5 | pasa |
| texto | accent-fg `#ffd23f` | surface `#2f1a45` | 10.74 | 4.5 | pasa |
| texto | danger-fg `#ff8590` | surface `#2f1a45` | 6.65 | 4.5 | pasa |
| texto | success-fg `#4be3ae` | surface `#2f1a45` | 9.52 | 4.5 | pasa |
| texto | warning-fg `#ffb02e` | surface `#2f1a45` | 8.49 | 4.5 | pasa |
| texto | fg `#fff6e9` | surface-2 `#40265c` | 11.89 | 4.5 | pasa |
| texto | muted `#c9b6dc` | surface-2 `#40265c` | 6.79 | 4.5 | pasa |
| texto | primary-fg `#ff7a4d` | surface-2 `#40265c` | 4.94 | 4.5 | pasa |
| texto | secondary-fg `#b79cff` | surface-2 `#40265c` | 5.58 | 4.5 | pasa |
| texto | accent-fg `#ffd23f` | surface-2 `#40265c` | 8.81 | 4.5 | pasa |
| texto | danger-fg `#ff8590` | surface-2 `#40265c` | 5.46 | 4.5 | pasa |
| texto | success-fg `#4be3ae` | surface-2 `#40265c` | 7.82 | 4.5 | pasa |
| texto | warning-fg `#ffb02e` | surface-2 `#40265c` | 6.97 | 4.5 | pasa |
| texto en pozo o campo | fg `#fff6e9` | well `#0e0517` | 18.63 | 4.5 | pasa |
| texto tenue en pozo (placeholder) | muted `#c9b6dc` | well `#0e0517` | 10.65 | 4.5 | pasa |

**Escenario: tinta sobre relleno**

| Uso | Primer plano | Fondo | Ratio | Mínimo | Resultado |
|---|---|---|---|---|---|
| texto sobre relleno | on-primary `#1f0d2e` | primary `#ff7a4d` | 7.05 | 4.5 | pasa |
| texto sobre relleno | on-secondary `#1f0d2e` | secondary `#b79cff` | 7.97 | 4.5 | pasa |
| texto sobre relleno | on-accent `#1f0d2e` | accent `#ffd23f` | 12.59 | 4.5 | pasa |
| texto sobre relleno | on-danger `#1f0d2e` | danger `#ff5d6c` | 6.09 | 4.5 | pasa |
| texto sobre relleno | on-success `#1f0d2e` | success `#4be3ae` | 11.16 | 4.5 | pasa |
| texto sobre relleno | on-warning `#1f0d2e` | warning `#ffb02e` | 9.96 | 4.5 | pasa |
| texto sobre relleno | on-sky `#1f0d2e` | sky `#3fd0ff` | 10.11 | 4.5 | pasa |
| texto sobre relleno | on-pink `#1f0d2e` | pink `#ff8fc0` | 8.61 | 4.5 | pasa |
| texto sobre relleno | on-inverse `#1f0d2e` | inverse `#fff6e9` | 16.98 | 4.5 | pasa |
| texto tenue sobre inverse | surface-2 `#40265c` | inverse `#fff6e9` | 11.89 | 4.5 | pasa |

**Escenario: gráficos y límites (3:1)**

| Uso | Primer plano | Fondo | Ratio | Mínimo | Resultado |
|---|---|---|---|---|---|
| relleno vs fondo | primary `#ff7a4d` | canvas `#1f0d2e` | 7.05 | 3 | pasa |
| relleno vs fondo | primary `#ff7a4d` | surface `#2f1a45` | 6.01 | 3 | pasa |
| relleno vs fondo | secondary `#b79cff` | canvas `#1f0d2e` | 7.97 | 3 | pasa |
| relleno vs fondo | secondary `#b79cff` | surface `#2f1a45` | 6.80 | 3 | pasa |
| relleno vs fondo | accent `#ffd23f` | canvas `#1f0d2e` | 12.59 | 3 | pasa |
| relleno vs fondo | accent `#ffd23f` | surface `#2f1a45` | 10.74 | 3 | pasa |
| relleno vs fondo | danger `#ff5d6c` | canvas `#1f0d2e` | 6.09 | 3 | pasa |
| relleno vs fondo | danger `#ff5d6c` | surface `#2f1a45` | 5.19 | 3 | pasa |
| relleno vs fondo | success `#4be3ae` | canvas `#1f0d2e` | 11.16 | 3 | pasa |
| relleno vs fondo | success `#4be3ae` | surface `#2f1a45` | 9.52 | 3 | pasa |
| relleno vs fondo | warning `#ffb02e` | canvas `#1f0d2e` | 9.96 | 3 | pasa |
| relleno vs fondo | warning `#ffb02e` | surface `#2f1a45` | 8.49 | 3 | pasa |
| relleno vs fondo | sky `#3fd0ff` | canvas `#1f0d2e` | 10.11 | 3 | pasa |
| relleno vs fondo | sky `#3fd0ff` | surface `#2f1a45` | 8.62 | 3 | pasa |
| relleno vs fondo | pink `#ff8fc0` | canvas `#1f0d2e` | 8.61 | 3 | pasa |
| relleno vs fondo | pink `#ff8fc0` | surface `#2f1a45` | 7.34 | 3 | pasa |
| borde de pieza quieta, campo, anillo de opción | line-strong `#9273b8` | canvas `#1f0d2e` | 4.65 | 3 | pasa |
| borde de pieza quieta, campo, anillo de opción | line-strong `#9273b8` | surface `#2f1a45` | 3.96 | 3 | pasa |
| borde de pieza quieta, campo, anillo de opción | line-strong `#9273b8` | surface-2 `#40265c` | 3.25 | 3 | pasa |
| borde de pieza quieta, campo, anillo de opción | line-strong `#9273b8` | well `#0e0517` | 5.10 | 3 | pasa |
| contorno de foco | focus `#ffffff` | canvas `#1f0d2e` | 18.18 | 3 | pasa |
| contorno de foco | focus `#ffffff` | surface `#2f1a45` | 15.50 | 3 | pasa |
| contorno de foco | focus `#ffffff` | surface-2 `#40265c` | 12.73 | 3 | pasa |
| montura de Geeky | geeky `#b79cff` | canvas `#1f0d2e` | 7.97 | 4.5 | pasa |
| montura de Geeky | geeky `#b79cff` | surface `#2f1a45` | 6.80 | 4.5 | pasa |
| montura de Geeky | geeky `#b79cff` | surface-2 `#40265c` | 5.58 | 4.5 | pasa |
| pieza inverse vs fondo | inverse `#fff6e9` | canvas `#1f0d2e` | 16.98 | 3 | pasa |
| pieza inverse vs fondo | inverse `#fff6e9` | surface `#2f1a45` | 14.48 | 3 | pasa |

**Herramienta: texto**

| Uso | Primer plano | Fondo | Ratio | Mínimo | Resultado |
|---|---|---|---|---|---|
| texto | fg `#1f0d2e` | canvas `#f5f0fa` | 16.21 | 4.5 | pasa |
| texto | muted `#5d4a72` | canvas `#f5f0fa` | 6.97 | 4.5 | pasa |
| texto | primary-fg `#b8350a` | canvas `#f5f0fa` | 5.27 | 4.5 | pasa |
| texto | secondary-fg `#5a4690` | canvas `#f5f0fa` | 6.90 | 4.5 | pasa |
| texto | accent-fg `#765a00` | canvas `#f5f0fa` | 5.79 | 4.5 | pasa |
| texto | danger-fg `#c00f3a` | canvas `#f5f0fa` | 5.56 | 4.5 | pasa |
| texto | success-fg `#0a6e4f` | canvas `#f5f0fa` | 5.58 | 4.5 | pasa |
| texto | warning-fg `#8f4306` | canvas `#f5f0fa` | 6.30 | 4.5 | pasa |
| texto | fg `#1f0d2e` | surface `#ffffff` | 18.18 | 4.5 | pasa |
| texto | muted `#5d4a72` | surface `#ffffff` | 7.81 | 4.5 | pasa |
| texto | primary-fg `#b8350a` | surface `#ffffff` | 5.91 | 4.5 | pasa |
| texto | secondary-fg `#5a4690` | surface `#ffffff` | 7.74 | 4.5 | pasa |
| texto | accent-fg `#765a00` | surface `#ffffff` | 6.50 | 4.5 | pasa |
| texto | danger-fg `#c00f3a` | surface `#ffffff` | 6.23 | 4.5 | pasa |
| texto | success-fg `#0a6e4f` | surface `#ffffff` | 6.26 | 4.5 | pasa |
| texto | warning-fg `#8f4306` | surface `#ffffff` | 7.06 | 4.5 | pasa |
| texto | fg `#1f0d2e` | surface-2 `#ebe3f5` | 14.58 | 4.5 | pasa |
| texto | muted `#5d4a72` | surface-2 `#ebe3f5` | 6.26 | 4.5 | pasa |
| texto | primary-fg `#b8350a` | surface-2 `#ebe3f5` | 4.74 | 4.5 | pasa |
| texto | secondary-fg `#5a4690` | surface-2 `#ebe3f5` | 6.21 | 4.5 | pasa |
| texto | accent-fg `#765a00` | surface-2 `#ebe3f5` | 5.21 | 4.5 | pasa |
| texto | danger-fg `#c00f3a` | surface-2 `#ebe3f5` | 5.00 | 4.5 | pasa |
| texto | success-fg `#0a6e4f` | surface-2 `#ebe3f5` | 5.02 | 4.5 | pasa |
| texto | warning-fg `#8f4306` | surface-2 `#ebe3f5` | 5.66 | 4.5 | pasa |
| texto en pozo o campo | fg `#1f0d2e` | well `#ebe3f5` | 14.58 | 4.5 | pasa |
| texto tenue en pozo (placeholder) | muted `#5d4a72` | well `#ebe3f5` | 6.26 | 4.5 | pasa |

**Herramienta: tinta sobre relleno**

| Uso | Primer plano | Fondo | Ratio | Mínimo | Resultado |
|---|---|---|---|---|---|
| texto sobre relleno | on-primary `#1f0d2e` | primary `#ef4c0f` | 4.94 | 4.5 | pasa |
| texto sobre relleno | on-secondary `#ffffff` | secondary `#685599` | 6.27 | 4.5 | pasa |
| texto sobre relleno | on-accent `#1f0d2e` | accent `#a1830f` | 4.99 | 4.5 | pasa |
| texto sobre relleno | on-danger `#ffffff` | danger `#d0103f` | 5.49 | 4.5 | pasa |
| texto sobre relleno | on-success `#ffffff` | success `#0e8661` | 4.56 | 4.5 | pasa |
| texto sobre relleno | on-warning `#ffffff` | warning `#b0530a` | 5.14 | 4.5 | pasa |
| texto sobre relleno | on-sky `#ffffff` | sky `#117d9d` | 4.73 | 4.5 | pasa |
| texto sobre relleno | on-pink `#ffffff` | pink `#c7137c` | 5.51 | 4.5 | pasa |
| texto sobre relleno | on-inverse `#fff6e9` | inverse `#1f0d2e` | 16.98 | 4.5 | pasa |
| texto tenue sobre inverse | muted(escenario) `#c9b6dc` | inverse `#1f0d2e` | 9.70 | 4.5 | pasa |

**Herramienta: gráficos y límites (3:1)**

| Uso | Primer plano | Fondo | Ratio | Mínimo | Resultado |
|---|---|---|---|---|---|
| relleno vs fondo | primary `#ef4c0f` | canvas `#f5f0fa` | 3.28 | 3 | pasa |
| relleno vs fondo | primary `#ef4c0f` | surface `#ffffff` | 3.68 | 3 | pasa |
| relleno vs fondo | secondary `#685599` | canvas `#f5f0fa` | 5.59 | 3 | pasa |
| relleno vs fondo | secondary `#685599` | surface `#ffffff` | 6.27 | 3 | pasa |
| relleno vs fondo | accent `#a1830f` | canvas `#f5f0fa` | 3.25 | 3 | pasa |
| relleno vs fondo | accent `#a1830f` | surface `#ffffff` | 3.64 | 3 | pasa |
| relleno vs fondo | danger `#d0103f` | canvas `#f5f0fa` | 4.89 | 3 | pasa |
| relleno vs fondo | danger `#d0103f` | surface `#ffffff` | 5.49 | 3 | pasa |
| relleno vs fondo | success `#0e8661` | canvas `#f5f0fa` | 4.07 | 3 | pasa |
| relleno vs fondo | success `#0e8661` | surface `#ffffff` | 4.56 | 3 | pasa |
| relleno vs fondo | warning `#b0530a` | canvas `#f5f0fa` | 4.58 | 3 | pasa |
| relleno vs fondo | warning `#b0530a` | surface `#ffffff` | 5.14 | 3 | pasa |
| relleno vs fondo | sky `#117d9d` | canvas `#f5f0fa` | 4.21 | 3 | pasa |
| relleno vs fondo | sky `#117d9d` | surface `#ffffff` | 4.73 | 3 | pasa |
| relleno vs fondo | pink `#c7137c` | canvas `#f5f0fa` | 4.91 | 3 | pasa |
| relleno vs fondo | pink `#c7137c` | surface `#ffffff` | 5.51 | 3 | pasa |
| borde de pieza quieta, campo, anillo de opción | line-strong `#806a9c` | canvas `#f5f0fa` | 4.20 | 3 | pasa |
| borde de pieza quieta, campo, anillo de opción | line-strong `#806a9c` | surface `#ffffff` | 4.71 | 3 | pasa |
| borde de pieza quieta, campo, anillo de opción | line-strong `#806a9c` | surface-2 `#ebe3f5` | 3.78 | 3 | pasa |
| contorno de foco | focus `#5b21d6` | canvas `#f5f0fa` | 7.11 | 3 | pasa |
| contorno de foco | focus `#5b21d6` | surface `#ffffff` | 7.97 | 3 | pasa |
| contorno de foco | focus `#5b21d6` | surface-2 `#ebe3f5` | 6.39 | 3 | pasa |
| montura de Geeky | geeky `#34314f` | canvas `#f5f0fa` | 11.03 | 4.5 | pasa |
| montura de Geeky | geeky `#34314f` | surface `#ffffff` | 12.37 | 4.5 | pasa |
| montura de Geeky | geeky `#34314f` | surface-2 `#ebe3f5` | 9.92 | 4.5 | pasa |
| pieza inverse vs fondo | inverse `#1f0d2e` | canvas `#f5f0fa` | 16.21 | 3 | pasa |
| pieza inverse vs fondo | inverse `#1f0d2e` | surface `#ffffff` | 18.18 | 3 | pasa |
| contorno de pieza y de relleno de equipo | edge `#1f0d2e` | canvas `#f5f0fa` | 16.21 | 3 | pasa |
| contorno de pieza y de relleno de equipo | edge `#1f0d2e` | surface `#ffffff` | 18.18 | 3 | pasa |

**Escenario: estados**

| Uso | Primer plano | Fondo | Ratio | Mínimo | Resultado |
|---|---|---|---|---|---|
| cronómetro últimos 10 s: cifra sobre franja (danger + 10 % edge) | on-danger `#1f0d2e` | danger rayado `#e75464` | 5.06 | 4.5 | pasa |
| cronómetro ≤ 120 s: cifra | on-warning `#1f0d2e` | warning `#ffb02e` | 9.96 | 4.5 | pasa |
| cronómetro en calma: cifra | fg `#fff6e9` | surface-2 `#40265c` | 11.89 | 4.5 | pasa |
| «¡Tiempo!» | danger-fg `#ff8590` | well `#0e0517` | 8.56 | 4.5 | pasa |
| mecha en calma vs pozo | sky `#3fd0ff` | well `#0e0517` | 11.09 | 3 | pasa |
| mecha urgente vs pozo | danger `#ff5d6c` | well `#0e0517` | 6.68 | 3 | pasa |
| opción descartada: texto | muted `#c9b6dc` | canvas `#1f0d2e` | 9.70 | 4.5 | pasa |
| barra neutra (quiz, no correcta) vs pozo | line-strong `#9273b8` | well `#0e0517` | 5.10 | 3 | pasa |
| barra correcta vs pozo | success `#4be3ae` | well `#0e0517` | 12.25 | 3 | pasa |
| código en barra de unión | accent-fg `#ffd23f` | surface `#2f1a45` | 10.74 | 4.5 | pasa |
| contador de conectados (cifra grande) | success-fg `#4be3ae` | canvas `#1f0d2e` | 11.16 | 4.5 | pasa |
| QR: módulos | edge `#0e0517` | blanco `#ffffff` | 19.95 | 3 | pasa |
| reacción flotante: aro | inverse `#fff6e9` | surface-2 `#40265c` | 11.89 | 3 | pasa |

**Paleta categórica**

| Uso | Primer plano | Fondo | Ratio | Mínimo | Resultado |
|---|---|---|---|---|---|
| serie vs fondo (escenario) | chart-1 coral `#ff7a4d` | canvas `#1f0d2e` | 7.05 | 3 | pasa |
| serie vs fondo (escenario) | chart-1 coral `#ff7a4d` | surface `#2f1a45` | 6.01 | 3 | pasa |
| serie vs fondo (escenario) | chart-1 coral `#ff7a4d` | well `#0e0517` | 7.73 | 3 | pasa |
| tinta sobre serie (escenario) | ink `#1f0d2e` | chart-1 coral `#ff7a4d` | 7.05 | 4.5 | pasa |
| serie como texto: nube de palabras (escenario) | chart-1 coral `#ff7a4d` | surface `#2f1a45` | 6.01 | 4.5 | pasa |
| serie como texto: nube de palabras (escenario) | chart-1 coral `#ff7a4d` | surface-2 `#40265c` | 4.94 | 4.5 | pasa |
| serie vs fondo (herramienta) | chart-1 coral `#bf420d` | canvas `#f5f0fa` | 4.68 | 3 | pasa |
| serie vs fondo (herramienta) | chart-1 coral `#bf420d` | surface `#ffffff` | 5.25 | 3 | pasa |
| serie vs fondo (herramienta) | chart-1 coral `#bf420d` | well `#ebe3f5` | 4.21 | 3 | pasa |
| blanco sobre serie (herramienta) | blanco `#ffffff` | chart-1 coral `#bf420d` | 5.25 | 4.5 | pasa |
| serie vs fondo (escenario) | chart-2 cielo `#3fd0ff` | canvas `#1f0d2e` | 10.11 | 3 | pasa |
| serie vs fondo (escenario) | chart-2 cielo `#3fd0ff` | surface `#2f1a45` | 8.62 | 3 | pasa |
| serie vs fondo (escenario) | chart-2 cielo `#3fd0ff` | well `#0e0517` | 11.09 | 3 | pasa |
| tinta sobre serie (escenario) | ink `#1f0d2e` | chart-2 cielo `#3fd0ff` | 10.11 | 4.5 | pasa |
| serie como texto: nube de palabras (escenario) | chart-2 cielo `#3fd0ff` | surface `#2f1a45` | 8.62 | 4.5 | pasa |
| serie como texto: nube de palabras (escenario) | chart-2 cielo `#3fd0ff` | surface-2 `#40265c` | 7.08 | 4.5 | pasa |
| serie vs fondo (herramienta) | chart-2 cielo `#117d9d` | canvas `#f5f0fa` | 4.21 | 3 | pasa |
| serie vs fondo (herramienta) | chart-2 cielo `#117d9d` | surface `#ffffff` | 4.73 | 3 | pasa |
| serie vs fondo (herramienta) | chart-2 cielo `#117d9d` | well `#ebe3f5` | 3.79 | 3 | pasa |
| blanco sobre serie (herramienta) | blanco `#ffffff` | chart-2 cielo `#117d9d` | 4.73 | 4.5 | pasa |
| serie vs fondo (escenario) | chart-3 sol `#ffd23f` | canvas `#1f0d2e` | 12.59 | 3 | pasa |
| serie vs fondo (escenario) | chart-3 sol `#ffd23f` | surface `#2f1a45` | 10.74 | 3 | pasa |
| serie vs fondo (escenario) | chart-3 sol `#ffd23f` | well `#0e0517` | 13.81 | 3 | pasa |
| tinta sobre serie (escenario) | ink `#1f0d2e` | chart-3 sol `#ffd23f` | 12.59 | 4.5 | pasa |
| serie como texto: nube de palabras (escenario) | chart-3 sol `#ffd23f` | surface `#2f1a45` | 10.74 | 4.5 | pasa |
| serie como texto: nube de palabras (escenario) | chart-3 sol `#ffd23f` | surface-2 `#40265c` | 8.81 | 4.5 | pasa |
| serie vs fondo (herramienta) | chart-3 sol `#896e0e` | canvas `#f5f0fa` | 4.35 | 3 | pasa |
| serie vs fondo (herramienta) | chart-3 sol `#896e0e` | surface `#ffffff` | 4.88 | 3 | pasa |
| serie vs fondo (herramienta) | chart-3 sol `#896e0e` | well `#ebe3f5` | 3.92 | 3 | pasa |
| blanco sobre serie (herramienta) | blanco `#ffffff` | chart-3 sol `#896e0e` | 4.88 | 4.5 | pasa |
| serie vs fondo (escenario) | chart-4 lila `#b79cff` | canvas `#1f0d2e` | 7.97 | 3 | pasa |
| serie vs fondo (escenario) | chart-4 lila `#b79cff` | surface `#2f1a45` | 6.80 | 3 | pasa |
| serie vs fondo (escenario) | chart-4 lila `#b79cff` | well `#0e0517` | 8.75 | 3 | pasa |
| tinta sobre serie (escenario) | ink `#1f0d2e` | chart-4 lila `#b79cff` | 7.97 | 4.5 | pasa |
| serie como texto: nube de palabras (escenario) | chart-4 lila `#b79cff` | surface `#2f1a45` | 6.80 | 4.5 | pasa |
| serie como texto: nube de palabras (escenario) | chart-4 lila `#b79cff` | surface-2 `#40265c` | 5.58 | 4.5 | pasa |
| serie vs fondo (herramienta) | chart-4 lila `#862cfa` | canvas `#f5f0fa` | 4.99 | 3 | pasa |
| serie vs fondo (herramienta) | chart-4 lila `#862cfa` | surface `#ffffff` | 5.59 | 3 | pasa |
| serie vs fondo (herramienta) | chart-4 lila `#862cfa` | well `#ebe3f5` | 4.49 | 3 | pasa |
| blanco sobre serie (herramienta) | blanco `#ffffff` | chart-4 lila `#862cfa` | 5.59 | 4.5 | pasa |
| serie vs fondo (escenario) | chart-5 lima `#b6e63a` | canvas `#1f0d2e` | 12.44 | 3 | pasa |
| serie vs fondo (escenario) | chart-5 lima `#b6e63a` | surface `#2f1a45` | 10.61 | 3 | pasa |
| serie vs fondo (escenario) | chart-5 lima `#b6e63a` | well `#0e0517` | 13.65 | 3 | pasa |
| tinta sobre serie (escenario) | ink `#1f0d2e` | chart-5 lima `#b6e63a` | 12.44 | 4.5 | pasa |
| serie como texto: nube de palabras (escenario) | chart-5 lima `#b6e63a` | surface `#2f1a45` | 10.61 | 4.5 | pasa |
| serie como texto: nube de palabras (escenario) | chart-5 lima `#b6e63a` | surface-2 `#40265c` | 8.71 | 4.5 | pasa |
| serie vs fondo (herramienta) | chart-5 lima `#617e0e` | canvas `#f5f0fa` | 4.16 | 3 | pasa |
| serie vs fondo (herramienta) | chart-5 lima `#617e0e` | surface `#ffffff` | 4.67 | 3 | pasa |
| serie vs fondo (herramienta) | chart-5 lima `#617e0e` | well `#ebe3f5` | 3.74 | 3 | pasa |
| blanco sobre serie (herramienta) | blanco `#ffffff` | chart-5 lima `#617e0e` | 4.67 | 4.5 | pasa |
| serie vs fondo (escenario) | chart-6 rosa `#ff8fc0` | canvas `#1f0d2e` | 8.61 | 3 | pasa |
| serie vs fondo (escenario) | chart-6 rosa `#ff8fc0` | surface `#2f1a45` | 7.34 | 3 | pasa |
| serie vs fondo (escenario) | chart-6 rosa `#ff8fc0` | well `#0e0517` | 9.44 | 3 | pasa |
| tinta sobre serie (escenario) | ink `#1f0d2e` | chart-6 rosa `#ff8fc0` | 8.61 | 4.5 | pasa |
| serie como texto: nube de palabras (escenario) | chart-6 rosa `#ff8fc0` | surface `#2f1a45` | 7.34 | 4.5 | pasa |
| serie como texto: nube de palabras (escenario) | chart-6 rosa `#ff8fc0` | surface-2 `#40265c` | 6.03 | 4.5 | pasa |
| serie vs fondo (herramienta) | chart-6 rosa `#c7137c` | canvas `#f5f0fa` | 4.91 | 3 | pasa |
| serie vs fondo (herramienta) | chart-6 rosa `#c7137c` | surface `#ffffff` | 5.51 | 3 | pasa |
| serie vs fondo (herramienta) | chart-6 rosa `#c7137c` | well `#ebe3f5` | 4.42 | 3 | pasa |
| blanco sobre serie (herramienta) | blanco `#ffffff` | chart-6 rosa `#c7137c` | 5.51 | 4.5 | pasa |
| serie vs fondo (escenario) | chart-7 azul `#7da2ff` | canvas `#1f0d2e` | 7.34 | 3 | pasa |
| serie vs fondo (escenario) | chart-7 azul `#7da2ff` | surface `#2f1a45` | 6.26 | 3 | pasa |
| serie vs fondo (escenario) | chart-7 azul `#7da2ff` | well `#0e0517` | 8.06 | 3 | pasa |
| tinta sobre serie (escenario) | ink `#1f0d2e` | chart-7 azul `#7da2ff` | 7.34 | 4.5 | pasa |
| serie como texto: nube de palabras (escenario) | chart-7 azul `#7da2ff` | surface `#2f1a45` | 6.26 | 4.5 | pasa |
| serie como texto: nube de palabras (escenario) | chart-7 azul `#7da2ff` | surface-2 `#40265c` | 5.14 | 4.5 | pasa |
| serie vs fondo (herramienta) | chart-7 azul `#325cfa` | canvas `#f5f0fa` | 4.63 | 3 | pasa |
| serie vs fondo (herramienta) | chart-7 azul `#325cfa` | surface `#ffffff` | 5.19 | 3 | pasa |
| serie vs fondo (herramienta) | chart-7 azul `#325cfa` | well `#ebe3f5` | 4.16 | 3 | pasa |
| blanco sobre serie (herramienta) | blanco `#ffffff` | chart-7 azul `#325cfa` | 5.19 | 4.5 | pasa |
| serie vs fondo (escenario) | chart-8 turquesa `#1fd7be` | canvas `#1f0d2e` | 9.97 | 3 | pasa |
| serie vs fondo (escenario) | chart-8 turquesa `#1fd7be` | surface `#2f1a45` | 8.51 | 3 | pasa |
| serie vs fondo (escenario) | chart-8 turquesa `#1fd7be` | well `#0e0517` | 10.94 | 3 | pasa |
| tinta sobre serie (escenario) | ink `#1f0d2e` | chart-8 turquesa `#1fd7be` | 9.97 | 4.5 | pasa |
| serie como texto: nube de palabras (escenario) | chart-8 turquesa `#1fd7be` | surface `#2f1a45` | 8.51 | 4.5 | pasa |
| serie como texto: nube de palabras (escenario) | chart-8 turquesa `#1fd7be` | surface-2 `#40265c` | 6.98 | 4.5 | pasa |
| serie vs fondo (herramienta) | chart-8 turquesa `#04856f` | canvas `#f5f0fa` | 4.08 | 3 | pasa |
| serie vs fondo (herramienta) | chart-8 turquesa `#04856f` | surface `#ffffff` | 4.58 | 3 | pasa |
| serie vs fondo (herramienta) | chart-8 turquesa `#04856f` | well `#ebe3f5` | 3.67 | 3 | pasa |
| blanco sobre serie (herramienta) | blanco `#ffffff` | chart-8 turquesa `#04856f` | 4.58 | 4.5 | pasa |

**Colores de equipo**

| Uso | Primer plano | Fondo | Ratio | Mínimo | Resultado |
|---|---|---|---|---|---|
| relleno vs fondo (escenario) | equipo 1 coral `#ff7a4d` | canvas `#1f0d2e` | 7.05 | 3 | pasa |
| relleno vs fondo (escenario) | equipo 1 coral `#ff7a4d` | surface `#2f1a45` | 6.01 | 3 | pasa |
| relleno vs fondo (escenario) | equipo 1 coral `#ff7a4d` | well `#0e0517` | 7.73 | 3 | pasa |
| tinta sobre relleno (los dos contextos) | ink `#1f0d2e` | equipo 1 coral `#ff7a4d` | 7.05 | 4.5 | pasa |
| número en tecla de tinta | equipo 1 coral `#ff7a4d` | ink `#1f0d2e` | 7.05 | 4.5 | pasa |
| relleno vs fondo (escenario) | equipo 2 sol `#ffd23f` | canvas `#1f0d2e` | 12.59 | 3 | pasa |
| relleno vs fondo (escenario) | equipo 2 sol `#ffd23f` | surface `#2f1a45` | 10.74 | 3 | pasa |
| relleno vs fondo (escenario) | equipo 2 sol `#ffd23f` | well `#0e0517` | 13.81 | 3 | pasa |
| tinta sobre relleno (los dos contextos) | ink `#1f0d2e` | equipo 2 sol `#ffd23f` | 12.59 | 4.5 | pasa |
| número en tecla de tinta | equipo 2 sol `#ffd23f` | ink `#1f0d2e` | 12.59 | 4.5 | pasa |
| relleno vs fondo (escenario) | equipo 3 menta `#4be3ae` | canvas `#1f0d2e` | 11.16 | 3 | pasa |
| relleno vs fondo (escenario) | equipo 3 menta `#4be3ae` | surface `#2f1a45` | 9.52 | 3 | pasa |
| relleno vs fondo (escenario) | equipo 3 menta `#4be3ae` | well `#0e0517` | 12.25 | 3 | pasa |
| tinta sobre relleno (los dos contextos) | ink `#1f0d2e` | equipo 3 menta `#4be3ae` | 11.16 | 4.5 | pasa |
| número en tecla de tinta | equipo 3 menta `#4be3ae` | ink `#1f0d2e` | 11.16 | 4.5 | pasa |
| relleno vs fondo (escenario) | equipo 4 cielo `#3fd0ff` | canvas `#1f0d2e` | 10.11 | 3 | pasa |
| relleno vs fondo (escenario) | equipo 4 cielo `#3fd0ff` | surface `#2f1a45` | 8.62 | 3 | pasa |
| relleno vs fondo (escenario) | equipo 4 cielo `#3fd0ff` | well `#0e0517` | 11.09 | 3 | pasa |
| tinta sobre relleno (los dos contextos) | ink `#1f0d2e` | equipo 4 cielo `#3fd0ff` | 10.11 | 4.5 | pasa |
| número en tecla de tinta | equipo 4 cielo `#3fd0ff` | ink `#1f0d2e` | 10.11 | 4.5 | pasa |
| relleno vs fondo (escenario) | equipo 5 lima `#b6e63a` | canvas `#1f0d2e` | 12.44 | 3 | pasa |
| relleno vs fondo (escenario) | equipo 5 lima `#b6e63a` | surface `#2f1a45` | 10.61 | 3 | pasa |
| relleno vs fondo (escenario) | equipo 5 lima `#b6e63a` | well `#0e0517` | 13.65 | 3 | pasa |
| tinta sobre relleno (los dos contextos) | ink `#1f0d2e` | equipo 5 lima `#b6e63a` | 12.44 | 4.5 | pasa |
| número en tecla de tinta | equipo 5 lima `#b6e63a` | ink `#1f0d2e` | 12.44 | 4.5 | pasa |
| relleno vs fondo (escenario) | equipo 6 lila `#b79cff` | canvas `#1f0d2e` | 7.97 | 3 | pasa |
| relleno vs fondo (escenario) | equipo 6 lila `#b79cff` | surface `#2f1a45` | 6.80 | 3 | pasa |
| relleno vs fondo (escenario) | equipo 6 lila `#b79cff` | well `#0e0517` | 8.75 | 3 | pasa |
| tinta sobre relleno (los dos contextos) | ink `#1f0d2e` | equipo 6 lila `#b79cff` | 7.97 | 4.5 | pasa |
| número en tecla de tinta | equipo 6 lila `#b79cff` | ink `#1f0d2e` | 7.97 | 4.5 | pasa |
| relleno vs fondo (escenario) | equipo 7 rosa `#ff8fc0` | canvas `#1f0d2e` | 8.61 | 3 | pasa |
| relleno vs fondo (escenario) | equipo 7 rosa `#ff8fc0` | surface `#2f1a45` | 7.34 | 3 | pasa |
| relleno vs fondo (escenario) | equipo 7 rosa `#ff8fc0` | well `#0e0517` | 9.44 | 3 | pasa |
| tinta sobre relleno (los dos contextos) | ink `#1f0d2e` | equipo 7 rosa `#ff8fc0` | 8.61 | 4.5 | pasa |
| número en tecla de tinta | equipo 7 rosa `#ff8fc0` | ink `#1f0d2e` | 8.61 | 4.5 | pasa |
| relleno vs fondo (escenario) | equipo 8 azul `#7da2ff` | canvas `#1f0d2e` | 7.34 | 3 | pasa |
| relleno vs fondo (escenario) | equipo 8 azul `#7da2ff` | surface `#2f1a45` | 6.26 | 3 | pasa |
| relleno vs fondo (escenario) | equipo 8 azul `#7da2ff` | well `#0e0517` | 8.06 | 3 | pasa |
| tinta sobre relleno (los dos contextos) | ink `#1f0d2e` | equipo 8 azul `#7da2ff` | 7.34 | 4.5 | pasa |
| número en tecla de tinta | equipo 8 azul `#7da2ff` | ink `#1f0d2e` | 7.34 | 4.5 | pasa |

**Informativo: logo GuateGeeks (exento de 1.4.3 y 1.4.11)**

| Uso | Primer plano | Fondo | Ratio | Mínimo | Resultado |
|---|---|---|---|---|---|
| logo sobre el tablero (elegido) | cielo `#5fbad6` | canvas `#1f0d2e` | 8.21 | — | — |
| logo sobre placa crema (descartado) | cielo `#5fbad6` | inverse `#fff6e9` | 2.07 | — | — |
| logo sobre el tablero (elegido) | coral `#ef8556` | canvas `#1f0d2e` | 7.06 | — | — |
| logo sobre placa crema (descartado) | coral `#ef8556` | inverse `#fff6e9` | 2.40 | — | — |
| logo sobre el tablero (elegido) | ciruela `#685599` | canvas `#1f0d2e` | 2.90 | — | — |
| logo sobre placa crema (descartado) | ciruela `#685599` | inverse `#fff6e9` | 5.86 | — | — |
| logo sobre el tablero (elegido) | marron `#4c2a1c` | canvas `#1f0d2e` | 1.43 | — | — |
| logo sobre placa crema (descartado) | marron `#4c2a1c` | inverse `#fff6e9` | 11.85 | — | — |

Filas comprobadas: 262. Fallos: 0. Pares más justos: on-success sobre success 4.56 (mín. 4.5, Herramienta: tinta sobre relleno); blanco sobre chart-8 turquesa 4.58 (mín. 4.5, Paleta categórica); blanco sobre chart-5 lima 4.67 (mín. 4.5, Paleta categórica); on-sky sobre sky 4.73 (mín. 4.5, Herramienta: tinta sobre relleno); blanco sobre chart-2 cielo 4.73 (mín. 4.5, Paleta categórica); primary-fg sobre surface-2 4.74 (mín. 4.5, Herramienta: texto).

## Anexo B. Banco de frases de Geeky (`GEEKY_LINES`)

Cada frase va entre «». La clave es la de las tablas de 9.8.

| Clave | Superficie | Frases |
|---|---|---|
| `greet` | Teléfono | «Hola, soy Geeky. Te acompaño durante la sesión.»<br>«Qué bueno que viniste. Soy Geeky.»<br>«Hola. Aquí voy a estar, por si me buscas.»<br>«Soy Geeky. Escribe el código y pasamos.» |
| `joinPending` | Teléfono | «Déjame ver ese código.»<br>«Un momento, estoy tocando la puerta.»<br>«Ya lo reviso.»<br>«Dame un segundo.» |
| `joinError` | Teléfono | «Ese no me abrió. Prueba otra vez.»<br>«Revisa el código: está en la pantalla grande.»<br>«Mira bien las letras y los números.»<br>«Vuelve a intentarlo, aquí espero.» |
| `connecting` | Teléfono | «Dame un momento.»<br>«Estoy buscando la sala.»<br>«Un segundo, ya voy.»<br>«Ya casi llego.» |
| `lobby` | Teléfono | «Aquí espero contigo.»<br>«Cuando empiece, esta pantalla cambia sola.»<br>«No hace falta recargar. Yo sigo pendiente.»<br>«Si quieres, tócame mientras tanto.»<br>«Puedes dejar el teléfono a la vista.» |
| `poke` | Teléfono | «¡Hola!»<br>«Aquí sigo.»<br>«Eso hace cosquillas.»<br>«Bien, ya desperté.»<br>«Otra vez, si quieres.» |
| `sessionStarted` | Teléfono | «Aquí vamos.»<br>«Listo, ya empezó.»<br>«Arrancamos.»<br>«Empezó. Voy contigo.» |
| `slideHint` | Teléfono | «Esto se ve mejor allá adelante.»<br>«Yo también estoy viendo hacia allá.»<br>«En este momento, la acción está adelante.»<br>«Levanta la vista un momento.» |
| `sendingSlow` | Teléfono | «Va en camino.»<br>«Un momento, la estoy llevando.»<br>«Ya casi llega.»<br>«Está saliendo.» |
| `responseAccepted` | Teléfono | «Ya la tengo.»<br>«Llegó bien.»<br>«Guardada.»<br>«Listo, ya quedó.» |
| `responseAcceptedEditable` | Teléfono | «Ya la tengo. Puedes cambiarla mientras siga abierta.»<br>«Llegó bien. Todavía puedes ajustarla.»<br>«Guardada. Si cambias de idea, puedes editarla.»<br>«Listo. Sigue abierta por si quieres cambiarla.» |
| `activityClosed` | Teléfono | «Hasta aquí. Veamos qué sale.»<br>«Ya no entran más. A esperar.»<br>«Cerrada. Tengo curiosidad.»<br>«Se cerró la ventanilla.» |
| `resultsPublished` | Teléfono | «Mira, ya salieron.»<br>«Esto dijo el grupo.»<br>«A ver qué salió.»<br>«Ya se pueden ver.» |
| `quizCorrect` | Teléfono | «Esa la sabías.»<br>«Bien visto.»<br>«Así era.»<br>«Punto para ti.» |
| `quizWrong` | Teléfono | «Casi. A mí también me ha pasado.»<br>«No era esa. Ya sabes una cosa más.»<br>«Esta vez no. No pasa nada.»<br>«Se vale fallar. Seguimos.» |
| `timerLast10` | Teléfono | «Quedan unos segundos.»<br>«Últimos segundos.»<br>«Si falta algo, este es el momento.»<br>«Cierra tu idea.» |
| `timeUp` | Teléfono | «Se acabó el tiempo.»<br>«Hasta aquí llegó el reloj.»<br>«Tiempo cumplido.»<br>«Ahí quedó el tiempo.» |
| `ownTeamAssigned` | Teléfono | «Ya tienes equipo. Arriba dice cuál.»<br>«Te tocó equipo. Búscalos con la mirada.»<br>«Ya son equipo. Abajo está lo que les toca.»<br>«Tienes equipo. Preséntense.» |
| `scoreboardShown` | Teléfono | «Así va la tabla.»<br>«Los puntos, hasta este momento.»<br>«Busca a los tuyos en la tabla.»<br>«Aquí están los puntos.» |
| `celebrate` | Teléfono | «¡Eso!»<br>«Esto hay que celebrarlo.»<br>«Qué buen momento.»<br>«Me sumo a la fiesta.» |
| `cheer` | Teléfono | «Dale, que se oiga.»<br>«Toca fuerte, yo cuento.»<br>«Que suene.»<br>«Aquí aplaudo contigo.» |
| `connectionLost` | Teléfono | «Se me fue la señal. La estoy buscando.»<br>«Perdí la conexión. Sigo intentando.»<br>«Sin señal por el momento. Deja esta pantalla abierta.»<br>«Estoy buscando la red.» |
| `connectionRestored` | Teléfono | «Volvió la señal.»<br>«Ya estoy de vuelta.»<br>«Conexión recuperada.»<br>«Listo, seguimos.» |
| `error` | Teléfono | «Eso no salió. Intenta de nuevo.»<br>«No pude con eso. Vuelve a intentarlo.»<br>«Algo no salió bien. Inténtalo otra vez.»<br>«Ups. Dale otra vez.» |
| `sessionEnded` | Teléfono | «Fue un gusto acompañarte.»<br>«Hasta la próxima.»<br>«Me la pasé bien contigo.»<br>«Aquí termina mi turno. Nos vemos.» |
| `sessionGone` | Teléfono | «Esta sala ya cerró.»<br>«Aquí ya no hay nadie.»<br>«Esta puerta ya no abre.»<br>«Si tienes otro código, entramos.» |
| `projectorLobby` | Proyector | «Los espero aquí.»<br>«Hay lugar para todos.»<br>«Saquen el teléfono, los espero.»<br>«Pasen, pasen.» |
| `projectorArrival` | Proyector | «Uno más. Qué bueno.»<br>«Bienvenida, bienvenido.»<br>«Ya te vi llegar.»<br>«Qué gusto verlos.» |
| `projectorTimeUp` | Proyector | «Se acabó el tiempo.»<br>«Hasta aquí llegó el reloj.»<br>«Tiempo cumplido.»<br>«Llegamos a cero.» |
| `projectorCheer` | Proyector | «Que se oiga hasta acá.»<br>«Más fuerte, que yo los oigo.»<br>«Eso suena bien.»<br>«Así se aplaude.» |

## Anexo C. `database.rules.json` completo

Analizado como JSON; **no ejecutado en un emulador** (15.3). `hostId` y `members` no cambian respecto a hoy.

```json
{
  "rules": {
    ".read": false,
    ".write": false,
    "liveSessions": {
      "$sid": {
        "hostId": {
          ".read": false,
          ".write": false
        },
        "members": {
          "$uid": {
            ".read": "auth != null && auth.uid === $uid",
            ".write": false
          }
        },
        "presence": {
          ".read": "auth != null && root.child('liveSessions').child($sid).child('hostId').val() === auth.uid",
          "$uid": {
            "$connId": {
              ".write": "auth != null && auth.uid === $uid && root.child('liveSessions').child($sid).child('members').child($uid).val() === true && (!newData.exists() || ($connId.matches(/^[0-9a-f][0-9a-f]$/) && newData.getPriority() === null && newData.child('connectedAt').getPriority() === null))",
              ".validate": "newData.hasChildren(['connectedAt'])",
              "connectedAt": {
                ".validate": "newData.isNumber()"
              },
              "$other": {
                ".validate": false
              }
            }
          }
        },
        "reactions": {
          ".read": "auth != null && root.child('liveSessions').child($sid).child('hostId').val() === auth.uid",
          ".write": "auth != null && !newData.exists() && root.child('liveSessions').child($sid).child('hostId').val() === auth.uid",
          "$uid": {
            ".write": "auth != null && auth.uid === $uid && root.child('liveSessions').child($sid).child('members').child($uid).val() === true && newData.hasChildren(['e', 'at']) && newData.getPriority() === null && newData.child('e').getPriority() === null && newData.child('at').getPriority() === null && newData.child('e').isNumber() && newData.child('at').val() === now && (!data.exists() || data.child('at').val() + 700 <= now)",
            "e": {
              ".validate": "newData.isNumber() && newData.val() >= 0 && newData.val() <= 4 && newData.val() % 1 === 0"
            },
            "at": {
              ".validate": "newData.isNumber() && newData.val() === now"
            },
            "$other": {
              ".validate": false
            }
          }
        },
        "status": {
          ".read": "auth != null && root.child('liveSessions').child($sid).child('hostId').val() === auth.uid",
          ".write": "auth != null && !newData.exists() && root.child('liveSessions').child($sid).child('hostId').val() === auth.uid",
          "$uid": {
            ".read": "auth != null && auth.uid === $uid",
            ".write": "auth != null && auth.uid === $uid && root.child('liveSessions').child($sid).child('members').child($uid).val() === true && newData.hasChildren(['s', 'h', 'v', 'at']) && newData.getPriority() === null && newData.child('s').getPriority() === null && newData.child('h').getPriority() === null && newData.child('v').getPriority() === null && newData.child('at').getPriority() === null && newData.child('s').isString() && newData.child('h').isNumber() && newData.child('v').isNumber() && newData.child('at').val() === now && (!data.exists() || data.child('at').val() + 1000 <= now)",
            "s": {
              ".validate": "newData.isString() && (newData.val() === 'pregunta' || newData.val() === 'perdido' || newData.val() === 'listo' || newData.val() === 'ninguno')"
            },
            "h": {
              ".validate": "newData.isNumber() && newData.val() >= 0 && newData.val() <= 199 && newData.val() % 1 === 0"
            },
            "v": {
              ".validate": "newData.isNumber() && newData.val() >= 0 && newData.val() <= 199 && newData.val() % 1 === 0"
            },
            "at": {
              ".validate": "newData.isNumber() && newData.val() === now"
            },
            "$other": {
              ".validate": false
            }
          }
        },
        "claps": {
          ".read": "auth != null && root.child('liveSessions').child($sid).child('hostId').val() === auth.uid",
          ".write": "auth != null && !newData.exists() && root.child('liveSessions').child($sid).child('hostId').val() === auth.uid",
          "$uid": {
            ".write": "auth != null && auth.uid === $uid && root.child('liveSessions').child($sid).child('members').child($uid).val() === true && newData.hasChildren(['c', 'n', 'at']) && newData.getPriority() === null && newData.child('c').getPriority() === null && newData.child('n').getPriority() === null && newData.child('at').getPriority() === null && newData.child('c').isNumber() && newData.child('n').isNumber() && newData.child('at').val() === now && (!data.exists() || data.child('at').val() + 300 <= now)",
            "c": {
              ".validate": "newData.isNumber() && newData.val() >= 1 && newData.val() <= 1000000000 && newData.val() % 1 === 0"
            },
            "n": {
              ".validate": "newData.isNumber() && newData.val() >= 1 && newData.val() <= 8 && newData.val() % 1 === 0"
            },
            "at": {
              ".validate": "newData.isNumber() && newData.val() === now"
            },
            "$other": {
              ".validate": false
            }
          }
        }
      }
    }
  }
}
```

## Anexo D. Esqueleto de `src/styles/theme.css` y material de la maqueta

```css
@import "tailwindcss";            /* como hoy, en index.css */

@theme {
  /* Herramienta clara = valores por defecto. Tabla 7.1, columna «Herramienta». */
  --color-canvas: #f5f0fa;  --color-ink: #1f0d2e;  --color-surface: #ffffff;  /* …resto de --color-* y --color-chart-1..8 */
  --font-display: "Bricolage Grotesque Variable", ui-sans-serif, system-ui, sans-serif;
  --font-sans: "Atkinson Hyperlegible Next Variable", ui-sans-serif, system-ui, sans-serif;
  --radius-key: 1rem;  --radius-card: 1.375rem;  --radius-sticker: 0.8125rem;
  --ease-standard: cubic-bezier(0.4, 0, 0.2, 1);  --ease-responsive: cubic-bezier(0.2, 0, 0, 1);  --ease-enter: cubic-bezier(0, 0, 0, 1);
  --ease-exit: cubic-bezier(0.3, 0, 1, 1);  --ease-spring: cubic-bezier(0.34, 1.56, 0.64, 1);
  --animate-rise: rise var(--duration-base) var(--ease-enter) both;
  --animate-drop-in: drop-in var(--duration-base) var(--ease-spring) both;
  --animate-stamp: stamp var(--duration-slow) var(--ease-enter) both;
  --animate-tick: tick var(--duration-fast) var(--ease-enter) both;
  --animate-pop: pop 1s var(--ease-responsive) 10;
  --animate-word-in: word-in var(--duration-slow) var(--ease-enter) both;      /* ya existía, ahora con tokens */
  @keyframes rise { from { opacity: 0; translate: 0 10px; } }
  @keyframes drop-in { from { opacity: 0; translate: 0 -14px; scale: 0.96; } }
  @keyframes stamp { from { opacity: 0; scale: 2.1; } 70% { scale: 0.94; } }
  @keyframes tick { from { opacity: 0.4; translate: 0 0.15em; } }
  @keyframes pop { 24% { scale: 1.14; } 48%, 100% { scale: 1; } }
  @keyframes word-in { from { opacity: 0; transform: scale(0.9); } }
}
@theme inline {
  --shadow-key: 0 var(--drop) 0 var(--color-edge);
  --shadow-key-sm: 0 var(--drop-sm) 0 var(--color-edge);
  --shadow-sticker: 0 0 0 2px var(--color-edge), 2px 5px 0 2px var(--color-edge);
}
.theme-dark {
  /* Escenario. Tabla 7.1, columna «Escenario», más --color-chart-1..8 en su paso vivo. */
  --color-canvas: #1f0d2e;  --color-surface: #2f1a45;  --color-fg: #fff6e9;  /* … */
}
:root {
  --duration-instant: 100ms;  --duration-fast: 150ms;  --duration-base: 240ms;  --duration-slow: 420ms;  --duration-epic: 900ms;
  --stagger: 100ms;
  --stroke: 0.1875rem;  --stroke-quiet: 0.125rem;  --drop: 0.375rem;  --drop-sm: 0.25rem;
  --geeky-sm: 4.5rem;  --geeky-md: 6rem;  --geeky-lg: 9rem;  --geeky-xl: 11rem;  --geeky-stage: 16rem;  --geeky-mark: 1.5rem;
  --reaction-lane: clamp(4.5rem, 6vw, 7.5rem);
  --font-emoji: "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif;
  --pattern-stripes: repeating-linear-gradient(-45deg, transparent 0 10px, rgb(14 5 23 / 0.1) 10px 20px);
}
/* Cita un color: se declara también en .theme-dark para que `var(--color-line)` se resuelva con el valor del escenario (7.2). */
:root, .theme-dark { --pattern-pegboard: radial-gradient(circle at center, var(--color-line) 1.3px, transparent 1.9px); }
.projector-root { --stroke: 0.3125rem;  --stroke-quiet: 0.1875rem;  --drop: 0.75rem;  --drop-sm: 0.5rem;  --radius-key: 1.625rem;  --radius-card: 2.5rem; }

@utility numerals { font-family: var(--font-display); font-variant-numeric: tabular-nums; font-stretch: 88%; }
@utility focus-ring { outline: 3px solid var(--color-focus); outline-offset: 3px; }
@custom-variant dark-ctx (&:where(.theme-dark, .theme-dark *));   /* sin cambio */

@layer components { /* reglas .geeky* de 9.4 y 9.6 */ }

@media (prefers-reduced-motion: no-preference) { [data-bar] { @starting-style { width: 0 !important; } } }
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    animation-duration: 0.001ms !important;  animation-delay: 0s !important;  animation-iteration-count: 1 !important;
    transition-duration: 0.001ms !important;  transition-delay: 0s !important;  scroll-behavior: auto !important;
  }
}
```

Material de la maqueta (carpeta temporal indicada en la cabecera):

| Archivo | Qué es |
|---|---|
| `tokens.mjs` | Fuente única de los valores de 7.1 y 7.3 |
| `contrast.mjs`, `color.mjs`, `contrast.out.md` | `node contrast.mjs` → 270 filas, 262 comprobadas, 0 fallos **[V]** |
| `mock.tpl.html`, `build.mjs`, `mock.html` | `node build.mjs` genera la maqueta con las fuentes del repo, el SVG real de Geeky y el logo real; 0 peticiones de red **[V]** |
| `shoot.mjs`, `shots/*.png` | `node shoot.mjs` (Playwright del repo): seis pantallas, dos hojas de componentes y dos comprobaciones a 360 × 640; 0 animaciones en curso al capturar, ningún texto fuera de su pantalla, ningún objetivo táctil bajo 44 px **[V]** |

Verificado al escribir este documento: valores y contraste de todos los tokens; maqueta en flujo sin solapes a 390 × 844 y 360 × 640; emoji en color con la pila `--font-emoji`; estructura actual de `Layout`, `theme.css`, `teamColors.ts`, `palette.ts`, `presence.ts`, `ParticipantPage` (tarjeta de actividad), `routes.tsx`, `main.tsx`, `playwright.config.ts`, `toPublicActivity` (los puntos del quiz son públicos) y los 52 slides del deck; que el renderizador SVG de Geeky Live acepta `currentColor`. Heredado de los informes de diseño y de sus revisiones, sin volver a ejecutar aquí: medidas de bytes, simulaciones del controlador y de la cola, barrido de frases contra localizadores, comportamiento de Playwright con `reducedMotion`. No ejecutado por nadie: las reglas de RTDB en el emulador, Geeky Live en un teléfono real, la app construida con estos tokens.

## Anexo E. Cambios tras la revisión final (2026-12-04)

Desviaciones respecto al texto de arriba que dejó la ola de arreglos tras la revisión de toda la rama y de las capturas reales. Una línea por cambio, con su motivo. Donde el cuerpo de la spec ya se corrigió, se indica.

**Geeky y director**
- 9.8 Cola, regla (6): un puesto de espera cuya señal ya no sonaría cuenta como libre, es decir, si al terminar la actual (`max(now, until)`) habrá pasado su `ttlMs`, no solo si ya lo pasó. Motivo: una señal que caducará antes de poder empezar nunca sonaría y no debe bloquear a una más nueva (Q1). La primera versión del arreglo solo miraba `now` y el e2e lo destapó: `cheerEnded` aún vigente por 300 ms descartaba la señal del slide y luego caducaba tras «Celebrar». Corregido en 9.8.
- 9.8 «La frase no muere con la acción»: la vida del globo se cuenta desde `sayAt` (inicio de la señal), no solo con el temporizador `balloonMs` del propio globo; `said` gana `at` y `GeekyDirection` gana `sayAt` opcional. Motivo: un montaje nuevo en otro hueco ya no repite una frase vieja (C1). Corregido en 9.8.
- 9.8 `baseMood`: la sala de espera del teléfono reposa `curious` en vez de `happy`; el proyector no cambia en la función. Motivo: el párpado inferior de `happy`, quieto a tamaño de teléfono, se leía como cansancio (V-telefono-13; la maqueta aprobada no lleva esa línea). Corregido en 9.8.
- 9.8 «De dónde sale cada evento» / 10.5: `cheerStarted` exige que la ronda no estuviera ya en el estado anterior. Motivo: mantener la garantía de que recargar a mitad de sesión no anuncia nada (M8). Corregido en 9.8.
- 9.8 fila `timerLast10`/`timeUp` y 10.8: un cruce que ya pasó al programar nunca se programa (antes se admitía si era de hace menos de 1500 ms). Motivo: la regla de la spec es que solo dispara un cruce observado (M9). Corregido en 9.8.
- Anexo B / 9.7 / restricción global «las 122 frases del Anexo B»: dos frases de fin de tiempo sustituidas («Ahí quedó el tiempo.», «Llegamos a cero.»). Motivo: «Suelta el lápiz.» y «Manos arriba del teclado.» no encajaban con los relojes de esta charla (M21). Corregido en el Anexo B.
- 9.8 fila `slideChanged`: `hint` también es falso en el slide de la tabla de puntos (misma regla que `isHintSlide` del teléfono). Motivo: Geeky aún podía señalar arriba sobre la tabla del teléfono (M30). Corregido en 9.8.
- 9.8 fila `timerLast10`/`timeUp` en el proyector: solo hay momentos del reloj en vivo; el cronómetro «Empezamos en» de la sala de espera ya no dispara frases de ejercicio. Motivo: M28, mitad del proyector (el teléfono ya lo hacía). Corregido en 9.8.
- 10.3 barra de reacciones: no se pinta mientras hay `cheer` en el estado y el reloj de servidor aún no se asentó (como mucho 3 s). Motivo: al recargar a mitad de una ronda la barra aparecía y desaparecía (segunda mitad de M8).

**Teléfono**
- 9.10 fila de slide: Geeky ya no va dentro de `SlideCard`; los slides de pista tienen un escenario (lg, globo debajo, centrado, con escenografía) justo tras la tarjeta y los demás una fila md/`end` tras ella. Motivo: V-telefono-3/4 y la maqueta; la pantalla más vista estaba vacía. Se mantienen un solo Geeky, decorativo, y nunca mientras se responde.
- 9.6 «Sin salto»: la reserva del globo en las filas sm/md del teléfono baja de 4 líneas a 2 (3 en `/join` compacto) y la caja se recorta un 25 % arriba y abajo. Motivo: quita la caja muerta de unos 100 px; a cambio, una frase de 3 líneas alarga la fila una línea mientras se ve.
- 11.1 tarjeta del slide: con actividad no se pinta si el slide no trae contenido para el teléfono, y si lo trae va sin la cinta del kicker. Motivo: V-telefono-2, una sola cinta y un solo titular.
- 11.1 actividad cerrada / veredicto del quiz: con resultados la pregunta es una línea pequeña dentro de la tarjeta de resultados (en el quiz, entre el veredicto y las barras, vía `caption` de `QuizResults`) en vez de un titular de 26 px; «La actividad se cerró» solo se oculta en un quiz revelado. Motivo: V-telefono-2, el veredicto quedaba al 61 % de la pantalla.
- 11.1 entradas tras recargar: opción múltiple, quiz y escala parten de la respuesta enviada (`own` en `MobileInputProps`) mientras la persona no toque nada. Motivo: C3, tras recargar la pregunta salía vacía aunque decía «Ya respondiste».
- 7.5 / 11.1 escenografía: ahora también en `/join` (solo el héroe grande) y en el escenario de pista en vivo (variante `phone-ended`); la de la sala de espera y la pantalla final se ancla al héroe; la cruz menta se oculta por debajo de 380 px. Motivo: V-telefono-4/7/10, colores vivos.
- 11.1 sala de espera: la ficha «Conectado» / «Reconectando…» va en la línea de la barra en vez de ser la primera fila del flujo; el bloque se centra en vertical. Motivo: V-telefono-6 y la maqueta.
- 11.1 pin: la cuadrícula del plano usa `line-strong` en vez de `line`; `themeContrast.test.ts` fija `line-strong` sobre `well` ≥ 3:1 en los dos contextos (271 filas, 263 comprobadas). Motivo: M15, `line` sobre `well` no llega a 3:1.
- 9.10 `/join`: el héroe compacto (md, `end`) también se usa tras un error, no solo con alto máximo de 700 px. Motivo: V-telefono-9.
- 11.1 «Enviar» tras responder sin cambios permitidos: sigue presente y deshabilitado, pero compacto y con borde `line`. Motivo: V-telefono-11.
- 10.4 envío del estado rápido: además de una escritura cada 1500 ms, las escrituras se encadenan a la confirmación con 1100 ms de separación tras ella. Motivo: M3.
- 11.1 sesión terminada: el bloque se centra en vertical. Motivo: V-telefono-15.
- 12.2 guía, sección 2: el slide de la tabla de puntos muestra la tabla en vez de «Mira la pantalla principal». Motivo: M30.

**Proyector**
- 9.10 hueco del Aplausómetro: Geeky va en un hueco nuevo `meter` (md, globo `end`) dentro de la franja del medidor, no en la barra de unión sin globo. Motivo: M29, las cuatro frases `projectorCheer` del Anexo B nunca se veían; sigue habiendo un solo Geeky, decorativo, nunca dentro de un `status` ni de un `timer`.
- 9.10 hueco `stage` («globo: ancho del hueco»): el hueco deja 2vw libres del borde físico y el globo usa 34 px en vez de 40, con `text-balance`. Motivo: sobrebarrido del proyector y líneas de dos palabras (V-proyector-3).
- 9.8 `baseMood`: el reposo de la sala de espera del proyector es `neutral` en vez de `happy` (excepción fuera de la función). Motivo: los párpados de `happy` se veían aburridos (V-proyector-4); la maqueta muestra a Geeky atento. El saludo y las llegadas siguen en `happy`.
- 9.8/9.10 sala de espera del proyector: además de la entrada y las llegadas, `lobbyEntered` se vuelve a ofrecer cada 15 s, como mucho 8 veces desde la última entrada o llegada. Acotado, no es un bucle sin fin (V-proyector-4).
- 11.2 Tabla de puntos: el nombre del primer puesto baja de 96 px según su largo (mínimo 1.3em); un empate arriba no lleva losa de acento y los puestos se numeran con empates; las barras de equipo se escalan contra el mejor promedio, no contra `maxPoints`; el cuerpo se alinea arriba y la letra se ajusta al alto. Motivo: V-proyector-1, 2, 7 y 8, C5 y la maqueta.
- 11.2 Panel de resultados lateral: título y resultados se encogen juntos para caber (mínimo 0.6) y el panel se centra en vertical. Motivo: C6 y V-proyector-5. Se conservan los ganchos del DOM.
- 11.2 Franja «Equipos formados»: también se va al cambiar de slide, no solo a los 20 s (V-proyector-8). Se conservan su rol y su texto exacto.
- 11.2/8.4 Ficha del reloj sin panel: el deck reserva a la derecha el ancho de la ficha mientras hay reloj; en 16:9 el slide solo se corre a la izquierda y en 4:3 se encoge un poco en vez de quedar bajo la ficha (M10).
- 7.5 confeti de «Celebrar» en el proyector: `--confetti-scale` sube a 2.6 (piezas de 26–68 px; antes 1.8, 18–47 px); siguen siendo 48 piezas como mucho (14). Motivo: V-proyector-10, a 1.8 aún se veía escaso desde el fondo de la sala. Corregido en 7.5.
- 7.6 cinta del slide en el proyector: `.slide-kicker` lleva `overflow-wrap: anywhere`. Motivo: segunda mitad de M16, la cinta se recortaba igual que la `Ribbon`.

**Herramientas (panel, reportes, inicio)**
- 11.2 (fila «Cargando proyector…») y 11.4 (`Layout`: `.theme-dark` solo en `/join` y `/s/*`): `/present/*` también es `theme-dark`. Motivo: objetivo 1 de la sección 2, sin destello blanco entre el splash ciruela y el proyector oscuro (M31).
- 11.6 textos nuevos: «Cierra la actividad para usar el Aplausómetro.», «Elegir archivo», «No pudimos cargar el panel.», «Tu charla, interactiva» y «Entra con el código que ves en la pantalla, o prepara y presenta tu charla.»; «Cargando…» en la cabecera reutiliza un texto existente. Motivo: V-6, V-12, M12 y V-15; `geekyLines.test` pasa, ninguno choca con el banco de Geeky.
- 11.3 (tarjeta de actividad: solo la acción siguiente en `primary`): la regla vale para todo el panel; «Siguiente», «Actualizar tabla» e «Iniciar m:ss» son `ghost` salvo cuando son la acción siguiente. Motivo: M13 y V-5, exactamente una acción siguiente primaria.
- 11.3 (casillas dentro de la tarjeta de actividad): con resultados o moderación a la vista, las casillas y «Notas privadas» van después de ellos. Motivo: V-3, resultados visibles en la primera pantalla a 1440 × 900.
- 11.3 (disposición del panel): con resultados privados o moderación, en laptop la zona bajo la isla se parte en dos columnas: actividad, moderación y resultados a la izquierda; notas y casillas a la derecha. Motivo: I2, votos y notas del momento en la primera pantalla. El orden en pantalla estrecha no cambia.
- 11.3 (moderación frente a resultados, I3): con un tipo moderado (nube, texto libre, entregas) la moderación va justo tras la tarjeta de actividad, con alto acotado en laptop (`lg:max-h-[24rem]`, la lista se desplaza dentro), y los resultados privados debajo; sin moderación, los resultados van justo tras la tarjeta. Motivo: aprobar es la tarea en vivo; con los resultados antes, cada aprobación hacía crecer la nube y empujaba la lista bajo el puntero, y 8 tarjetas de entregas la dejaban a unos 1500 px.
- 10.4 («tres cifras con su etiqueta», `li` con un solo nodo de texto): la cifra grande es contenido generado por CSS desde `data-count` con texto alternativo vacío, y la etiqueta visible la repite («2» / «Me perdí: 2»). Motivo: la composición más cercana a la maqueta que conserva el nodo de texto único.
- 11.3 fila «Reportes» (textos que se conservan): «Estado: Finalizada» pasa a la ficha «Finalizada» (ninguna prueba comprobaba el texto viejo); con 0 respuestas el reporte oculta los encabezados de grupo vacíos. Motivo: V-17 y V-16.
- Inicio (`/`): el `<h1>` deja de ser «Geek Slides» (ninguna prueba lo comprobaba). Motivo: V-15, la barra ya muestra el nombre.
- 11.3 tarjeta «Equipos»: «Formar equipos» y «Asignar a quienes no tienen equipo» son teclas `ghost` en vez de `primary`. Motivo: I1 y M13, una sola tecla primaria a la vez.
- 7.3 / 7.6 galería de entregas (`TeamGallery`): cada tarjeta lleva a la izquierda una franja decorativa en el color de su equipo con contorno `border-2 border-edge`. Motivo: V-herramientas-18, la galería del reporte eran ocho tarjetas lila iguales.
- 7.6 resultados del quiz en teléfono y panel: con un rótulo corto, «✓ Correcta» y «Tu respuesta» van en la línea del rótulo, antes de «conteo · %» (como ya pasaba en el proyector); si no caben, parten la línea. Motivo: V-herramientas-19, la fila correcta quedaba más alta que las demás.

**Marco (splash, movimiento)**
- 8.2 «crecer» / Anexo D: la regla es `@starting-style { width: 0 !important }` en vez de `width: 0`. Motivo: el ancho en línea gana a un estilo de partida normal y las barras no crecían desde 0. Corregido en 8.2 y en el Anexo D.
- 9.2 `index.html`: `html, body` ya no lleva el fondo del splash; lo lleva `html:has(#splash)` mientras existe el splash y después `theme.css` lo pone por ruta (claro en herramientas, `ink` = lienzo del escenario en `/join`, `/s/*` y el proyector). Motivo: las páginas claras mostraban el fondo oscuro del splash fuera de la página (M17). La garantía «sin destello» se mantiene. Corregido en 9.2.
- 9.2 `index.html`: el `<p>` de `<noscript>` tiene `id="splash-nojs"` y su regla vive en el `<style>` del splash (Atkinson con respaldo de sistema, `var(--splash-fg)` en vez de `#fff`); un `<noscript><style>` en `<head>` oculta `#splash-help`, y `#splash-help` usa Atkinson. Motivo: solape de los dos avisos (M7) y letra de la marca (V-telefono-14). Corregido en 9.2.
- 9.2 salida (b): las guardias se instalan al cargarse `src/app/splash.ts`, primer import de `main.tsx`, no solo en el cuerpo de `main.tsx`. Motivo: es la única forma de cubrir un módulo que lance al cargar, como promete la spec. `main.tsx` sigue llamando a `installSplashGuards()` antes de `createRoot`. Corregido en 9.2.

**Contenido**
- 12.1: la spec congelaba el deck («ninguna otra cosa cambia») con 20 slides con Geeky. Ahora: 19 (sin `equipos`), cuatro frases nuevas, textos de Wi-Fi, reconocimientos y kit visibles sin marcadores, cuerpo nuevo de `quiz-seguridad`, y textos de «Momentos», Wi-Fi, kit y reconocimientos en las notas de 8 slides. Motivo: el público nunca debe ver `[POR DEFINIR]`, las frases de Geeky no deben repetir el slide y las notas deben coincidir con la guía. Se conserva: un solo Geeky, decorativo, frases ≤ 90 caracteres sin subcadenas prohibidas, nunca dos acciones de bucle seguidas, ninguna instrucción que dependa solo de Geeky. Corregido en 12.1.
- 12.2: la guía añade más de lo que pide la tabla: cartel de Wi-Fi obligatorio, comprobar dónde va Geeky, volver a la ventana del proyector antes del Aplausómetro, los conteos que vuelven al regresar a un slide, marcadores solo en las notas. Son añadidos; nada contradice la tabla.
- 16: la vuelta atrás del README ahora tiene orden, tres comandos y cuatro efectos visibles (la spec daba dos efectos y ningún orden); el paso 6 de la prueba de humo se redacta como comprobación. Corregido en 16 (copiado del README).

**Pruebas**
- 15.3, última línea («Las esperas añaden unos 6 s»): ahora unos 2.7 s; las esperas que solo separaban escrituras se sustituyeron por envejecer el `at` del nodo (M24). Cada una de las tres separaciones se sigue midiendo con una espera real y cada `uid` se usa en una sola prueba.
- 15.5 paso 11 de `interactividad.spec.ts`: se quitó la espera a que el Geeky del proyector esté en reposo antes de «Anterior» (se había añadido solo por Q1, ya corregido en `cueQueue.ts`): la señal del slide entra aunque el puesto de espera lo ocupe una señal caducada.
- Esperas de reposo de Geeky en e2e y capturas: se espera `[data-geeky]:not([data-awake])`, no `data-action="idle"`. Motivo: `data-action` pasa a `idle` al vencer la señal en la cola, pero el actor sigue despierto hasta unos 1.7 s más (asentado y parpadeo de reposo); por eso las capturas de `/join` salían con los párpados cerrados (C2). `geeky-motion.spec.ts` ya usaba `data-awake`.

**Pulido final (2026-12-04, después de la revisión visual 2)**
- 9.6 «Tiempo en pantalla» y 9.8 / 9.10: en la sala de espera del proyector y en la del teléfono, y solo en ellas, el globo queda fijo en reposo hasta que la frase siguiente lo sustituye o se retira al cambiar de ámbito, en vez de durar `balloonMs`. Mecanismo: `GeekyBalloon` `hold`, `Geeky` `balloonHold` y `GeekyDirection` `balloonHold?`, que ponen `useProjectorGeeky` y `usePhoneGeeky` con `screen === "lobby"`. La ronda del proyector sigue finita (8 ofertas cada 15 s desde la entrada o la última llegada) y la última frase se queda; en el teléfono no hay ronda. Un globo quieto no es movimiento: no cambia ningún tope. Motivo: dictamen del coordinador sobre juicio-2 (V-proyector-4, V-telefono-3 y «Lo que sigue débil» 1).
- 9.10, hueco `stage` (complementa la línea de este anexo sobre el globo de 34 px): el globo `above` lleva un ancho mínimo `min(14ch, 100%)` del hueco y relleno lateral de 0.5em en vez de 0.7em. Motivo: a 1920 con el carril de reacciones el hueco deja 253 px y «Hola. Qué bueno verlos.» salía en 3 renglones; ahora sale en 2. El globo nunca sale del hueco.
- 10.7 / 11.2: las filas de equipos van por promedio, de mayor a menor, y a igual promedio por número de equipo, en el proyector, el teléfono y la vista previa del presentador. «Los nombres y el orden salen de `state.teams`» se lee como el número «Equipo N», que se conserva. Motivo: N1 de juicio-2 y la maqueta aprobada.
- 11.2 (corrige la línea de este anexo «un empate arriba no lleva losa de acento»): con un empate arriba, cada líder empatado lleva una fila amarilla (`accent`, texto en tinta), todas idénticas y del tamaño de una fila normal; nadie lleva la losa grande. Motivo: N1, tras el primer quiz la pantalla perdía su único bloque de color fuerte.
- 11.2 / 7.2, solo en el proyector (`stage`): con pocas filas, las filas reparten unos 15em de alto (tope 4.2em), la pista de la barra crece de 1em hasta 1.5em y, con 5 equipos o menos, cada equipo conserva su fila con borde. Con 8 equipos y 5 personas no cambia nada. Motivo: N1, media tarjeta quedaba vacía.
- Rótulo de equipo: espacio de no separación tras el «·» (`Equipo N · Nombre`); el texto visible es el mismo. Motivo: N6.
- 7.5 / 8.3, confeti de «Celebrar»: ya no cae «hacia arriba y al centro». El 62 % cae en los márgenes (2–14 % del borde) y el resto en la columna del texto con opacidad 0.5 (clase `opacity-50` quietas, 0.5 en los fotogramas en vuelo). Mismo número de piezas, tiempos y regla de movimiento reducido. Motivo: N4.
- 11.1 sala de espera del teléfono: el bloque vuelve a anclarse arriba en vez de centrarse en vertical; deshace la línea de este anexo «el bloque se centra en vertical». Motivo: N3, unos 380 px de puntos vacíos entre la barra y Geeky.
- 9.6 / 11.1 globo del héroe de la sala de espera y del fin del teléfono: `text-balance` y un ancho medido igual a su línea más larga (`useFitBalloon`). Motivo: N3, el globo salía medio vacío.
- 7.5 confeti de la sala de espera del teléfono: las piezas 4 y 5 (cruz menta y barra rosa) se desvanecen mientras se ve el globo (solo opacidad, `--duration-base`, `motion-safe`). Motivo: N3, una pieza medio tapada se leía como una mancha.
- 10.4 / 11.1 fila «Avisar al presentador»: por debajo de 380 px es una rejilla de tres teclas iguales, texto de 15 px que parte dentro de la tecla si hace falta; el alto mínimo sigue en 48 px. Motivo: N5, «Listo» bajaba solo a una segunda fila.
- 11.1 «Enviar» tras responder sin cambios permitidos: la versión de este anexo («compacto y con borde `line`») pasa a ser una fila de pie con la nota a la izquierda y una tecla de 44 px a la derecha (transparente, borde `line`, texto `muted`, sin sombra ni hundido). Sigue presente y deshabilitado. Motivo: V-telefono-11, aún se leía como un bloque sobre «Respuesta recibida».
- 11.1 pantalla final del teléfono: sin tarjeta; el texto es un titular de 40 px (`text-pretty`). Motivo: V-telefono-15, era una tarjeta lisa sin marca ni color propio.
- 7.9 logo: el logo de GuateGeeks está ahora en la pantalla final del teléfono (10rem, centrado bajo el texto); la tabla de 7.9 no tenía fila para esta pantalla. Se carga en su propio chunk (`React.lazy`, compartido con el proyector) con un hueco de su misma proporción mientras llega. Motivo: V-telefono-15 y el presupuesto de la entrada (14).
- 7.5 escenografía de la pantalla final del teléfono: tres bloques en vez de dos (el tercero al pie, variante `phone-ended-foot` de `Scenery`) y dos piezas de confeti quietas; 7.5 solo permitía confeti en las salas de espera. Nunca bajo texto ni detrás de Geeky, y como mucho tres bloques. El grupo queda algo por encima de la mitad (`pb-28`). Motivo: V-telefono-15, la pantalla no tenía color propio.
- 7.5 / 11.1 `/join` en modo bajo (360 × 640, y siempre tras un error): en vez de ninguna escenografía, un solo bloque, el lila de `phone-ended`, que asoma por el borde derecho junto al rótulo «Geek Slides» (x ≥ 282 px, y 92–226 px a 360 × 640); el disco se oculta porque quedaría detrás de Geeky. Comprobado en captura, también con el aviso de error. Motivo: V-telefono-10, la pantalla corta no tenía color.
- 7.5 / 11.3: el inicio (`/`) lleva una isla `.theme-dark` con tres bloques de color, aunque el inicio no está en la lista de escenografía de 7.5 y 11.3 dice que las herramientas no la llevan. Se cumplen todas las reglas de los bloques: tres como mucho, contorno `edge`, giro entre −9° y +6°, salen por un borde, nunca bajo texto, capa `aria-hidden` recortada y quietos.
- 11.6: dos textos nuevos, «Así funciona» y «Tu público vota, pregunta y aplaude desde su teléfono, y el proyector lo muestra al momento.». Ninguno choca con un localizador de e2e.
- 11.3 «Estado de la sala»: las fichas encendidas son islas `.theme-dark` con el sol del escenario y tinta. La etiqueta visible sale de `data-label`; el nodo de texto «Etiqueta: N» sigue como nombre accesible y localizador, pero no se pinta.
- 7.3 / 7.6 galería de entregas: una banda de cabecera llena del color del equipo con filo `edge` debajo sustituye a la franja lateral de este anexo. La tecla del número va invertida (tinta con la cifra en el color del equipo) y el contorno de la tarjeta es `edge` en vez de `line`.
- Disposición del panel (línea I3 de este anexo): en las actividades sin moderación, los resultados privados encabezan la columna derecha con las notas debajo, y las casillas vuelven a la tarjeta de actividad. La disposición con moderación no cambia.
- 7.6 resultados del quiz en teléfono y panel (amplía la línea de este anexo «con un rótulo corto»): «✓ Correcta» y «Tu respuesta» van dentro del elemento del rótulo sea cual sea su largo (prop `inlineTags` de `BarRow`, que pasa `QuizResults`); «Más votada» sigue bajando a su línea con un rótulo largo. Motivo: V-herramientas-19, con «Describir la situación sin tus datos» la etiqueta seguía en otra línea.
- 14 presupuesto de la entrada: el inicio (`/`) es una ruta `lazy` en su propio chunk (`src/pages/HomePage.tsx`, con `PresenterLoading` como espera; si el chunk no llega, el error sube a `RootError`). El límite de 424 000 B no cambia; tras el pulido la entrada pesa 423 486 B gzip. Motivo: el primer `check:bundle` de la compuerta dio 426 578 B (logo en la entrada e inicio nuevo); los teléfonos entran por `/join` y no necesitan el inicio.
