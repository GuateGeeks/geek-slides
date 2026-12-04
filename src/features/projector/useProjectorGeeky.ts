import { useEffect, useReducer, useRef, useState } from "react";
import type { PublicState } from "@geek-slides/shared";
import { baseMood, type RoomEvent } from "../../lib/geeky/director";
import { deriveRoomEvents, type RoomSnapshot } from "../../lib/geeky/roomEvents";
import { useGeekyDirector, type GeekyDirection } from "../../lib/geeky/useGeekyDirector";
import { pickClock } from "../../lib/pickClock";
import { serverNow } from "../../lib/serverClock";
import { useCheerRunning } from "../../lib/useCheerRunning";
import { useClockMoments } from "../../lib/useClockMoments";

/** Pantalla del proyector, con las mismas condiciones y en el mismo orden que los retornos de `ProjectorPage`. */
export type ProjectorScreen = "connecting" | "lobby" | "live" | "ended" | "gone" | "forbidden" | "error";

/** Señal de entrada de cada pantalla. En vivo no hay: Geeky reacciona a la sala. La cuenta equivocada no da señal. */
const ENTRY: Partial<Record<ProjectorScreen, RoomEvent>> = {
  connecting: { type: "connecting" },
  lobby: { type: "lobbyEntered" },
  ended: { type: "sessionEnded" },
  gone: { type: "sessionGone" },
  error: { type: "error" },
};

/** El final de una ronda solo cuenta si se observa (pestaña visible y a tiempo), como los cruces del reloj. */
const LATE_MS = 1500;

/*
 * Sala de espera (V-proyector-4): el globo dura unos 4 s y Geeky solo saludaba al entrar y con las llegadas, así que
 * durante la llegada de la gente la esquina era casi siempre un par de anteojos sin frase. Se vuelve a ofrecer
 * `lobbyEntered` (saludo y otra frase de `projectorLobby`; el turno del banco la cambia) cada 15 s, y se detiene tras
 * 8 ofertas (2 minutos) desde la última entrada o llegada: no es un bucle sin fin. Cada llegada reinicia la cuenta, así
 * que Geeky sigue hablando mientras llega gente y calla cuando la sala está quieta. Cada oferta es una señal corta
 * (prioridad 1, menos de 5 s) que respeta la cola; con movimiento reducido es la pose quieta y la frase.
 */
export const LOBBY_LINE_EVERY_MS = 15_000;
export const LOBBY_LINE_ROUNDS = 8;

/*
 * Además, en la sala de espera el globo queda fijo en reposo (`balloonHold`) hasta que la frase siguiente lo sustituye:
 * con 4 s de globo cada 15 s, Geeky estaba callado tres cuartas partes del tiempo. Un globo quieto no es movimiento, así
 * que no toca los topes; la ronda sigue siendo finita y, al acabarse, la última frase simplemente se queda.
 */

/**
 * Geeky del proyector (spec 9.8, «Cableado»). Se llama una vez en `ProjectorPage`, antes de los retornos
 * tempranos, y convierte lo que la página ya sabe en eventos para el director:
 * - la señal de entrada al cambiar de pantalla;
 * - lo que cambió entre dos estados públicos (`deriveRoomEvents`; la primera instantánea no es un evento);
 * - `arrival` cuando sube la presencia en la sala de espera (el primer valor es la línea base);
 * - `responsesArriving` cuando crece el recuento de respuestas ya cargado (base por actividad; solo el número);
 * - `timerLast10` y `timeUp` con la hora del reloj que la sala ve (`pickClock`).
 * Devuelve también `emit`: «Celebrar» nace en el `onFire` de `useRoomEffect` y entra a esta misma cola.
 * Nunca hay controles cerca de Geeky en el proyector, y nada de lo que emite lleva datos de personas.
 */
