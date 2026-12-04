import { useState } from "react";
import { useNow } from "../lib/useNow";

/** Segundos con precisión de milisegundo, sin ceros de más («15», «15.25»). */
const seconds = (n: number) => `${Math.round(n * 1000) / 1000}s`;

/** Duración = el total; retraso negativo = lo ya transcurrido, sin pasar del total ni volverse positivo. */
function timingOf(endsAtMs: number, total: number | null): { animationDuration: string; animationDelay: string } | null {
  if (total === null) return null;
  const elapsed = Math.min(total, Math.max(0, total - (endsAtMs - Date.now()) / 1000));
  return { animationDuration: seconds(total), animationDelay: elapsed > 0 ? `-${seconds(elapsed)}` : "0s" };
}

/**
 * Mecha del cronómetro (spec 8.4): barra de 8 px sobre pozo que se acorta de derecha a izquierda.
 * Es decorativa: va como hermana `aria-hidden` del reloj, nunca dentro de `role="timer"`, y solo se dibuja
 * cuando quien aloja el reloj conoce el total (`state.timer.totalSec` o `activity.timeLimitSeconds`).
 *
 * La animación es CSS (`fuse`, lineal): la duración es el total y el retraso negativo, lo ya transcurrido.
 * Los dos se fijan una vez por reloj; el cambio de color de los últimos 10 s llega por `data-danger`,
 * así que no la reinicia. Con movimiento reducido no se pinta.
 */
export function TimerFuse({ endsAtMs, totalSec }: { endsAtMs: number; totalSec: number | null }) {
  const now = useNow();
  const total = totalSec !== null && totalSec > 0 ? totalSec : null;
  // Los tiempos se guardan en estado, no se recalculan al pintar: solo otro reloj (otro final u otro total) los cambia.
  const clock = `${endsAtMs}:${total}`;
  const [fixed, setFixed] = useState(() => ({ clock, timing: timingOf(endsAtMs, total) }));
  if (fixed.clock !== clock) setFixed({ clock, timing: timingOf(endsAtMs, total) });
  if (total === null || fixed.clock !== clock || fixed.timing === null) return null;
  const danger = endsAtMs - now <= 10_000;
  return (
    <div data-fuse aria-hidden="true" className="h-2 w-full bg-well motion-reduce:hidden">
      {/* La llave vuelve a montar la barra si cambia el reloj: una animación en marcha no se puede reajustar. */}
      <div
        key={clock}
        data-danger={danger ? "true" : "false"}
        className="h-full w-full origin-left bg-sky data-[danger=true]:bg-danger motion-safe:animate-fuse motion-safe:transition-[background-color] motion-safe:duration-(--duration-fast) motion-safe:ease-standard motion-reduce:hidden"
        style={fixed.timing}
      />
    </div>
  );
}
