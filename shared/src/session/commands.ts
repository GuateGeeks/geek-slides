import { z } from "zod";
import "../locale";
import type { ErrorCode } from "../errors";
import { idSchema } from "../ids";
import type { Interaction } from "../interactions/types";
import { CHEER_MAX_SECONDS, CHEER_MIN_SECONDS } from "../live";
import type { Slide } from "../schema/presentation";
import { orderSlides } from "./slides";
import type { SessionState } from "./types";

export const commandSchema = z.discriminatedUnion("command", [
  z.strictObject({ command: z.literal("start") }),
  z.strictObject({ command: z.literal("navigate"), targetSlideId: idSchema }),
  z.strictObject({ command: z.literal("openActivity") }),
  z.strictObject({ command: z.literal("closeActivity") }),
  z.strictObject({ command: z.literal("publishResults") }),
  z.strictObject({ command: z.literal("hideResults") }),
  z.strictObject({ command: z.literal("refreshResults") }),
  z.strictObject({ command: z.literal("setLiveResults"), enabled: z.boolean() }),
  z.strictObject({ command: z.literal("setAutoApprove"), enabled: z.boolean() }),
  z.strictObject({ command: z.literal("setScoreboardNames"), enabled: z.boolean() }),
  z.strictObject({ command: z.literal("startTimer"), seconds: z.number().int().min(5).max(7200) }),
  z.strictObject({ command: z.literal("stopTimer") }),
  z.strictObject({ command: z.literal("end") }),
  z.strictObject({ command: z.literal("setReactions"), enabled: z.boolean() }),
  z.strictObject({ command: z.literal("startCheer"), seconds: z.number().int().min(CHEER_MIN_SECONDS).max(CHEER_MAX_SECONDS) }),
  z.strictObject({ command: z.literal("stopCheer") }),
  z.strictObject({ command: z.literal("clearCheer") }),
  z.strictObject({ command: z.literal("celebrate") }),
]);

export type Command = z.infer<typeof commandSchema>;

export type CommandResult =
  | { ok: true; state: SessionState; recomputeResults: boolean; recomputeScoreboard: boolean }
  | { ok: false; code: ErrorCode; message: string };

const fail = (code: ErrorCode, message: string): CommandResult => ({ ok: false, code, message });
const invalid = (message: string) => fail("INVALID_ARGUMENT", message);

/**
 * Estado resultante de ubicarse en un slide: abre su actividad (si tiene) y oculta resultados si cambia.
 * Un quiz con la respuesta ya revelada entra cerrado: nadie puede responder después de ver la correcta.
 * El aplausómetro pertenece al slide donde se lanzó: no sigue en el siguiente.
 */
function enterSlide(state: SessionState, slide: Slide, nowMs: number): SessionState {
  const activityId = slide.interaction?.id ?? null;
  const opens = activityId !== null && !(slide.interaction?.type === "quiz" && state.revealedActivityIds.includes(activityId));
  return {
    ...state,
    currentSlideId: slide.id,
    h: slide.h,
    v: slide.v,
    fragmentIndex: -1,
    activityId,
    phase: activityId ? (opens ? "open" : "closed") : "none",
    openedAtMs: opens ? nowMs : null,
    resultsVisible: activityId !== null && activityId === state.activityId ? state.resultsVisible : false,
    cheer: null,
  };
}

const isScoreboard = (slides: Slide[], id: string | null) => slides.find((s) => s.id === id)?.scoreboard === true;

function isQuiz(state: SessionState, slides: Slide[]): boolean {
  return slides.find((s) => s.id === state.currentSlideId)?.interaction?.type === "quiz";
}

