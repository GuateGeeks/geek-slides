import { isHttpsUrl, type PublicState } from "@geek-slides/shared";
import { toGeekyAction, type GeekyActionId } from "../../components/geeky/catalog";
import type { RoomEvent, Surface } from "./director";

/** Lo que una superficie conoce en un instante. Solo datos que esa superficie ya tiene. */
export type RoomSnapshot = {
  state: PublicState | null;
  connection: "connecting" | "live" | "offline";
  /** Teléfono: opción propia en el quiz actual (la recién enviada aquí, o la que trae `useOwnResponse`). */
  ownOptionId: string | null;
  /** Teléfono: equipo propio. */
  teamId: string | null;
  /** `useOwnMember().loaded`: falso hasta su primera instantánea y tras un error. */
  memberLoaded: boolean;
  /** `cheerRunning(state.cheer, serverNow()) ? state.cheer.id : null`. */
  cheerRound: number | null;
};

/** Señal que el autor del deck puso en el slide actual, si este bundle la conoce. En un slide de tabla manda la tabla. */
function slideGeeky(state: PublicState): { action: GeekyActionId; say?: string } | null {
  const geeky = state.slide?.geeky ?? null;
  if (!geeky || (state.scoreboard ?? null) !== null) return null;
  const action = toGeekyAction(geeky.action);
  if (!action) return null;
  return geeky.say ? { action, say: geeky.say } : { action };
}

/**
 * Slide sin nada que hacer en el teléfono: sin actividad, sin contenido `phone` útil (texto, o algún enlace https) y
 * sin tabla de puntos (el teléfono pinta la tabla, spec 10.7). La misma regla que `isHintSlide` de `liveLayout.ts`.
 */
function isHint(state: PublicState): boolean {
  if (state.activity && state.activityId) return false;
  if ((state.scoreboard ?? null) !== null) return false;
  const phone = state.slide?.phone ?? null;
  if (!phone) return true;
  return (phone.body ?? "").trim() === "" && !(phone.links ?? []).some((link) => isHttpsUrl(link.url));
}

/** El teléfono ya sabe qué equipo tiene (o que no tiene): hay estado y el documento de miembro llegó. */
const known = (s: RoomSnapshot) => s.memberLoaded && s.state !== null;

/**
 * Compara dos instantes y devuelve lo que pasó entre ellos (spec 9.8, «De dónde sale cada evento»). Pura.
 * - La primera instantánea no es un evento: sin `prev` o sin `prev.state` no hay nada (recargar a mitad de
 *   sesión no celebra ni anuncia nada).
 * - Un `diff` puede traer varios eventos (un teléfono que vuelve de estar sin red): van todos y la cola decide.
 * - `connectionLost` no sale de aquí: lo emite cada superficie tras 1500 ms seguidos sin conexión.
 */
export function deriveRoomEvents(prev: RoomSnapshot | null, next: RoomSnapshot, surface: Surface): RoomEvent[] {
  const a = prev?.state ?? null;
  const b = next.state;
  if (!prev || !a || !b) return [];

  const events: RoomEvent[] = [];
  // `connecting` no es «perdida»: solo cuenta volver de `offline` con un estado ya leído.
  if (prev.connection === "offline" && next.connection === "live") events.push({ type: "connectionRestored" });

  // El final manda: lo demás que cambie en el mismo `diff` ya no se anuncia.
  if (b.status === "ended") {
    if (a.status !== "ended") events.push({ type: "sessionEnded" });
    return events;
  }

  const slideChanged = a.currentSlideId !== b.currentSlideId;
  if (slideChanged && b.currentSlideId) {
    events.push({
      type: "slideChanged",
      slideId: b.currentSlideId,
      hint: isHint(b),
      // El teléfono no hace nada con la señal del slide: la suya depende de lo que la persona puede hacer.
      geeky: surface === "projector" ? slideGeeky(b) : null,
    });
  }

  if (a.activityPhase === "open" && b.activityPhase === "closed" && a.activityId !== null && a.activityId === b.activityId) {
    events.push({ type: "activityClosed" });
  }

  if (a.status === "lobby" && b.status === "live") events.push({ type: "sessionStarted", slideHasGeeky: slideGeeky(b) !== null });

  const published = !a.resultsVisible && b.resultsVisible && b.results !== null && b.activityId !== null;
  if (published && b.results && b.activityId) {
    const results = b.results;
    const isQuiz = results.type === "quiz";
    events.push({
      type: "resultsPublished",
      activityId: b.activityId,
      // un quiz sin respuestas se trata como «no quiz»
      quizRatio: isQuiz && results.respondents > 0 ? results.correctCount / results.respondents : null,
    });
    // Veredicto propio: solo en la instantánea en que se publican y con la respuesta ya conocida (al recargar no hay).
    if (surface === "phone" && isQuiz && next.ownOptionId !== null) {
      events.push({ type: "quizVerdict", correct: results.correctOptionId === next.ownOptionId });
    }
  }

  if ((a.teams ?? null) === null && (b.teams ?? null) !== null) events.push({ type: "teamsFormed" });
  // Equipo propio: no dispara al recargar ni tras un error del oyente (antes y después hay que saber qué equipo había).
  if (surface === "phone" && known(prev) && known(next) && next.teamId !== null && prev.teamId !== next.teamId) {
    events.push({ type: "ownTeamAssigned" });
  }

  const scoreboard = b.scoreboard ?? null;
  if ((a.scoreboard ?? null) === null && scoreboard !== null && b.currentSlideId) {
    events.push({ type: "scoreboardShown", slideId: b.currentSlideId, hasPoints: scoreboard.individuals.length > 0 });
  }

  // Ronda nueva: su id no estaba ya en el estado anterior. Si estaba (se recargó a mitad de la ronda y el reloj de
  // servidor se asentó después), `cheerRound` cambia sin que la ronda empiece: es estado, no evento (spec 10.5).
  const cheerWas = a.cheer?.id ?? null;
  if (next.cheerRound !== null && next.cheerRound !== prev.cheerRound && next.cheerRound !== cheerWas) {
    events.push({ type: "cheerStarted" });
  }
  // Terminó por tiempo o por `stopCheer` (la marca sigue en el estado); si cambió el slide, la ronda se fue con él.
  if (prev.cheerRound !== null && next.cheerRound === null && (b.cheer ?? null) !== null && !slideChanged) {
    events.push({ type: "cheerEnded" });
  }

  return events;
}
