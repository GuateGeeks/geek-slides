import { pickClock } from "../lib/pickClock";
import { useNow } from "../lib/useNow";
import { Countdown } from "./Countdown";

const LABEL = { activity: "Actividad", timer: "Cronómetro" } as const;

/** El reloj que ve la sala, elegido con `pickClock`. Con `labelled` dice si es el de la actividad o el cronómetro. */
export function RoomClock({
  timer,
  activityEndsAtMs,
  size = "sm",
  labelled = false,
}: {
  timer: { endsAtMs: number } | null;
  activityEndsAtMs: number | null;
  size?: "sm" | "lg";
  labelled?: boolean;
}) {
  const now = useNow();
  const clock = pickClock(timer, activityEndsAtMs, now);
  if (!clock) return null;
  return <Countdown endsAtMs={clock.endsAtMs} size={size} label={labelled ? LABEL[clock.kind] : undefined} />;
}