export function applyCommand(state: SessionState, slides: Slide[], cmd: Command, nowMs: number): CommandResult {
  if (state.status === "ended") return fail("SESSION_ENDED", "La sesión ya finalizó");

  const next = (patch: Partial<SessionState>, recomputeResults: boolean, recomputeScoreboard = false): CommandResult => ({
    ok: true,
    state: { ...state, ...patch, revision: state.revision + 1 },
    recomputeResults,
    recomputeScoreboard,
  });

  if (state.status === "lobby" && cmd.command !== "start" && cmd.command !== "setLiveResults" && cmd.command !== "setAutoApprove" && cmd.command !== "setScoreboardNames" && cmd.command !== "startTimer" && cmd.command !== "stopTimer" && cmd.command !== "end" && cmd.command !== "setReactions") {
    return invalid("La sesión no ha iniciado");
  }

  switch (cmd.command) {
    case "start": {
      if (state.status !== "lobby") return invalid("La sesión ya inició");
      const first = orderSlides(slides)[0];
      if (!first) return invalid("La presentación no tiene slides");
      // El cronómetro de la sala de espera no sigue en el primer slide.
      const entered = enterSlide(
        { ...state, status: "live", activityId: null, resultsVisible: false, startedAtMs: nowMs, timerEndsAtMs: null, timerTotalSec: null },
        first,
        nowMs,
      );
      return { ok: true, state: { ...entered, revision: state.revision + 1 }, recomputeResults: false, recomputeScoreboard: first.scoreboard === true };
    }
    case "navigate": {
      const target = slides.find((s) => s.id === cmd.targetSlideId);
      if (!target) return invalid("El slide de destino no existe");
      if (target.id === state.currentSlideId) return invalid("Ya estás en ese slide");
      const expired = state.timerEndsAtMs !== null && state.timerEndsAtMs <= nowMs;
      const entered = enterSlide(expired ? { ...state, timerEndsAtMs: null, timerTotalSec: null } : state, target, nowMs);
      return { ok: true, state: { ...entered, revision: state.revision + 1 }, recomputeResults: false, recomputeScoreboard: target.scoreboard === true };
    }
    case "openActivity":
      if (!state.activityId) return invalid("Este slide no tiene actividad");
      if (state.phase !== "closed") return invalid("La actividad ya está abierta");
      if (state.resultsVisible && isQuiz(state, slides)) return invalid("Oculta los resultados antes de reabrir el quiz");
      // El medidor no puede tapar una entrada.
      return next({ phase: "open", openedAtMs: nowMs, cheer: null }, false);
    case "closeActivity":
      if (state.phase !== "open") return invalid("No hay una actividad abierta");
      return next({ phase: "closed" }, state.resultsVisible);
    case "publishResults":
      if (!state.activityId) return invalid("Este slide no tiene actividad");
      if (state.resultsVisible) return invalid("Los resultados ya están publicados");
      // Publicar un quiz lo cierra y lo recuerda: así nadie responde después de ver la correcta, ni al volver a su slide.
      if (isQuiz(state, slides)) {
        const revealedActivityIds = state.revealedActivityIds.includes(state.activityId)
          ? state.revealedActivityIds
          : [...state.revealedActivityIds, state.activityId];
        return next({ resultsVisible: true, phase: "closed", revealedActivityIds }, true);
      }
      return next({ resultsVisible: true }, true);
    case "hideResults":
      if (!state.resultsVisible) return invalid("Los resultados no están publicados");
      return next({ resultsVisible: false }, false);
    case "refreshResults":
      // En un slide de tabla de puntos no hay resultados de actividad: solo se recalcula la tabla.
      if (isScoreboard(slides, state.currentSlideId)) return next({}, false, true);
      if (!state.resultsVisible) return invalid("Los resultados no están publicados");
      return next({}, true);
    case "setLiveResults":
      // Al apagar en vivo con resultados visibles se recalcula la instantánea: así el proyector y los móviles congelan los conteos actuales.
      return next({ liveResults: cmd.enabled }, state.resultsVisible && !cmd.enabled);
    case "setAutoApprove":
      return next({ autoApproveText: cmd.enabled }, false);
    case "setScoreboardNames":
      // En el slide de la tabla se recalcula para que el proyector muestre (u oculte) los alias de inmediato.
      return next({ scoreboardNames: cmd.enabled }, false, isScoreboard(slides, state.currentSlideId));
    case "startTimer":
      return next({ timerEndsAtMs: nowMs + cmd.seconds * 1000, timerTotalSec: cmd.seconds }, false);
    case "stopTimer":
      if (state.timerEndsAtMs === null) return invalid("No hay un cronómetro en curso");
      return next({ timerEndsAtMs: null, timerTotalSec: null }, false);
    case "end":
      return next({ status: "ended", phase: state.activityId ? "closed" : "none", cheer: null }, state.resultsVisible);
    case "setReactions":
      return next({ reactionsEnabled: cmd.enabled }, false);
    case "startCheer":
      if (state.phase === "open") return invalid("Cierra la actividad antes de lanzar el aplausómetro");
      // `id` es la revisión que deja este comando: única y creciente dentro de la sesión.
      return next({ cheer: { id: state.revision + 1, endsAtMs: nowMs + cmd.seconds * 1000, totalSec: cmd.seconds } }, false);
    case "stopCheer":
      if (state.cheer === null) return invalid("No hay un aplausómetro en pantalla");
      // Ya vencido: se acepta sin cambio, como `stopTimer` con un cronómetro vencido. En curso: termina ya y sigue en pantalla con su pico.
      if (state.cheer.endsAtMs <= nowMs) return next({}, false);
      return next({ cheer: { ...state.cheer, endsAtMs: nowMs } }, false);
    case "clearCheer":
      if (state.cheer === null) return invalid("No hay un aplausómetro en pantalla");
      return next({ cheer: null }, false);
    case "celebrate":
      return next({ effect: { id: state.revision + 1, kind: "confetti", atMs: nowMs } }, false);
  }
}

/** ¿Acepta respuestas esta actividad ahora mismo? */
export function isActivityOpen(state: SessionState, interaction: Interaction, nowMs: number): boolean {
  if (state.status !== "live" || state.phase !== "open" || state.activityId !== interaction.id) return false;
  if (interaction.timeLimitSeconds === null) return true;
  if (state.openedAtMs === null) return false;
  return nowMs < state.openedAtMs + interaction.timeLimitSeconds * 1000;
}
