import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import type { GeekyActionId, GeekyMood } from "../../components/geeky/catalog";
import { emptyQueue, reduceCueQueue, type QueueAction, type QueueState } from "./cueQueue";
import { directGeeky, type DirectorContext, type RoomEvent, type Surface } from "./director";
import { pickLine } from "./lines";

/** Lo que `<Geeky>` debe mostrar ahora. Todas sus llaves son propiedades de `GeekyProps`: se esparce tal cual. */
export type GeekyDirection = {
  action: GeekyActionId;
  then?: GeekyActionId;
  params?: { angle?: number; dir?: 1 | -1 };
  playKey: number;
  cueAt?: number;
  ttlMs?: number;
  mood: GeekyMood;
  say: string | null;
  /** `Date.now()` de cuando empezó la señal de la frase (solo si hay frase): un globo que se monta después no la repite entera. */
  sayAt?: number;
  announce: boolean;
  /** Lo añaden las salas de espera (`usePhoneGeeky`, `useProjectorGeeky`): el globo se queda hasta la frase siguiente. */
  balloonHold?: boolean;
};

/** Valores posibles del desfase de frases: múltiplo de 4 y de 5 (los tamaños del banco), para que todas las variantes salgan por igual. */
const LINE_OFFSETS = 60;

/** La cola, más de qué señal es la frase que debe oír el lector de pantalla (la respuesta a un toque). */
type DirectorState = { queue: QueueState; announcedSeq: number | null };
const initialState: DirectorState = { queue: emptyQueue, announcedSeq: null };

function reduce(state: DirectorState, action: QueueAction): DirectorState {
  const queue = reduceCueQueue(state.queue, action);
  if (queue === state.queue) return state;
  // Una señal nueva decide si su frase se anuncia; en reposo se conserva, como la frase.
  const playing = queue.current;
  const announcedSeq = playing ? (playing.cue.announce ? playing.seq : null) : state.announcedSeq;
  return { queue, announcedSeq };
}

/** Texto de la frase guardada: literal si viene de un slide; si es del banco, la variante de su turno. */
function textOf(said: QueueState["said"], lineOffset: number): string | null {
  const line = said?.line;
  if (!said || !line) return null;
  return "text" in line ? line.text : pickLine(line.line, said.index, lineOffset);
}

/**
 * Convierte eventos de la sala en lo que `<Geeky>` debe mostrar (spec 9.8): una señal a la vez, con prioridad,
 * enfriamiento por clave y una sola en espera.
 * - `mood` es el ánimo de reposo (`baseMood`); `scope`, la pantalla o el slide actual: al cambiar se retiran las
 *   señales y la frase de otro ámbito; `ctx` se lee en cada `emit`.
 * - `emit` es estable y admite varios eventos de una vez (la cola decide).
 * - En reposo conserva `playKey` y la frase: el globo decide con su propio temporizador cuándo ocultarla, y con
 *   `sayAt` (cuándo empezó) un globo que se monta después (Geeky cambia de hueco) solo muestra lo que le queda.
 */
export function useGeekyDirector(
  surface: Surface,
  mood: GeekyMood,
  scope: string | null,
  ctx: DirectorContext,
): { direction: GeekyDirection; emit: (...events: RoomEvent[]) => void } {
  const [{ queue, announcedSeq }, dispatch] = useReducer(reduce, initialState);
  // Desfase propio de este dispositivo, fijado una vez al montar: 40 teléfonos no muestran la misma variante a la vez.
  const [lineOffset] = useState(() => Math.floor(Math.random() * LINE_OFFSETS));
  const latestCtx = useRef(ctx);
  latestCtx.current = ctx;

  const emit = useCallback(
    (...events: RoomEvent[]) => {
      for (const event of events) {
        const cue = directGeeky(surface, event, latestCtx.current);
        if (cue) dispatch({ type: "offer", cue, now: Date.now() });
      }
    },
    [surface],
  );

  useEffect(() => {
    dispatch({ type: "scope", scope, now: Date.now() });
  }, [scope]);

  // Un solo temporizador: avanza la cola cuando termina la señal actual.
  const until = queue.current?.until ?? null;
  useEffect(() => {
    if (until === null) return;
    // `Math.max`: si el reloj retrocede (o es el falso de una prueba), la señal termina igualmente.
    const timer = setTimeout(() => dispatch({ type: "tick", now: Math.max(Date.now(), until) }), Math.max(0, until - Date.now()));
    return () => clearTimeout(timer);
  }, [until]);

  const say = textOf(queue.said, lineOffset);
  const sayAt = say !== null && queue.said ? { sayAt: queue.said.at } : {};
  const announce = queue.said !== null && queue.said.seq === announcedSeq;
  const playing = queue.current;
  if (!playing) return { direction: { action: "idle", playKey: queue.seq, mood, say, ...sayAt, announce }, emit };

  const { cue } = playing;
  const direction: GeekyDirection = {
    action: cue.action,
    ...(cue.then !== undefined ? { then: cue.then } : {}),
    ...(cue.params !== undefined ? { params: cue.params } : {}),
    playKey: playing.seq,
    cueAt: playing.eventAt,
    ttlMs: cue.ttlMs,
    mood: cue.mood,
    say,
    ...sayAt,
    announce,
  };
  return { direction, emit };
}
