import { GEEKY_SIZES, type GeekySize } from "./catalog";
import type { GeekyLiveOptions } from "./geekyLive";

/**
 * Opciones con las que `<Geeky>` crea su actor (spec 9.4), comprobadas contra los valores por defecto del
 * paquete en `tests/unit/web/geekyActions.dom.test.ts`. La importación de `./geekyLive` es solo de tipos.
 */
export function geekyLiveOptions(size: GeekySize): GeekyLiveOptions {
  return {
    renderer: "svg",
    // el nombre accesible, si lo hay, va en el envoltorio: un solo nombre
    label: null,
    actionLabels: false,
    // el color sale del token `text-geeky`, no de un valor fijo
    frameColor: "currentColor",
    // la sombra es la montura al 12 %: sobre el escenario oscuro es una mancha
    shadow: false,
    zoom: GEEKY_SIZES[size].zoom,
    // nace en reposo; el controlador decide cuándo se mueve
    reducedMotion: true,
    autonomous: false,
    followPointer: false,
    reactions: false,
    dragMode: "none",
    // el envoltorio es dueño de todos los toques
    interactive: false,
  };
}
