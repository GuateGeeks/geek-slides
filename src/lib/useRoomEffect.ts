import { useEffect, useRef } from "react";
import type { EffectState, PublicState } from "@geek-slides/shared";
import { shouldFireEffect } from "./roomEffects";
import { serverNow, startServerClock } from "./serverClock";

/**
 * Llama a `onFire` una vez por cada efecto nuevo que llega con la página abierta (spec 10.6).
 * Se llama una sola vez a nivel de página, antes de los retornos tempranos. La primera instantánea
 * de cada sesión nunca dispara (recargar no repite el confeti), y lo visto se reinicia al cambiar
 * de `sessionId`: los ids son revisiones y vuelven a empezar en cada sesión.
 */
export function useRoomEffect(state: PublicState | null, onFire: (effect: EffectState) => void): void {
  const seen = useRef<{ sessionId: string; id: number | null } | null>(null);
  const callback = useRef(onFire);
  useEffect(() => {
    callback.current = onFire;
  });
  // El reloj se arranca al montar para que el desfase ya esté cuando llegue un efecto.
  useEffect(() => {
    startServerClock();
  }, []);

  const sessionId = state?.sessionId ?? null;
  // Un estado público anterior a la Entrega 4 no trae `effect`.
  const effect = state?.effect ?? null;
  const effectId = effect?.id ?? null;
  const effectAtMs = effect?.atMs ?? null;

  useEffect(() => {
    if (sessionId === null) return;
    const previous = seen.current?.sessionId === sessionId ? seen.current : null;
    const seenId = previous?.id ?? null;
    const fire = shouldFireEffect({ firstSnapshot: previous === null, seenId, effect, serverNowMs: serverNow() });
    // Visto queda aunque no suene (por viejo o por ser la primera instantánea): nunca se reproduce tarde.
    seen.current = { sessionId, id: effect === null ? seenId : Math.max(seenId ?? effect.id, effect.id) };
    if (fire && effect !== null) callback.current(effect);
    // Depende del id y de la marca, no de la identidad del objeto: cada instantánea trae un `effect`
    // nuevo aunque sea el mismo, y así otro comando que reescribe el estado no vuelve a evaluar.
  }, [sessionId, effectId, effectAtMs]);
}
