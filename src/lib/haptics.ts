import { prefersReducedMotion } from "./motion";

/**
 * Vibración corta de apoyo (spec 10.8): nunca es el único aviso. No hace nada con movimiento reducido
 * ni donde el navegador no lo permite (Safari en iOS), y nunca lanza.
 */
export function buzz(kind: "sent" | "timeUp"): void {
  try {
    if (prefersReducedMotion()) return;
    navigator.vibrate?.(kind === "sent" ? 20 : [40, 60, 40]);
  } catch {
    /* opcional: sin vibración no pasa nada */
  }
}
