import { useEffect, useRef } from "react";

/** «Últimos 10 s» empieza este tiempo antes de la hora límite. */
const LAST10_MS = 10_000;
/** Un cruce solo cuenta si se observa: el temporizador no puede llegar más tarde que esto. */
const LATE_MS = 1500;
/** Por encima de este retraso `setTimeout` desborda y dispara al instante. */
const MAX_DELAY_MS = 2_147_483_647;

/**
 * «Últimos 10 s» y «se acabó» a partir de una hora límite (spec 9.8): dos temporizadores, a `endsAtMs − 10 000`
 * y a `endsAtMs`, con la hora que eligió `pickClock` (`null` sin reloj). Cada uno solo llama si el cruce se
 * observa: un cruce que ya pasó (o es ahora mismo) al programar no se programa, aunque sea de hace un instante
 * (recargar justo en 0:00 no vibra «¡Tiempo!»); y con la pestaña oculta, o si el temporizador llega más de
 * 1500 ms tarde (teléfono bloqueado que se desbloquea después), no dispara. Los dos callbacks se leen por `ref`:
 * el efecto depende solo de `endsAtMs`.
 */
export function useClockMoments(endsAtMs: number | null, on: { last10(): void; timeUp(): void }): void {
  const latest = useRef(on);
  latest.current = on;

  useEffect(() => {
    if (endsAtMs === null || !Number.isFinite(endsAtMs)) return;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const schedule = (target: number, moment: "last10" | "timeUp") => {
      const delay = target - Date.now();
      // Un cruce que ya pasó no se pudo observar desde aquí: ni se programa. La tolerancia de 1500 ms es solo
      // para el temporizador que se entrega tarde.
      if (delay <= 0 || delay > MAX_DELAY_MS) return;
      timers.push(
        setTimeout(
          () => {
            if (document.hidden || Math.abs(Date.now() - target) > LATE_MS) return;
            latest.current[moment]();
          },
          delay,
        ),
      );
    };
    schedule(endsAtMs - LAST10_MS, "last10");
    schedule(endsAtMs, "timeUp");
    return () => {
      for (const timer of timers) clearTimeout(timer);
    };
  }, [endsAtMs]);
}
