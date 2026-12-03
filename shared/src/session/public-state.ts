import type { ActivityResults, PublicActivity } from "../interactions/types";
import { toPublicActivity } from "../interactions/registry";
import type { Layout, Slide } from "../schema/presentation";
import type { Team } from "../teams";
import type { Scoreboard } from "./scoreboard";
import type { ActivityPhase, SessionState, SessionStatus } from "./types";

export interface PublicState {
  sessionId: string;
  status: SessionStatus;
  currentSlideId: string | null;
  horizontalIndex: number;
  verticalIndex: number;
  fragmentIndex: -1;
  activityId: string | null;
  activityPhase: ActivityPhase;
  revision: number;
  resultsVisible: boolean;
  liveResults: boolean;
  slide: {
    title: string;
    layout: Layout;
    kicker: string | null;
    phone: { body: string | null; links: { label: string; url: string }[] } | null;
  } | null;
  timer: { endsAtMs: number; totalSec: number } | null;
  activityEndsAtMs: number | null;
  activity: PublicActivity | null;
  results: ActivityResults | null;
  /** null hasta formar equipos. */
  teams: Team[] | null;
  /** Solo en un slide `scoreboard`; los clientes toleran que falte. */
  scoreboard: Scoreboard | null;
  updatedAt: string;
}

export function buildPublicState(
  sessionId: string,
  state: SessionState,
  slides: Slide[],
  results: ActivityResults | null,
  updatedAtIso: string,
  extras: { teams?: Team[] | null; scoreboard?: Scoreboard | null } = {},
): PublicState {
  const interaction = state.activityId
    ? slides.find((s) => s.id === state.currentSlideId)?.interaction ?? null
    : null;
  const current = state.currentSlideId ? slides.find((s) => s.id === state.currentSlideId) : undefined;
  return {
    sessionId,
    status: state.status,
    currentSlideId: state.currentSlideId,
    horizontalIndex: state.h,
    verticalIndex: state.v,
    fragmentIndex: state.fragmentIndex,
    activityId: state.activityId,
    activityPhase: state.phase,
    revision: state.revision,
    resultsVisible: state.resultsVisible,
    liveResults: state.liveResults,
    slide: current
      ? {
          title: current.title,
          layout: current.layout ?? "content",
          kicker: current.kicker ?? null,
          phone: current.phone ? { body: current.phone.body ?? null, links: current.phone.links ?? [] } : null,
        }
      : null,
    timer:
      state.timerEndsAtMs !== null && state.timerTotalSec !== null
        ? { endsAtMs: state.timerEndsAtMs, totalSec: state.timerTotalSec }
        : null,
    activityEndsAtMs:
      interaction && state.phase === "open" && state.openedAtMs !== null && interaction.timeLimitSeconds !== null
        ? state.openedAtMs + interaction.timeLimitSeconds * 1000
        : null,
    activity: interaction ? toPublicActivity(interaction) : null,
    results: state.resultsVisible ? results : null,
    teams: state.teamsFormed ? (extras.teams ?? null) : null,
    scoreboard: extras.scoreboard ?? null,
    updatedAt: updatedAtIso,
  };
}
