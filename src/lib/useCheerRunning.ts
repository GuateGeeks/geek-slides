import { useEffect, useReducer } from "react";
import type { CheerState } from "@geek-slides/shared";
import { cheerRunning } from "./roomFeatures";
import { isServerClockSettled, serverNow } from "./serverClock";

/** Sondeo mientras hay ronda y el reloj de servidor aún no está asentado (como mucho 3 s). */
const SETTLE_POLL_MS = 250;
/** Mayor espera que admite `setTimeout`: por encima se dispara en el acto. */
const MAX_TIMEOUT_MS = 2_147_483_647;
/** `SERVER_CLOCK_EVENT` de `serverClock.ts`: el reloj lo emite cuando cambia el desfase. */
const SERVER_CLOCK_EVENT = "gs:server-clock";

/**
 * ¿Hay una ronda del Aplausómetro en curso? (spec 10.5). Lo comparten el teléfono, el proyector, el
 * panel y Geeky. El valor se calcula en cada pintado; este gancho solo se encarga de volver a pintar
 * cuando puede cambiar: **un** `setTimeout` hasta `endsAtMs` (reloj de servidor) y, solo mientras el
 * reloj no está asentado, un sondeo de 250 ms. Sin `cheer` no hay ningún temporizador.
 * Mientras hay `cheer` escucha además el aviso de cambio de desfase del reloj: un desfase que llega tarde (después
 * de los 3 s de asentamiento) vuelve a pintar y a medir lo que falta.
 */
export function useCheerRunning(cheer: CheerState | null): boolean {
  const [, repaint] = useReducer((n: number) => n + 1, 0);
  const id = cheer?.id ?? null;
  const endsAtMs = cheer?.endsAtMs ?? null;

  useEffect(() => {
    if (endsAtMs === null) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    /** Deja armado, como mucho, un temporizador: el sondeo o el del final. */
    const arm = () => {
      timer = undefined;
      if (!isServerClockSettled()) {
        timer = setTimeout(onPoll, SETTLE_POLL_MS);
        return;
      }
      const left = endsAtMs - serverNow();
      if (left > 0) timer = setTimeout(onEnd, Math.min(left, MAX_TIMEOUT_MS));
    };
    const onPoll = () => {
      // Mientras siga sin asentarse el valor es el mismo (falso): no hace falta pintar.
      if (isServerClockSettled()) repaint();
      arm();
    };
    const onEnd = () => {
      repaint();
      // Si el desfase cambió a media ronda y aún falta, se espera el resto.
      arm();
    };
    const onClockChange = () => {
      clearTimeout(timer);
      repaint();
      arm();
    };
    arm();
    window.addEventListener(SERVER_CLOCK_EVENT, onClockChange);
    return () => {
      clearTimeout(timer);
      window.removeEventListener(SERVER_CLOCK_EVENT, onClockChange);
    };
    // `stopCheer` cambia `endsAtMs` y un medidor nuevo cambia `id`: en los dos casos se vuelve a medir.
  }, [id, endsAtMs]);

  return isServerClockSettled() && cheerRunning(cheer, serverNow());
}