export function useProjectorGeeky(input: {
  state: PublicState | null;
  screen: ProjectorScreen;
  connected: number;
  responses: { count: number; loaded: boolean };
}): { direction: GeekyDirection; emit: (...events: RoomEvent[]) => void } {
  const { state, screen, connected } = input;
  const { count, loaded } = input.responses;

  const scope = screen === "live" ? `slide:${state?.currentSlideId ?? ""}` : screen;
  // Excepciones a `baseMood`: con la cuenta equivocada Geeky espera con curiosidad; en la sala de espera, en reposo
  // neutro y atento como en la maqueta (con `happy` los párpados bajos lo hacían ver aburrido, V-proyector-4). El
  // saludo y las llegadas siguen siendo `happy`: es el ánimo de sus señales.
  const mood =
    screen === "forbidden"
      ? "curious"
      : screen === "lobby"
        ? "neutral"
        : baseMood("projector", { offline: false, lobby: false, ended: screen === "ended", activityOpen: false, answered: false });
  const { direction, emit } = useGeekyDirector("projector", mood, scope, { screen, controlsNearby: false });

  // Entrada de pantalla. La referencia evita repetirla en la segunda pasada de StrictMode.
  const entered = useRef<ProjectorScreen | null>(null);
  useEffect(() => {
    if (entered.current === screen) return;
    entered.current = screen;
    const entry = ENTRY[screen];
    if (entry) emit(entry);
  }, [screen, emit]);

  // Lo que cambió en la sala. `cheerRound` sale del mismo gancho que usan el teléfono y el panel.
  const cheer = state?.cheer ?? null;
  const cheerRound = useCheerRunning(cheer) && cheer ? cheer.id : null;
  const previous = useRef<RoomSnapshot | null>(null);
  useEffect(() => {
    const next: RoomSnapshot = { state, connection: "live", ownOptionId: null, teamId: null, memberLoaded: false, cheerRound };
    const derived = deriveRoomEvents(previous.current, next, "projector");
    previous.current = next;
    const endsAtMs = next.state?.cheer?.endsAtMs ?? null;
    const missed = document.hidden || endsAtMs === null || Math.abs(serverNow() - endsAtMs) > LATE_MS;
    const events = missed ? derived.filter((event) => event.type !== "cheerEnded") : derived;
    if (events.length > 0) emit(...events);
  }, [state, cheerRound, emit]);

  // Llegadas: solo en la sala de espera, y solo cuando la cuenta sube respecto a la última vista.
  const lastConnected = useRef<number | null>(null);
  // Cada llegada reinicia la ronda de frases de la sala de espera.
  const [arrivals, countArrival] = useReducer((n: number) => n + 1, 0);
  useEffect(() => {
    if (screen !== "lobby") {
      lastConnected.current = null;
      return;
    }
    const before = lastConnected.current;
    lastConnected.current = connected;
    if (before !== null && connected > before) {
      emit({ type: "arrival" });
      countArrival();
    }
  }, [screen, connected, emit]);

  // Frases de la sala de espera: cada 15 s, 8 veces como mucho desde la entrada o la última llegada.
  const [lobbyRounds, setLobbyRounds] = useState({ arrivals, left: LOBBY_LINE_ROUNDS });
  const left = lobbyRounds.arrivals === arrivals ? lobbyRounds.left : LOBBY_LINE_ROUNDS;
  useEffect(() => {
    if (screen !== "lobby" || left <= 0) return;
    const timer = setTimeout(() => {
      emit({ type: "lobbyEntered" });
      setLobbyRounds({ arrivals, left: left - 1 });
    }, LOBBY_LINE_EVERY_MS);
    return () => clearTimeout(timer);
  }, [screen, arrivals, left, emit]);
  // Al salir de la sala de espera la cuenta vuelve a empezar para la próxima vez.
  if (screen !== "lobby" && lobbyRounds.left !== LOBBY_LINE_ROUNDS) setLobbyRounds({ arrivals, left: LOBBY_LINE_ROUNDS });

  // Respuestas: la base es el primer recuento cargado de cada actividad.
  const activityId = state?.activityId ?? null;
  const lastResponses = useRef<{ activityId: string; count: number } | null>(null);
  useEffect(() => {
    if (activityId === null || !loaded) {
      lastResponses.current = null;
      return;
    }
    const before = lastResponses.current;
    lastResponses.current = { activityId, count };
    if (before !== null && before.activityId === activityId && count > before.count) emit({ type: "responsesArriving" });
  }, [activityId, loaded, count, emit]);

  // Reloj: el mismo que pinta la ficha, solo en vivo. El cronómetro «Empezamos en» de la sala de espera no tiene
  // momentos de Geeky: sus frases («Manos arriba del teclado.») son de un ejercicio, no del inicio de la charla (M28).
  const [, repick] = useReducer((n: number) => n + 1, 0);
  const clock = state && screen === "live" ? pickClock(state.timer ?? null, state.activityEndsAtMs ?? null, Date.now()) : null;
  useClockMoments(clock?.endsAtMs ?? null, {
    last10: () => emit({ type: "timerLast10", relevant: true }),
    timeUp: () => {
      emit({ type: "timeUp" });
      // Vencida la actividad puede mandar el cronómetro del presentador: se vuelve a elegir el reloj.
      repick();
    },
  });

  return { direction: screen === "lobby" ? { ...direction, balloonHold: true } : direction, emit };
}
