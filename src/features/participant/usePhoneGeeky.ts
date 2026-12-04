import { useEffect, useReducer, useRef } from "react";
import type { ErrorCode, PublicState } from "@geek-slides/shared";
import { baseMood, type RoomEvent } from "../../lib/geeky/director";
import { deriveRoomEvents, type RoomSnapshot } from "../../lib/geeky/roomEvents";
import { useGeekyDirector, type GeekyDirection } from "../../lib/geeky/useGeekyDirector";
import { buzz } from "../../lib/haptics";
import { pickClock } from "../../lib/pickClock";
import { serverNow } from "../../lib/serverClock";
import { useCheerRunning } from "../../lib/useCheerRunning";
import { useClockMoments } from "../../lib/useClockMoments";
import type { Connection } from "../sessions/usePublicState";

/** Dónde va el único Geeky de la pantalla (spec 9.10). `null` solo con la redirección `FORBIDDEN`. */
export type PhoneGeekySlot = "hero" | "lobby" | "slide" | "status" | "cheer" | null;

/** Pantalla del teléfono, con las mismas condiciones y en el mismo orden que los retornos de `ParticipantPage`. */
export type PhoneScreen = "forbidden" | "gone" | "error" | "connecting" | "ended" | "lobby" | "live";

export function phoneScreen(state: PublicState | null, errorCode: ErrorCode | null): PhoneScreen {
  if (errorCode === "FORBIDDEN") return "forbidden";
  if (errorCode === "SESSION_ENDED") return "gone";
  if (!state) return errorCode ? "error" : "connecting";
  return state.status;
}

/** Señal de entrada de cada pantalla. En vivo no hay (Geeky reacciona a la sala) y la de error sale del propio error. */
const ENTRY: Partial<Record<PhoneScreen, RoomEvent>> = {
  connecting: { type: "connecting" },
  lobby: { type: "lobbyEntered" },
  ended: { type: "sessionEnded" },
  gone: { type: "sessionGone" },
};

/** «Sin conexión» solo cuenta tras este tiempo seguido: un parpadeo de la red no es una pérdida. */
const OFFLINE_MS = 1500;
/** El final de una ronda solo cuenta si se observa (pestaña visible y a tiempo), como los cruces del reloj. */
const LATE_MS = 1500;

/**
 * Geeky del teléfono (spec 9.8, «Cableado»). Se llama una vez en `ParticipantPage`, antes de los retornos
 * tempranos. Decide en qué hueco va Geeky y convierte lo que la página ya sabe en eventos para el director:
 * - la señal de entrada al cambiar de pantalla;
 * - lo que cambió entre dos instantes (`deriveRoomEvents`; la primera instantánea no es un evento);
 * - `connectionLost` tras 1500 ms seguidos sin conexión, y `error` cuando falla el oyente;
 * - `timerLast10` y `timeUp` con la hora del reloj que la persona ve (`pickClock`), más la vibración del final.
 * Devuelve también `emit`: los toques, el envío de una respuesta y «Celebrar» nacen en la página y entran a
 * esta misma cola. Nada de lo que emite lleva datos de personas.
 */
