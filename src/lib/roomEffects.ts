import type { EffectState } from "@geek-slides/shared";
import { EFFECT_MAX_AGE_MS } from "./live";

/**
 * ¿Se reproduce este efecto de un solo disparo («Celebrar», spec 10.6)? Solo si se cumplen las tres:
 * (1) no es la primera instantánea que recibe la página; (2) su id es mayor que el último visto;
 * (3) su antigüedad, medida con el reloj del servidor y en los dos sentidos, no pasa de `EFFECT_MAX_AGE_MS`.
 * `seenId` es `null` mientras la página no ha visto ningún efecto en esta sesión.
 */
export function shouldFireEffect(input: {
  firstSnapshot: boolean;
  seenId: number | null;
  effect: EffectState | null;
  serverNowMs: number;
}): boolean {
  const { firstSnapshot, seenId, effect, serverNowMs } = input;
  if (firstSnapshot || effect === null) return false;
  if (seenId !== null && effect.id <= seenId) return false;
  return Math.abs(serverNowMs - effect.atMs) <= EFFECT_MAX_AGE_MS;
}
