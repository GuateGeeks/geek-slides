import { GEEKY_ACTIONS, type GeekyActionId } from "../../components/geeky/catalog";
import { GEEKY_TIMING } from "../../components/geeky/timing";
import type { GeekyCue } from "./director";

/**
 * Cola de señales de Geeky (spec 9.8): una señal a la vez, con prioridad, enfriamiento por clave y un solo
 * puesto de espera. Es un reductor puro: el reloj llega en cada acción (`now`) y nunca se muta el estado.
 */
export type QueueState = {
  current: { cue: GeekyCue; seq: number; startedAt: number; until: number; eventAt: number } | null;
  /** Un solo puesto de espera. */
  next: { cue: GeekyCue; eventAt: number } | null;
  /** Último inicio por clave, para el enfriamiento. */
  lastAt: Readonly<Record<string, number>>;
  /**
   * La frase vive aparte de la acción: `tick` no la borra; `index` es el turno con el que se eligió la variante y
   * `at`, cuándo empezó su señal (con él, un globo que se monta después sabe cuánta vida le queda a la frase).
   */
  said: { line: GeekyCue["say"]; seq: number; index: number; at: number; scope?: string } | null;
  /** Turno por momento del banco: cuántas veces empezó una señal con esa frase. */
  turns: Readonly<Record<string, number>>;
  /** Sube al empezar una señal y al cancelarse la actual (cambio de ámbito o `cancels`); no al terminar por `tick`. */
  seq: number;
};

export type QueueAction =
  | { type: "offer"; cue: GeekyCue; now: number }
  | { type: "tick"; now: number }
  | { type: "scope"; scope: string | null; now: number }
  | { type: "reset" };

export const emptyQueue: QueueState = { current: null, next: null, lastAt: {}, said: null, turns: {}, seq: 0 };

/** Respiro tras la acción antes de dar paso a la siguiente señal. */
const TAIL_MS = 400;

/** Lo que dura una acción para la cola: un bucle se corta a los dos ciclos o al tope de 5 s, lo que llegue antes. */
function actionMs(id: GeekyActionId): number {
  const meta = GEEKY_ACTIONS[id];
  return meta.loop ? Math.min(meta.ms * GEEKY_TIMING.loopCycles, GEEKY_TIMING.loopBudgetMs) : meta.ms;
}

/** Cuánto ocupa una señal a Geeky: su acción, la encadenada y 400 ms de respiro. */
export function busyMs(cue: GeekyCue): number {
  return actionMs(cue.action) + (cue.then ? actionMs(cue.then) : 0) + TAIL_MS;
}

/** Empieza `cue` ya: toma `seq`, marca su enfriamiento y se lleva la frase (o la borra) y el turno de su momento. */
function start(state: QueueState, cue: GeekyCue, now: number, eventAt: number): QueueState {
  const seq = state.seq + 1;
  const say = cue.say;
  const moment = say && "line" in say ? say.line : null;
  const index = moment ? (state.turns[moment] ?? 0) : 0;
  return {
    current: { cue, seq, startedAt: now, until: now + busyMs(cue), eventAt },
    next: state.next,
    lastAt: { ...state.lastAt, [cue.key]: now },
    said: say ? { line: say, seq, index, at: now, ...(cue.scope !== undefined ? { scope: cue.scope } : {}) } : null,
    turns: moment ? { ...state.turns, [moment]: index + 1 } : state.turns,
    seq,
  };
}

/** Si la actual terminó (o no hay), promueve a la que espera si sigue dentro de su `ttlMs`; si no, vacía. */
function advance(state: QueueState, now: number): QueueState {
  if (state.current && now < state.current.until) return state;
  const waiting = state.next;
  if (waiting && now - waiting.eventAt <= waiting.cue.ttlMs) {
    return start({ ...state, current: null, next: null }, waiting.cue, now, waiting.eventAt);
  }
  return state.current || waiting ? { ...state, current: null, next: null } : state;
}

/** Cancela la actual y la que espera que cumplan `gone`. Cancelar la actual sube `seq` y se lleva su frase. */
function retire(state: QueueState, gone: (cue: GeekyCue) => boolean): QueueState {
  const current = state.current && gone(state.current.cue) ? null : state.current;
  const next = state.next && gone(state.next.cue) ? null : state.next;
  if (current === state.current && next === state.next) return state;
  const cancelled = current === null ? state.current : null;
  return {
    ...state,
    current,
    next,
    said: cancelled && state.said?.seq === cancelled.seq ? null : state.said,
    seq: cancelled ? state.seq + 1 : state.seq,
  };
}

export function reduceCueQueue(state: QueueState, action: QueueAction): QueueState {
  switch (action.type) {
    case "reset":
      return emptyQueue;
    case "tick":
      return advance(state, action.now);
    case "scope": {
      // Cambió la pantalla (o el slide): las señales y la frase de otro ámbito dejan de tener sentido.
      const stale = (scope: string | undefined) => scope !== undefined && scope !== action.scope;
      let s = retire(state, (cue) => stale(cue.scope));
      if (s.said && stale(s.said.scope)) s = { ...s, said: null };
      return s === state ? state : advance(s, action.now);
    }
    case "offer": {
      const { cue, now } = action;
      // (0) lo que esta señal cancela se retira aunque ella misma no llegue a sonar
      const cancels = cue.cancels ?? [];
      let s = cancels.length > 0 ? retire(state, (other) => cancels.includes(other.key)) : state;
      // (1) si la actual ya terminó, pasa la que espera
      s = advance(s, now);
      // (2) enfriamiento por clave
      const last = s.lastAt[cue.key];
      if (last !== undefined && now - last < cue.cooldownMs) return s;
      // (3) nada en curso, o más prioridad: empieza ya (interrumpe); la que espera conserva su puesto
      const playing = s.current;
      if (!playing || cue.priority > playing.cue.priority) {
        return start(s.next?.cue.key === cue.key ? { ...s, next: null } : s, cue, now, now);
      }
      // (4) misma clave que la actual: se funde
      if (cue.key === playing.cue.key) return s;
      // (5) el ambiente no espera
      if (cue.priority === 0) return s;
      // (6) puesto de espera: libre, ocupado por una señal que ya no sonaría, o por una prioridad igual o menor. La que
      // espera solo puede empezar cuando termine la actual: si para entonces habrá pasado su `ttlMs`, no sonará nunca
      // y no debe tapar a una más nueva (Q1: «Terminar ahora» detrás de «Celebrar» descartaba la señal del slide).
      const waiting = s.next;
      const startsAt = Math.max(now, playing.until);
      const waitingPlayable = waiting !== null && startsAt - waiting.eventAt <= waiting.cue.ttlMs;
      if (!waitingPlayable || cue.priority >= waiting.cue.priority) return { ...s, next: { cue, eventAt: now } };
      return s;
    }
  }
}