export function usePhoneGeeky(input: {
  state: PublicState | null;
  connection: Connection;
  errorCode: ErrorCode | null;
  /** Quiz actual: la opción recién enviada en esta pestaña o, si no, la de `useOwnResponse`. */
  ownOptionId: string | null;
  /** La persona ya respondió la actividad actual. */
  answered: boolean;
  teamId: string | null;
  memberLoaded: boolean;
}): { direction: GeekyDirection; emit: (...events: RoomEvent[]) => void; slot: PhoneGeekySlot } {
  const { state, connection, errorCode, ownOptionId, answered, teamId, memberLoaded } = input;
  const screen = phoneScreen(state, errorCode);
  const live = screen === "live" && state !== null;

  const cheer = state?.cheer ?? null;
  const cheerOn = useCheerRunning(cheer);
  // El botón de aplauso solo existe en vivo: ahí manda sobre el slide y sobre la actividad.
  const clapping = live && cheerOn;

  const hasActivity = live && Boolean(state.activity && state.activityId);
  const activityOpen = hasActivity && state.activityPhase === "open";
  const editable = activityOpen && (state.activity?.allowUpdate ?? false);
  // Controles junto a Geeky: la entrada de una actividad que aún admite envío, o el botón gigante.
  const controlsNearby = clapping || (activityOpen && (!answered || editable));

  const slot: PhoneGeekySlot =
    screen === "forbidden" ? null : screen === "lobby" ? "lobby" : screen !== "live" ? "hero" : clapping ? "cheer" : hasActivity ? "status" : "slide";

  const scope = screen === "live" ? `slide:${state?.currentSlideId ?? ""}` : screen;
  const mood = baseMood("phone", {
    offline: connection === "offline",
    lobby: screen === "lobby",
    ended: screen === "ended",
    activityOpen,
    answered,
  });
  const { direction, emit } = useGeekyDirector("phone", mood, scope, { screen, controlsNearby });

  // Entrada de pantalla. Mientras no hay estado, «conectando» solo suena si de verdad se está conectando: sin
  // red la pantalla dice «Reconectando…» y Geeky espera preocupado. La referencia evita repetirla en la segunda
  // pasada de StrictMode.
  const entry = screen === "connecting" && connection === "offline" ? null : screen;
  const entered = useRef<PhoneScreen | null>(null);
  useEffect(() => {
    if (entered.current === entry) return;
    entered.current = entry;
    const event = entry ? ENTRY[entry] : undefined;
    if (event) emit(event);
  }, [entry, emit]);

  // Lo que cambió en la sala o en este dispositivo. `cheerRound` sale del mismo gancho que usan el proyector y el panel.
  const cheerRound = cheerOn && cheer ? cheer.id : null;
  const previous = useRef<RoomSnapshot | null>(null);
  useEffect(() => {
    const next: RoomSnapshot = { state, connection, ownOptionId, teamId, memberLoaded, cheerRound };
    const derived = deriveRoomEvents(previous.current, next, "phone");
    previous.current = next;
    const endsAtMs = next.state?.cheer?.endsAtMs ?? null;
    const missed = document.hidden || endsAtMs === null || Math.abs(serverNow() - endsAtMs) > LATE_MS;
    const events = missed ? derived.filter((event) => event.type !== "cheerEnded") : derived;
    if (events.length > 0) emit(...events);
  }, [state, connection, ownOptionId, teamId, memberLoaded, cheerRound, emit]);

  // Error del oyente: el aviso lleva el motivo y reacciona el Geeky del hueco actual. Sin estado es además la
  // señal de entrada de la pantalla de error. La cuenta equivocada y la sesión borrada tienen su propia pantalla.
  const listenerFailed = errorCode !== null && errorCode !== "FORBIDDEN" && errorCode !== "SESSION_ENDED";
  const failed = useRef(false);
  useEffect(() => {
    if (failed.current === listenerFailed) return;
    failed.current = listenerFailed;
    if (listenerFailed) emit({ type: "error" });
  }, [listenerFailed, emit]);

  // Sin conexión durante 1500 ms seguidos (`connecting` no cuenta). Con un error a la vista ya hay un aviso
  // que dice qué pasó: un mensaje por problema.
  const offline = connection === "offline" && errorCode === null;
  useEffect(() => {
    if (!offline) return;
    const timer = setTimeout(() => emit({ type: "connectionLost" }), OFFLINE_MS);
    return () => clearTimeout(timer);
  }, [offline, emit]);

  // Reloj: el mismo que pinta la cabecera, solo en vivo. El «Empezamos en» de la sala de espera no es un
  // ejercicio: sin frases de últimos segundos («Cierra tu idea.») ni vibración en cero (spec 9.8, 9.10).
  const [, repick] = useReducer((n: number) => n + 1, 0);
  const clock = state && screen === "live" ? pickClock(state.timer ?? null, state.activityEndsAtMs ?? null, Date.now()) : null;
  // Los últimos segundos importan si no hay nada abierto que responder, o si la respuesta aún se puede cambiar.
  const relevant = !activityOpen || (answered && editable);
  useClockMoments(clock?.endsAtMs ?? null, {
    last10: () => emit({ type: "timerLast10", relevant }),
    timeUp: () => {
      buzz("timeUp");
      emit({ type: "timeUp" });
      // Vencida la actividad puede mandar el cronómetro del presentador: se vuelve a elegir el reloj.
      repick();
    },
  });

  // Sala de espera: el globo queda fijo en reposo hasta la frase siguiente (la de entrada, luego la de cada toque). Un
  // globo quieto no es movimiento; no hay ronda de frases, así que nada se repite solo. En las demás pantallas, `balloonMs`.
  return { direction: screen === "lobby" ? { ...direction, balloonHold: true } : direction, emit, slot };
}
