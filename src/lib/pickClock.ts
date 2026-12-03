export type PickedClock = { kind: "activity" | "timer"; endsAtMs: number };

/**
 * Regla única para elegir el reloj de la sala (proyector, teléfono y panel):
 * la cuenta atrás de la actividad si aún no vence; si no, el cronómetro del presentador si existe;
 * si no, la de la actividad ya vencida («¡Tiempo!»).
 */
export function pickClock(
  timer: { endsAtMs: number } | null,
  activityEndsAtMs: number | null,
  nowMs: number,
): PickedClock | null {
  if (activityEndsAtMs !== null && activityEndsAtMs > nowMs) return { kind: "activity", endsAtMs: activityEndsAtMs };
  if (timer) return { kind: "timer", endsAtMs: timer.endsAtMs };
  if (activityEndsAtMs !== null) return { kind: "activity", endsAtMs: activityEndsAtMs };
  return null;
}
