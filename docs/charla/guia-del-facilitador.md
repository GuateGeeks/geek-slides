# IA en tus manos: guía del facilitador

Experiencia presencial de GuateGeeks: **180 minutos, 40 personas de 18 a 40 años, ocho equipos de cinco**. Cada asistente participa solo con su teléfono. Geek Slides conduce la sesión con la presentación [`presentaciones/ia-en-tus-manos.json`](../../presentaciones/ia-en-tus-manos.json).

Esta guía está pensada para quien conduce el taller por primera vez. Adapta el documento de trabajo original («IA en tus manos: de consumidor a creador»). La agenda, la rúbrica y los guiones son recomendaciones, no decisiones confirmadas. Lo que aún falta decidir aparece como **[POR DEFINIR: …]** en las notas del panel y en la sección [Por definir](#por-definir): el público nunca lo ve, y los slides se leen bien sin esos datos.

## 1. Qué hace la app y qué sigue siendo externo

**Geek Slides hace** (sustituye a Slido y a Google Forms en este taller):

| Qué | Dónde |
|---|---|
| Unirse con QR o código, alias opcional | Teléfono (`/join`) y barra inferior del proyector |
| Mostrar el slide, las instrucciones y los enlaces de cada momento | Proyector y teléfono |
| Encuestas: opción múltiple, nube de palabras, escala, plano de puntos | Teléfono → panel → proyector |
| Cinco quiz con puntos (unos 30 segundos cada uno; dos de repaso al volver de la pausa) y tabla de puntos | Teléfono → proyector |
| Respuestas abiertas moderadas | Teléfono → panel (moderación) → proyector |
| Formar los ocho equipos al azar y mostrar a cada persona su equipo y su misión | Panel → teléfono |
| Recibir el enlace del póster o prototipo de cada equipo y proyectarlo como galería con QR | Teléfono → panel → proyector |
| Voto del público entre equipos (sin votar por el propio) | Teléfono → proyector |
| Cronómetro visible en proyector y teléfonos; reloj de ritmo («Vas en 37 min · plan 35») | Panel |
| Comparar la confianza del inicio con la del cierre | Proyector |
| Reporte de la sesión y exportación CSV/JSON | `/reports` |
| **Geeky**, la mascota de GuateGeeks, acompaña: aparece mientras carga la página, en las salas de espera, al confirmar una respuesta, en el veredicto del quiz, en los errores y en el cierre | Teléfono y proyector |
| **Reacciones:** cinco emoji fijos, sin texto, que flotan en la pantalla grande | Teléfono → proyector |
| **Estado rápido:** «Tengo una pregunta», «Me perdí» o «Listo» | Teléfono → panel (solo conteos) |
| **Aplausómetro:** un botón gigante de aplauso durante 10 o 20 segundos y un medidor con el pico de la ronda | Panel → teléfono → proyector |
| **«Celebrar»:** confeti, una vez, en el proyector y en los teléfonos | Panel |
| Tabla de puntos también en el teléfono, con el equipo de la persona marcado «Tu equipo» | Teléfono |

**Sigue siendo externo** (la app solo pone un botón que lo abre en otra pestaña):

| Herramienta | Para qué | Bloque |
|---|---|---|
| [Quick, Draw!](https://quickdraw.withgoogle.com/) | Juego de reconocimiento de dibujos | Parte 2 |
| [ChatGPT](https://chatgpt.com/) y [Gemini](https://gemini.google.com/) | Escribir, mejorar y comparar instrucciones | Parte 3 y reto |
| [Perplexity](https://www.perplexity.ai/) | Investigar con enlaces a fuentes | Parte 4 y reto |
| [Canva](https://www.canva.com/) | Póster o tarjeta digital | Reto |

La disponibilidad, los límites, las cuentas que piden, el idioma y su funcionamiento en Guatemala **pueden cambiar**: compruébalos en Android y en iPhone antes del evento. Esta guía no da cifras de planes gratuitos a propósito; que una herramienta tenga versión gratuita no significa que todas sus funciones lo sean. Nadie debe tener que comprar ni instalar nada para participar.

**No existe** un «pasaporte digital» con progreso y retos: era una idea futura del documento original. La tabla de puntos de los quiz y el voto por equipos son lo único que puntúa dentro de la app; la rúbrica del jurado va en papel (sección 6). El Aplausómetro **no puntúa**: su pico no se guarda, no suma a ningún equipo y no decide nada.

Geeky es compañía, no un canal de avisos: ninguna instrucción depende de lo que dice Geeky. Si no se mueve, no aparece o no habla, no se pierde ninguna instrucción (sección 8).

## 2. Las tres pantallas

- **Proyector** (`/present/<sesión>`): el slide en grande, una idea por pantalla. Abajo, siempre, la dirección, el código y un QR pequeño. Arriba a la derecha, el cronómetro: se pone ámbar con 2 minutos o menos, rojo al final y muestra «¡Tiempo!». Los resultados aparecen al publicarlos. A la **izquierda** hay un carril por donde flotan las reacciones (mientras están encendidas, el slide se corre un poco para dejarlo libre: nunca cruzan el texto). **Geeky** va a la **derecha** del slide o, cuando no cabe, hay resultados o hay medidor, **en la barra** inferior; en los slides que lo traen en el JSON hace un gesto y dice una frase corta al entrar, **solo cuando está a la derecha del slide**: en la barra es pequeño, no dice nada y cambia los gestos con objetos por un asentimiento. Que quepa a la derecha depende de la pantalla (sección 3). El medidor del Aplausómetro, cuando lo lanzas, ocupa la quinta parte inferior de la pantalla.
- **Teléfono**: el título del slide, las instrucciones paso a paso, los botones a herramientas externas y, debajo, la pregunta del momento. Cuando hay equipos, arriba aparece el equipo de la persona y la tarjeta «Tu misión». En los slides sin nada que hacer dice «Mira la pantalla principal» (en el de la tabla de puntos no: ahí muestra la tabla). Con la sesión en vivo, abajo queda la **barra de reacciones** (Aplauso, Me encanta, Me da risa, Me sorprende, Buenísimo): **no aparece mientras se responde** una actividad abierta, ni durante un Aplausómetro, ni en la sala de espera. Al final de la página está **«Avisar al presentador»**, con «Tengo una pregunta», «Me perdí» y «Listo»: se marca uno, vale para el slide en que se marcó y se suelta solo al cambiar de slide; si se vuelve a ese slide, aparece marcado otra vez (y vuelve a contar en el panel). En el slide de la tabla de puntos el teléfono muestra la misma tabla.
- **Panel del presentador** (`/control/<sesión>`, en tu laptop o tableta, **no** en el proyector): slide actual y siguiente, **Notas privadas** con el guion de cada slide, la actividad con sus botones, moderación, el cronómetro, el ritmo, la lista de slides con su minuto planificado y la tarjeta de equipos. En el lateral, debajo de Cronómetro y solo con la sesión en vivo, están **«Momentos»** («Aplausómetro 10 s», «Aplausómetro 20 s», «Terminar ahora», «Quitar medidor» y «Celebrar») y **«Estado de la sala»** (cuántas personas marcaron cada aviso en el slide actual, y «Limpiar»). En la tarjeta de la actividad, junto a los otros interruptores, la casilla **«Reacciones en el proyector»**.

Gestos que vas a repetir:

- **Siguiente / Anterior** (o las flechas ← →). Saltar a cualquier slide: tócalo en la lista de slides.
- **La actividad se abre sola** al llegar a su slide. «Cerrar actividad» la detiene; «Publicar resultados» la muestra en el proyector y en los teléfonos. Con «Resultados en vivo en el proyector» encendido (viene así), lo publicado se actualiza solo.
- **Quiz:** el quiz se abre al llegar al slide, sin límite propio. Lee la pregunta y pulsa **«Iniciar 0:30»** en Cronómetro: la cuenta atrás de 30 segundos aparece en el proyector y en los teléfonos. Publicar los resultados **cierra** el quiz solo y cada teléfono ve «¡Correcto!» o «La respuesta era …». Si vuelves a un quiz ya publicado, entra cerrado (nadie puede responder después de ver la correcta).
- **Cronómetro:** en los slides con tiempo sugerido verás «Iniciar m:ss»; también hay 1, 2, 5 y 10 minutos y «Detener». **Sigue corriendo aunque cambies de slide** (los bloques de trabajo lo aprovechan).
- **Aplausómetro** (en «Momentos»): «Aplausómetro 10 s» (o «20 s») pone en cada teléfono un botón gigante, «¡Aplaude!», y en el proyector un medidor que sube con los toques de la sala y marca el pico de la ronda. Al acabarse el tiempo, o con «Terminar ahora», el botón desaparece de los teléfonos y el pico **se queda en pantalla** hasta que pulses **«Quitar medidor»** o cambies de slide. No se puede lanzar con una actividad abierta (el botón sale deshabilitado). Como tapa la parte baja del slide, lánzalo en slides con poco texto. Es independiente del cronómetro.
- **«Celebrar»** (en «Momentos»): confeti una sola vez en el proyector y en todos los teléfonos. Solo con la sesión en vivo.
- **Reacciones:** vienen encendidas. La casilla «Reacciones en el proyector» las apaga (dejan de verse y la barra desaparece de los teléfonos) y las vuelve a encender.
- **Estado de la sala:** tres conteos del slide actual. «Limpiar» los pone a cero y suelta lo que cada persona tenía marcado.

## 3. Lista de preparación

### Semanas antes

- [ ] Definir fecha, sede y perfil del público; ajustar ejemplos si se conoce mejor la audiencia.
- [ ] Pedir a la sede el **nombre de la red Wi-Fi y la contraseña**. La presentación no los trae: el slide «Cómo participar» y los teléfonos dicen «la red y la contraseña están en el cartel de la sala».
- [ ] Rellenar los **[POR DEFINIR]** de las notas de la presentación (sección [Por definir](#por-definir)) y volver a importar el JSON.
- [ ] Probar Quick, Draw!, ChatGPT, Gemini, Perplexity y Canva desde Android y iPhone: acceso, cuentas, límites e idioma. Preparar alternativas sin registro cuando se pueda.
- [ ] Probar que un equipo puede crear un **prototipo** con Gemini (Canvas) o ChatGPT (canvas) desde un teléfono y compartirlo con un enlace que se abra en otro teléfono. Los menús de estas herramientas cambian: anota dónde están para explicarlo.
- [ ] Preparar el plan B de Quick, Draw!: algunos ejemplos de dibujos (capturas o en papel) para discutir si el sitio no carga.
- [ ] Revisar la afirmación de práctica del slide «Lo dice un estudio». Es **ficticia a propósito**: ni el Instituto Ceiba de Estudios Digitales ni el estudio existen. Búscala tú antes del evento para confirmar que no coincide con nada real; si la cambias, mantén una cifra redonda y una fuente inventada que se pueda buscar sin éxito.
- [ ] Preparar el kit digital (plantilla de prompt, ejemplos, lista de herramientas, guía breve de verificación y privacidad, misiones adicionales y un formulario de retroalimentación si se quiere), con enlace corto y QR. No incluir datos personales de asistentes.
- [ ] Confirmar jurado y reconocimientos; imprimir la hoja del jurado (sección 6), una por jurado.
- [ ] Personal: una persona facilitadora principal y dos de apoyo.
- [ ] Con quien administra el sitio: **desplegar** esta versión (Geeky, reacciones, Aplausómetro) siguiendo el orden de la sección [«Despliegue de la Entrega 4» del README](../../README.md#despliegue-de-la-entrega-4): primero las reglas de la base de datos, después las funciones, después la web, sin ninguna sesión en vivo. **Solo entonces**, desde una pestaña recargada, **volver a importar** `presentaciones/ia-en-tus-manos.json`: los gestos y las frases de Geeky van en el JSON, y una presentación importada antes no los trae.

### El día antes o la mañana del evento

- [ ] En `https://geek-slides.web.app`, entra con tu cuenta, pulsa «Importar presentación (JSON)» y elige `presentaciones/ia-en-tus-manos.json`. Si cambiaste algo, vuelve a importarlo: se guarda como versión nueva.
- [ ] **Ensayo con 2–3 teléfonos:** crea una sesión de prueba, únete desde los teléfonos y recorre todo el mazo: responde cada tipo de actividad, pulsa «Formar equipos», entrega un enlace, vota y mira la tabla de puntos. Finaliza y borra esa sesión de prueba desde su reporte.
- [ ] Wi-Fi probado con al menos 40 teléfonos a la vez y una conexión de respaldo.
- [ ] Proyector: en la computadora del proyector, pulsa «Abrir proyector» en el panel (o abre `/present/<sesión>` con la misma cuenta) y ponlo en **pantalla completa**. Comprueba que el texto se lee desde el fondo de la sala y que el QR se escanea desde las primeras filas.
- [ ] **Geeky en el proyector:** pulsa Iniciar en la sesión de prueba. En la portada, Geeky debe aparecer **grande, a la derecha del slide**, y decir su frase. Si sale pequeño en la barra inferior, la pantalla no deja margen a la derecha (4:3 o poca resolución) y ninguna frase de los slides se verá: usa una salida 16:9 de 1280 × 720 o más, en pantalla completa. Si no se puede, el taller funciona igual: ninguna instrucción depende de Geeky.
- [ ] **En la computadora del proyector** (la misma que se usará ese día, con su navegador): abre una sesión de prueba, manda las **cinco reacciones** desde un teléfono y comprueba que **salen en color**. Si alguna sale como un dibujo de contorno en blanco y negro, a esa máquina le falta una fuente de emoji en color: prueba con otro navegador o con otra computadora. En esa misma sesión lanza un **«Aplausómetro 10 s»** y pulsa **«Celebrar»**.
- [ ] Ensaya con la sala **iluminada como estará** durante el evento: los colores, las reacciones y el medidor deben leerse desde el fondo con esa luz.
- [ ] **Ensaya la demo «De idea a app en 3 minutos»** (minuto 85) en la computadora del proyector, con la cuenta que vas a usar: la instrucción está en las notas y en los teléfonos. Deja el resultado abierto en una pestaña como plan B.
- [ ] Panel en otro dispositivo (laptop o tableta), con las notas visibles.
- [ ] Electricidad y cargadores al alcance; una mesa o zona por equipo con su nombre (Emprende, Antiestafas, Turismo, Aprende, Residuos, Entrevista, Convivencia, Comunidad).
- [ ] **Cartel del Wi-Fi** con el nombre de la red y la contraseña, visible desde toda la sala (cartel o pizarra). Es obligatorio: el slide «Cómo participar» y los teléfonos remiten a él, y la sala de espera del proyector no muestra la red. Anota los datos también en las notas de ese slide para leerlos en voz alta.

### Al abrir puertas

- [ ] Crea la sesión real (no reutilices la del ensayo). El proyector muestra la sala de espera con QR, dirección, código y «N conectados».
- [ ] Las personas de apoyo ayudan a entrar; el alias es opcional.
- [ ] Cuando la mayoría esté dentro, pulsa **Iniciar**.

## 4. Agenda minuto a minuto

Las notas de cada slide (en el panel) traen el guion, qué pulsar (también los Momentos: Aplausómetro, «Celebrar» y «Estado de la sala») y el plan B. Avisa siempre cuando queden 2 minutos de un trabajo en grupo (el cronómetro se pone ámbar).

| Min | Slide | Qué pasa | Qué tocar en el panel |
|---:|---|---|---|
| **0** | **Bienvenida (0–10)** | | |
| 0 | IA en tus manos | Portada y bienvenida | Iniciar |
| 1 | Hoy, en tres horas | Qué vamos a hacer; objetivos en el teléfono | Siguiente |
| 2 | Cómo participar | Wi-Fi, QR, alias opcional; tres minutos para que entren quienes llegan tarde | Siguiente |
| 5 | La IA en una palabra | Nube de palabras | Moderación (o aprobar automáticamente solo aquí) · Publicar |
| 7 | Tu confianza hoy | Escala 1–5 (se compara al cierre) | Publicar es opcional |
| 8 | ¿Dónde estás tú? | Plano: uso × confianza | Publicar resultados |
| **10** | **IA en simple (10–20)** | | |
| 10 | Parte 1 · IA en simple | Separador | Siguiente |
| 11 | ¿Qué hace un asistente de IA? | Explicación breve | Siguiente |
| 13 | ¿Verdadero o falso? | Quiz 1 (100 puntos) | Leer la pregunta · Iniciar 0:30 · Publicar resultados |
| 15 | ¿Qué mejora más una respuesta? | Quiz 2 | Igual |
| 17 | Reglas del taller | Participación y privacidad | Siguiente |
| **20** | **Quick, Draw! (20–35)** | | |
| 20 | Parte 2 · ¿Puede la IA adivinar tu dibujo? | Separador | Siguiente |
| 21 | A dibujar | Juego individual | Iniciar 6:00 |
| 28 | ¿Cuántos adivinó? | Opción múltiple | Publicar resultados |
| 30 | ¿Por qué falló? | Texto libre | Aprobar 4–6 · Publicar |
| 33 | La idea | Frase de cierre | Siguiente |
| **35** | **Tu cerebro + IA (35–55)** | | |
| 35 | Parte 3 · Tu cerebro + IA | Separador | Siguiente |
| 36 | Primer intento | Pedir una idea a ChatGPT o Gemini | Iniciar 4:00 |
| 41 | Una instrucción completa | Plantilla y ejemplo para copiar | Siguiente |
| 43 | Segundo intento | Mejorar y comparar | Iniciar 7:00 |
| 50 | Tu mejor cambio | Texto libre | Aprobar 4–6 · Publicar |
| 53 | ¿Qué ingrediente ayudó más? | Opción múltiple (hasta 2) | Publicar resultados |
| **55** | **Verificar (55–70)** | | |
| 55 | Parte 4 · No todo lo que dice la IA es cierto | Separador | Siguiente |
| 56 | Lo dice un estudio | Afirmación de práctica (ficticia; no lo reveles aún) | Siguiente |
| 57 | ¿Le crees? | Opción múltiple | Publicar resultados |
| 58 | Investiga | Buscar la fuente en Perplexity o un buscador | Iniciar 5:00 |
| 63 | ¿Qué encontraste? | Texto libre | Aprobar 4–6 · Publicar |
| 66 | Era material de práctica | Revelación | Siguiente |
| 67 | Antes de creer o compartir | Cuatro pasos para verificar | Siguiente |
| 68 | Te llegó un correo del banco | Quiz 3 (privacidad) | Leer la pregunta · Iniciar 0:30 · Publicar resultados |
| **70** | **Pausa (70–80)** | | |
| 70 | Volvemos en 10 minutos | Pausa | Iniciar 10:00 |
| **80** | **Repaso (80–84)** | | |
| 80 | Repaso relámpago | Quiz 4 (Quick, Draw!), para reactivar la sala | Leer la pregunta · Iniciar 0:30 · Publicar resultados |
| 82 | Una cifra con enlace | Quiz 5 (verificar) | Igual |
| **84** | **El reto (84–97)** | | |
| 84 | Parte 5 · Una solución para Guatemala | Separador | Siguiente |
| 85 | De idea a app en 3 minutos | Demo en vivo: una instrucción se vuelve una mini app (quiz antiestafas) | Nada en el panel: la demo va en Gemini o ChatGPT |
| 90 | Formamos equipos | Equipos al azar y cinco roles | **Formar equipos** (tarjeta Equipos) |
| 92 | Ocho misiones | Una misión por equipo | Siguiente |
| 94 | Qué entregan | Póster o prototipo, fuente, riesgo, pitch | Siguiente |
| 96 | Cómo se valora: 20 puntos | Rúbrica y voto del público | Siguiente |
| **97** | **Investigar (97–118)** | | |
| 97 | Investigar e idear | Trabajo en equipo; deciden póster o prototipo | Iniciar 21:00 · mirar «Estado de la sala» cada pocos minutos |
| 108 | ¿Cómo va tu equipo? | Pulso (el cronómetro sigue) | Mirar resultados en el panel; enviar apoyo |
| **118** | **Crear (118–140)** | | |
| 118 | Crear su propuesta | Póster en Canva, prototipo con IA o tarjeta de texto | Iniciar 21:00 · mirar «Estado de la sala» cada pocos minutos |
| 128 | Prepara tu pitch | Guion de 60 s (el cronómetro sigue) | Siguiente |
| 133 | Entreguen su propuesta | Enlace por equipo (el cronómetro sigue hasta el 139) | Moderación: abrir y aprobar cada enlace · Publicar |
| **140** | **Presentaciones (140–156)** | | |
| 140 | 60 segundos por equipo | Ocho pitches; el jurado puntúa; aplauso medido tras cada uno | Por cada equipo: Iniciar 1:00 · al terminar, volver a la ventana del proyector si mostrabas un póster o prototipo · «Aplausómetro 10 s» · comentar el pico · «Quitar medidor» |
| **156** | **Votación (156–165)** | | |
| 156 | Vota por tu favorita | Voto entre equipos | Publicar resultados |
| 160 | Tabla de puntos de los quiz | Mejores 5 («Participante N») y promedio por equipo; Geeky celebra solo al aparecer la tabla | Revisar la vista previa · «Mostrar alias en la tabla del proyector» si todos son apropiados · Actualizar tabla si hace falta |
| 161 | Reconocimientos | Jurado y público | «Celebrar» al anunciar cada reconocimiento · Siguiente |
| **165** | **Cierre (165–180)** | | |
| 165 | Tu confianza ahora | Escala comparada con el minuto 7 | Publicar resultados |
| 168 | ¿Qué te llevas? | Texto libre | Aprobar 4–6 · Publicar |
| 172 | ¿Qué tal estuvo? | Escala 1–5; última pregunta del taller | Publicar es opcional |
| 175 | Llévate el kit | Plantilla, cómo pedir una mini app, pasos y enlaces en el teléfono | Siguiente |
| 179 | La IA, en tus manos | Cierre | «Celebrar» una vez · Finalizar sesión cuando ya no esperes respuestas |

**Si vas atrasado** (el reloj de ritmo lo dice): recorta explicaciones, no actividades. Lo primero que se puede acortar: las lecturas en voz alta de los textos libres, el slide «¿Cuántos adivinó?» y la segunda instrucción de la demo «De idea a app». No recortes el tiempo de trabajo en equipo ni las presentaciones.

### Momentos: Aplausómetro, «Celebrar» y «Estado de la sala»

- **Min 140 (`pitches`), por cada equipo:**
  1. **«Iniciar 1:00»** y el equipo presenta.
  2. Al terminar, si estabas mostrando su póster o prototipo, vuelve primero a la ventana del proyector (pantalla completa): con otra ventana delante no se ven ni el medidor ni las reacciones. Luego **«Aplausómetro 10 s»**: los teléfonos muestran el botón de aplauso y el proyector el medidor.
  3. Comenta el pico como «cuánto ruido hicimos». **No es un puntaje ni decide nada**: no es un voto, no se guarda y no se compara entre equipos como resultado. Decide el jurado con su hoja (sección 6); el reconocimiento del público sale del voto del minuto 156.
  4. **«Quitar medidor»** y pasa al siguiente equipo.
- **Min 160 (`puntos`):** Geeky celebra solo al aparecer la tabla; no hay que pulsar nada para eso. Los teléfonos ven la misma tabla con su equipo marcado.
- **Min 161 (`reconocimientos`):** **«Celebrar»** al anunciar cada reconocimiento.
- **Min 179 (`cierre`):** **«Celebrar»** una vez, antes de finalizar la sesión.
- **Bloques de trabajo (min 90 y 115):** mira **«Estado de la sala»** cada pocos minutos. «Listo» te dice cuánta gente terminó; «Me perdí», que hay a quién acercarse. El panel muestra cuántas personas, no quiénes: pide a las personas de apoyo que recorran las mesas. Los conteos son del slide actual y vuelven a cero al cambiar de slide; si vuelves a un slide ya visitado, reaparecen los avisos que se marcaron ahí («Limpiar» los borra).

## 5. Moderación

- **Por defecto, cada texto, palabra y enlace necesita tu aprobación** antes de verse en el proyector o en los teléfonos. Llegan como pendientes a la sección de moderación del panel: «Aprobar» u «Ocultar». Solo cuenta lo aprobado.
- Se modera **la actividad del slide actual**. Para moderar una anterior, vuelve a su slide.
- No hace falta aprobar todo en los textos libres: aprueba 4–6 respuestas variadas y concretas, publica y léelas. Oculta lo ofensivo y cualquier dato personal (nombres completos, teléfonos, DPI, cuentas).
- **«Aprobar textos automáticamente»** hace que lo que llegue **a partir de ese momento** entre aprobado; lo pendiente sigue pendiente. Conviene encenderlo solo cuando el volumen es alto y el riesgo bajo: típicamente la **nube de palabras** del minuto 5 (40 palabras sueltas). Apágalo al salir del slide. **Déjalo apagado** en las respuestas abiertas de verificación y, sobre todo, en **«Entreguen su propuesta»**: cada enlace debe abrirse y revisarse antes de proyectarlo.
- Una respuesta oculta sigue oculta aunque su autor la edite.
- **Alias en la tabla de puntos:** los alias los escribe cada asistente al unirse y no pasan por moderación. Por eso la tabla del proyector muestra a todos como «Participante N» hasta que enciendas **«Mostrar alias en la tabla del proyector»** (en el panel, en el slide de la tabla). Antes, revisa los nombres en la **vista previa privada** que aparece justo ahí; si alguno no es apropiado, déjalo apagado. El interruptor se puede apagar en cualquier momento y el proyector vuelve a «Participante N» al instante.
- **Las reacciones no llevan texto y no se moderan:** son cinco emoji fijos. Si distraen, apágalas con la casilla **«Reacciones en el proyector»**; puedes volver a encenderlas cuando quieras.
- **El estado rápido solo lo ve quien presenta**, como conteo en «Estado de la sala». No sale en el proyector ni en otros teléfonos.

## 6. Hoja del jurado

Rúbrica de 20 puntos: de 0 a 4 por criterio. La conectividad, la experiencia previa o entregar un póster en vez de un prototipo no restan puntos: un prototipo se valora con los mismos criterios. Empate: priorizar utilidad y verificación, o compartir el reconocimiento. El voto del público (en la app) es un reconocimiento aparte.

**Criterios**

1. **Problema y público:** claridad del problema y de a quién ayuda.
2. **Solución:** utilidad y viabilidad.
3. **Creatividad e IA:** creatividad y uso pertinente de la IA.
4. **Verificación y riesgos:** afirmaciones comprobadas con fuente y un riesgo o límite reconocido.
5. **Comunicación:** comunicación y colaboración del equipo.

Guía rápida por criterio: 0 = ausente · 1 = débil · 2 = aceptable · 3 = bueno · 4 = sobresaliente.

Jurado: ______________________________

| # | Equipo | Misión | 1. Problema y público (0–4) | 2. Solución (0–4) | 3. Creatividad e IA (0–4) | 4. Verificación y riesgos (0–4) | 5. Comunicación (0–4) | Total (0–20) |
|---:|---|---|:---:|:---:|:---:|:---:|:---:|:---:|
| 1 | Emprende | Campaña para un emprendimiento local | | | | | | |
| 2 | Antiestafas | Reconocer estafas digitales | | | | | | |
| 3 | Turismo | Turismo responsable en Guatemala | | | | | | |
| 4 | Aprende | Recurso para aprender una habilidad | | | | | | |
| 5 | Residuos | Reducir residuos en la comunidad | | | | | | |
| 6 | Entrevista | Primera entrevista de trabajo | | | | | | |
| 7 | Convivencia | Convivencia y ciudadanía digital | | | | | | |
| 8 | Comunidad | Iniciativa con recursos limitados | | | | | | |

Reconocimientos sugeridos por el documento original (por confirmar): mejor propuesta, solución más creativa y mejor trabajo colaborativo (jurado), y favorita del público (voto en la app). No se presuponen premios económicos.

## 7. Equipos

- En el minuto 90, pulsa **Formar equipos** en la tarjeta Equipos. La app reparte **al azar y parejo** a todas las personas conectadas en los ocho equipos; el proyector muestra «Equipos formados: mira tu teléfono» y cada teléfono su equipo y su misión.
- Quien entre después va **automáticamente al equipo más pequeño**.
- «Volver a repartir» cambia a **todo el mundo** de equipo (pide confirmación): úsalo solo si algo salió mal y antes de que empiecen a trabajar.
- Con menos de 40 personas los equipos quedan más chicos: alguien combina dos roles. Con más, dos personas comparten un rol.
- Roles (rotarlos cuando se pueda): investigación, instrucciones para IA, verificación, diseño y presentación. Todas las personas opinan; los roles solo ordenan el trabajo.

## 8. Contingencias

| Si falla… | Haz esto |
|---|---|
| **El Wi-Fi** (parcial) | Quien pueda usa datos móviles; parejas para quien no tenga conexión. Nadie queda fuera de su equipo por no tener teléfono conectado. |
| **Internet por completo** | Las actividades de la app tampoco funcionan. Sigue con el guion en voz alta y mano alzada; los equipos trabajan la definición del problema, el público y el diseño en texto (notas del teléfono o papel) con los materiales que preparaste, y retoman los enlaces cuando vuelva la conexión. Dilo con claridad: así se practica menos con IA. |
| **Quick, Draw!** | Muestra los ejemplos preparados y discute qué reconocería la IA y por qué fallaría. |
| **ChatGPT o Gemini** | Usar la otra. Si solo hay una, comparar las dos instrucciones (la primera y la mejorada) en la misma. |
| **Perplexity** | Buscador habitual. Sin internet: en parejas, escribir qué buscarían, dónde y qué les haría desconfiar. |
| **La demo «De idea a app»** | Si la herramienta tarda más de un minuto o falla, cambia a la pestaña con el resultado del ensayo y sigue probándolo con la sala. |
| **Un prototipo que no avanza** | Si un equipo lleva más de 5 minutos trabado con la herramienta, que cambie a póster: cuenta la idea, no la técnica. |
| **Canva** | Una tarjeta de texto o una captura de las notas del teléfono es un entregable válido; el equipo presenta desde su teléfono. |
| **Un equipo sin enlace para entregar** | Presenta desde su teléfono o leyendo su tarjeta; no resta puntos. |
| **El panel se cierra o se recarga** | Vuelve a abrir `/control/<sesión>` desde «Mis sesiones»: la sesión sigue donde estaba. |
| **Un teléfono pierde la página** | Volver a escanear el QR o abrir la dirección y el código de la barra inferior del proyector. |
| **Alguien ve «Aún no tienes equipo.»** | Que recargue la página; si sigue igual, que participe con un equipo a mano alzada. |
| **Atraso general** | Mira el ritmo y recorta explicaciones (sección 4), no el trabajo en equipo. |
| **Geeky no se mueve** (su animación no cargó, o el teléfono o la computadora piden menos movimiento) | Sigue ahí, quieto, y todo funciona igual: ningún aviso depende de él. |
| **Las reacciones no llegan al proyector** | Revisa la casilla «Reacciones en el proyector», la red y que la ventana del proyector esté al frente (con otra ventana o pestaña delante, el proyector no las muestra). No afectan a nada más: actividades, cronómetro y resultados siguen igual. |
| **Geeky sale pequeño en la barra en un slide sin resultados, y calla** | La pantalla no deja margen a la derecha del slide (sección 3). No se pierde nada: ninguna instrucción depende de él. |
| **El medidor tapa texto del slide** | «Quitar medidor». |
| **Alguien satura el medidor o el carril de reacciones** (muchas cuentas a la vez) | Apaga las reacciones con la casilla y, si hace falta, quita el medidor. El medidor no es un voto: no cambia puntos ni resultados. |

## 9. Después del evento

- Finaliza la sesión, abre su reporte y descarga CSV o JSON. Ahí quedan todas las respuestas, con el equipo de cada persona. La presentación ya no pide sugerencias abiertas al cierre: si las quieres, recógelas con el formulario del kit.
- Compara de forma agregada la confianza de antes y después; no lo presentes como medición científica del aprendizaje.
- Comparte el kit digital. Pide permiso antes de publicar imágenes, nombres o trabajos identificables.
- La app borra la sesión y sus respuestas a los 30 días de la última actividad (lo avisa la pantalla de entrada). Si quieres borrarla antes, usa «Borrar sesión» en el reporte.
- Anota qué mejorar para la próxima edición.

## Por definir

Estos datos no existen todavía y no deben inventarse. Están marcados como **[POR DEFINIR: …]** solo en las **notas** de la presentación (las ves en el panel); el público no ve ningún marcador y los slides se leen bien sin estos datos.

| Dato | Dónde aparece |
|---|---|
| Nombre de la red Wi-Fi y contraseña | Notas del slide «Cómo participar». El slide y los teléfonos remiten al **cartel de la sala**, que es obligatorio (sección 3) |
| Enlace corto y QR del kit digital | Notas del slide «Llévate el kit». Cuando exista, añádelo al slide (proyector y teléfono) |
| Reconocimientos confirmados y quién los entrega | Notas del slide «Reconocimientos». El slide lista los cuatro sugeridos: quita los que no se confirmen |
| Quiénes forman el jurado | Notas del slide «Cómo se valora: 20 puntos» |
| Fecha, sede, presupuesto y perfil específico del público | Fuera de la presentación: no se muestran en ningún slide |

**Ya no está por definir** el logo ni los colores de GuateGeeks: la app los trae (el logo en la pantalla de carga, en la sala de espera del proyector y en la pantalla final; los colores, en todas las pantallas). No hay nada que rellenar para eso.

El enlace del kit está solo como texto porque los botones del teléfono exigen una dirección `https` real: cuando exista, añádelo también como botón en `phone.links` del slide `kit` y vuelve a importar el JSON.
