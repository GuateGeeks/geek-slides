/**
 * Tiempos de comportamiento de Geeky (spec 9.5): única fuente para el controlador y la cola de señales.
 * No son tokens de movimiento de la interfaz; esos viven en `theme.css` y se leen con `motionMs()`.
 */
export const GEEKY_TIMING = {
  /** Espera entre el final de una acción y el intento de asentar. */
  settleMs: 600,
  settleRetryMs: 120,
  settleMaxRetries: 8,
  /** Lo que dura el parpadeo dentro del cual se pasa a la pose quieta. */
  settleBlinkMs: 70,
  loopCycles: 2,
  loopBudgetMs: 5000,
  /** Ningún movimiento automático pasa de aquí (WCAG 2.2.2): una acción única más larga se acelera. */
  maxActionMs: 5000,
  /** Con movimiento reducido, lo que dura como mucho la pose quieta de una acción. */
  reducedHoldMs: 2400,
  failSafeMs: 1500,
  pokeAwakeMs: 700,
  cueTtlMs: 4000,
  enterTtlMs: 15000,
  ambientWindowMs: 60000,
  ambientBlinkMinMs: 4000,
  ambientBlinkMaxMs: 7000,
  /** Lo que el actor queda despierto para un parpadeo de ambiente. */
  blinkAwakeMs: 320,
  ambientFidgetMinMs: 12000,
  ambientFidgetMaxMs: 20000,
} as const;

/** Tiempo en pantalla de una frase (spec 9.6): 2600 ms + 55 ms por carácter, con tope de 9 s. */
export function balloonMs(text: string): number {
  return Math.min(9000, 2600 + 55 * text.length);
}
