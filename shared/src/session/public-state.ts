import type { ActivityResults, PublicActivity } from "../interactions/types";
import { toPublicActivity } from "../interactions/registry";
import type { Slide } from "../schema/presentation";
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
  activity: PublicActivity | null;
  results: ActivityResults | null;
  updatedAt: string;
}

export function buildPublicState(
  sessionId: string,
  state: SessionState,
  slides: Slide[],
  results: ActivityResults | null,
  updatedAtIso: string,
): PublicState {
  const interaction = state.activityId
    ? slides.find((s) => s.id === state.currentSlideId)?.interaction ?? null
    : null;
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
    activity: interaction ? toPublicActivity(interaction) : null,
    results: state.resultsVisible ? results : null,
    updatedAt: updatedAtIso,
  };
}
