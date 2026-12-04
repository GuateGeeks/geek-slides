import { isHttpsUrl, type PublicState } from "@geek-slides/shared";

/*
 * Ficha de estado de la sala de espera («Conectado» o «Reconectando…»): en la línea de la barra «Geek Slides», a la
 * derecha, como en la maqueta. Se ancla al tablero de la página (posicionado): la barra mide 3.75rem y la ficha
 * 2.25rem, así que su borde superior queda 3rem por encima del tablero. Fuera del flujo: Geeky no salta al cambiar.
 */
export const BAR_CHIP = "absolute -top-12 right-4";

/** Bloque héroe (spec 9.10): Geeky primero, centrado y a 2rem del borde (1.5rem del tablero más este margen). */
export const HERO = "grid justify-items-center gap-3 pt-2";

/** Teléfono bajo (o con el teclado abierto): la misma consulta que usan `Layout` y `/join`. */
const SHORT_VIEWPORT = "(max-height: 700px)";

/** Se lee una vez, al montar la página: que la altura cambie después no recrea a Geeky ni mueve nada. */
export function isShortViewport(): boolean {
  return typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia(SHORT_VIEWPORT).matches;
}

/** El slide trae algo que leer o abrir en el teléfono: un `phone` sin texto ni enlaces https cuenta como sin `phone`. */
export function hasPhoneContent(state: PublicState): boolean {
  const phone = state.slide?.phone ?? null;
  return phone !== null && ((phone.body ?? "").trim() !== "" || (phone.links ?? []).some((l) => isHttpsUrl(l.url)));
}

/**
 * En vivo, no hay nada que hacer en el teléfono: ni actividad, ni contenido del slide, ni tabla de puntos (la tabla se
 * pinta en el propio teléfono, spec 10.7). Entonces la pantalla manda a mirar la principal y Geeky ocupa el escenario
 * bajo la tarjeta del slide.
 */
export function isHintSlide(state: PublicState): boolean {
  const hasActivity = Boolean(state.activity && state.activityId);
  return !hasActivity && !hasPhoneContent(state) && (state.scoreboard ?? null) === null;
}
