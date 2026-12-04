// Frases de Geeky (spec 9.7): el banco `GEEKY_LINES` (Anexo B, copiado tal cual salvo dos cierres de tiempo que
// no valían para esta charla: «Ahí quedó el tiempo.» y «Llegamos a cero.»), la elección pura de variante y
// `clipLine`. Este módulo no importa nada: lo leen la cola, el director y el globo.

/**
 * Banco de frases: 30 momentos y 122 frases. La llave es la de las tablas del director (spec 9.8); los cuatro
 * momentos `projector*` son del proyector y el resto del teléfono. Reglas que `tests/unit/web/geekyLines.test.ts`
 * hace cumplir: al menos 4 variantes, máximo 90 caracteres, como mucho una exclamación, sin emoji ni `<`, `>`, `&`,
 * puntuación final, sin duplicados en una superficie y sin chocar con un texto que las pruebas usan como localizador.
 */
export const GEEKY_LINES = {
  // ——— teléfono ———
  greet: [
    "Hola, soy Geeky. Te acompaño durante la sesión.",
    "Qué bueno que viniste. Soy Geeky.",
    "Hola. Aquí voy a estar, por si me buscas.",
    "Soy Geeky. Escribe el código y pasamos.",
  ],
  joinPending: [
    "Déjame ver ese código.",
    "Un momento, estoy tocando la puerta.",
    "Ya lo reviso.",
    "Dame un segundo.",
  ],
  joinError: [
    "Ese no me abrió. Prueba otra vez.",
    "Revisa el código: está en la pantalla grande.",
    "Mira bien las letras y los números.",
    "Vuelve a intentarlo, aquí espero.",
  ],
  connecting: [
    "Dame un momento.",
    "Estoy buscando la sala.",
    "Un segundo, ya voy.",
    "Ya casi llego.",
  ],
  lobby: [
    "Aquí espero contigo.",
    "Cuando empiece, esta pantalla cambia sola.",
    "No hace falta recargar. Yo sigo pendiente.",
    "Si quieres, tócame mientras tanto.",
    "Puedes dejar el teléfono a la vista.",
  ],
  poke: [
    "¡Hola!",
    "Aquí sigo.",
    "Eso hace cosquillas.",
    "Bien, ya desperté.",
    "Otra vez, si quieres.",
  ],
  sessionStarted: [
    "Aquí vamos.",
    "Listo, ya empezó.",
    "Arrancamos.",
    "Empezó. Voy contigo.",
  ],
  slideHint: [
    "Esto se ve mejor allá adelante.",
    "Yo también estoy viendo hacia allá.",
    "En este momento, la acción está adelante.",
    "Levanta la vista un momento.",
  ],
  sendingSlow: [
    "Va en camino.",
    "Un momento, la estoy llevando.",
    "Ya casi llega.",
    "Está saliendo.",
  ],
  responseAccepted: [
    "Ya la tengo.",
    "Llegó bien.",
    "Guardada.",
    "Listo, ya quedó.",
  ],
  responseAcceptedEditable: [
    "Ya la tengo. Puedes cambiarla mientras siga abierta.",
    "Llegó bien. Todavía puedes ajustarla.",
    "Guardada. Si cambias de idea, puedes editarla.",
    "Listo. Sigue abierta por si quieres cambiarla.",
  ],
  activityClosed: [
    "Hasta aquí. Veamos qué sale.",
    "Ya no entran más. A esperar.",
    "Cerrada. Tengo curiosidad.",
    "Se cerró la ventanilla.",
  ],
  resultsPublished: [
    "Mira, ya salieron.",
    "Esto dijo el grupo.",
    "A ver qué salió.",
    "Ya se pueden ver.",
  ],
  quizCorrect: [
    "Esa la sabías.",
    "Bien visto.",
    "Así era.",
    "Punto para ti.",
  ],
  quizWrong: [
    "Casi. A mí también me ha pasado.",
    "No era esa. Ya sabes una cosa más.",
    "Esta vez no. No pasa nada.",
    "Se vale fallar. Seguimos.",
  ],
  timerLast10: [
    "Quedan unos segundos.",
    "Últimos segundos.",
    "Si falta algo, este es el momento.",
    "Cierra tu idea.",
  ],
  timeUp: [
    "Se acabó el tiempo.",
    "Hasta aquí llegó el reloj.",
    "Tiempo cumplido.",
    "Ahí quedó el tiempo.",
  ],
  ownTeamAssigned: [
    "Ya tienes equipo. Arriba dice cuál.",
    "Te tocó equipo. Búscalos con la mirada.",
    "Ya son equipo. Abajo está lo que les toca.",
    "Tienes equipo. Preséntense.",
  ],
  scoreboardShown: [
    "Así va la tabla.",
    "Los puntos, hasta este momento.",
    "Busca a los tuyos en la tabla.",
    "Aquí están los puntos.",
  ],
  celebrate: [
    "¡Eso!",
    "Esto hay que celebrarlo.",
    "Qué buen momento.",
    "Me sumo a la fiesta.",
  ],
  cheer: [
    "Dale, que se oiga.",
    "Toca fuerte, yo cuento.",
    "Que suene.",
    "Aquí aplaudo contigo.",
  ],
  connectionLost: [
    "Se me fue la señal. La estoy buscando.",
    "Perdí la conexión. Sigo intentando.",
    "Sin señal por el momento. Deja esta pantalla abierta.",
    "Estoy buscando la red.",
  ],
  connectionRestored: [
    "Volvió la señal.",
    "Ya estoy de vuelta.",
    "Conexión recuperada.",
    "Listo, seguimos.",
  ],
  error: [
    "Eso no salió. Intenta de nuevo.",
    "No pude con eso. Vuelve a intentarlo.",
    "Algo no salió bien. Inténtalo otra vez.",
    "Ups. Dale otra vez.",
  ],
  sessionEnded: [
    "Fue un gusto acompañarte.",
    "Hasta la próxima.",
    "Me la pasé bien contigo.",
    "Aquí termina mi turno. Nos vemos.",
  ],
  sessionGone: [
    "Esta sala ya cerró.",
    "Aquí ya no hay nadie.",
    "Esta puerta ya no abre.",
    "Si tienes otro código, entramos.",
  ],
  // ——— proyector ———
  projectorLobby: [
    "Los espero aquí.",
    "Hay lugar para todos.",
    "Saquen el teléfono, los espero.",
    "Pasen, pasen.",
  ],
  projectorArrival: [
    "Uno más. Qué bueno.",
    "Bienvenida, bienvenido.",
    "Ya te vi llegar.",
    "Qué gusto verlos.",
  ],
  projectorTimeUp: [
    "Se acabó el tiempo.",
    "Hasta aquí llegó el reloj.",
    "Tiempo cumplido.",
    "Llegamos a cero.",
  ],
  projectorCheer: [
    "Que se oiga hasta acá.",
    "Más fuerte, que yo los oigo.",
    "Eso suena bien.",
    "Así se aplaude.",
  ],
} as const satisfies Record<string, readonly string[]>;

