import { CHEER_FULL_RATE, CHEER_MIN_AUDIENCE, CHEER_UID_MAX_RATE, CHEER_WINDOW_MS } from "./live";

/**
 * Nivel 0..100 del Aplausómetro en la ventana deslizante de `CHEER_WINDOW_MS` que termina en `nowMs`
 * (spec 10.5). Pura. `atMs` es la hora de llegada de la muestra al proyector, en el mismo reloj que `nowMs`.
 *
 * Cada persona aporta como mucho `CHEER_UID_MAX_RATE` aplausos por segundo (una cuenta nunca vale más
 * que una persona entusiasta) y el medidor se llena cuando toda la audiencia aplaude a `CHEER_FULL_RATE`.
 * Con una audiencia desconocida o muy pequeña se divide entre `CHEER_MIN_AUDIENCE`.
 */
export function cheerLevel(
  samples: readonly { uid: string; n: number; atMs: number }[],
  nowMs: number,
  audience: number,
): number {
  const windowSec = CHEER_WINDOW_MS / 1000;
  const perUid = new Map<string, number>();
  for (const sample of samples) {
    const inWindow = sample.atMs > nowMs - CHEER_WINDOW_MS && sample.atMs <= nowMs;
    if (!inWindow || !Number.isFinite(sample.n) || sample.n <= 0) continue;
    perUid.set(sample.uid, (perUid.get(sample.uid) ?? 0) + sample.n);
  }
  const uidMax = CHEER_UID_MAX_RATE * windowSec;
  let claps = 0;
  for (const n of perUid.values()) claps += Math.min(n, uidMax);
  const room = Math.max(Number.isFinite(audience) ? audience : 0, CHEER_MIN_AUDIENCE);
  const full = room * CHEER_FULL_RATE * windowSec;
  return Math.round(Math.min(100, (100 * claps) / full));
}
