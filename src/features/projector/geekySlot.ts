/**
 * Hueco de Geeky en el proyector en vivo (spec 9.10). La sala de espera y las pantallas completas las decide
 * `screen`; aquí solo se elige entre el margen derecho del slide, la cabecera de la tabla, la franja del
 * Aplausómetro y la barra de unión.
 */
export type ProjectorGeekySlot = "stage" | "panel" | "meter" | "bar";

/** Margen derecho mínimo para entrar al hueco `stage`. */
export const MIN_STAGE_GUTTER_PX = 152;
/** Ya en `stage`, se queda hasta que el margen baja de aquí: un layout que oscila unos píxeles no lo hace saltar. */
export const STAGE_EXIT_GUTTER_PX = 136;

/**
 * - Medidor del Aplausómetro en pantalla → `meter`: a la izquierda del título de la franja, con globo, para que en el
 *   momento más físico de la charla Geeky se vea y diga las frases `projectorCheer` (M29). La spec 9.10 lo mandaba a
 *   la barra, sin globo, donde esas frases nunca se veían. El medidor tapa el pie del slide y va sobre cualquier panel.
 * - Tabla de puntos → `panel` (cabecera del panel).
 * - Panel de resultados lateral o ancho → `bar`.
 * - Sin panel: `stage` si el margen derecho del slide alcanza; si no (4:3, margen no medible, jsdom), `bar`.
 * `previous` es el hueco que se está usando: solo cambia el umbral de salida de `stage`.
 */
export function pickProjectorSlot(input: {
  panel: "none" | "side" | "wide" | "scoreboard";
  gutterPx: number;
  meter: boolean;
  previous?: ProjectorGeekySlot;
}): ProjectorGeekySlot {
  if (input.meter) return "meter";
  if (input.panel === "scoreboard") return "panel";
  if (input.panel !== "none") return "bar";
  const needed = input.previous === "stage" ? STAGE_EXIT_GUTTER_PX : MIN_STAGE_GUTTER_PX;
  return input.gutterPx >= needed ? "stage" : "bar";
}