export type GeekyLineKey = keyof typeof GEEKY_LINES;

/**
 * Variante de un momento. Pura: `index` es el turno de ese momento (lo guarda la cola de señales) y `lineOffset`
 * un número fijo por dispositivo (40 teléfonos no muestran la misma variante y nadie ve la misma dos veces seguidas).
 */
export function pickLine(key: GeekyLineKey, index: number, lineOffset: number): string {
  const lines: readonly string[] = GEEKY_LINES[key];
  return lines[(index + lineOffset) % lines.length] ?? "";
}

/**
 * Recorta una frase del globo a `max` unidades UTF-16 (spec 9.6): corta en el último espacio y añade «…».
 * Si no hay un espacio útil (texto sin espacios, o solo uno muy al principio) corta en `max - 1`.
 * Nunca deja medio par sustituto (un emoji partido) antes de los puntos suspensivos.
 */
export function clipLine(text: string, max = 90): string {
  const line = text.trim();
  if (line.length <= max) return line;
  let cut = line.slice(0, Math.max(0, max - 1));
  if (/[\uD800-\uDBFF]$/.test(cut)) cut = cut.slice(0, -1);
  const space = cut.lastIndexOf(" ");
  if (space >= max / 2) cut = cut.slice(0, space);
  return `${cut.replace(/[\s,;:.…]+$/, "")}…`;
}
