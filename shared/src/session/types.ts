export type SessionStatus = "lobby" | "live" | "ended";
export type ActivityPhase = "none" | "open" | "closed";

export interface SessionState {
  status: SessionStatus;
  currentSlideId: string | null;
  h: number;
  v: number;
  fragmentIndex: -1;
  activityId: string | null;
  phase: ActivityPhase;
  openedAtMs: number | null;
  revision: number;
  resultsVisible: boolean;
  liveResults: boolean;
  autoApproveText: boolean;
  timerEndsAtMs: number | null;
  timerTotalSec: number | null;
  startedAtMs: number | null;
  teamsFormed: boolean;
  /** Quiz cuyos resultados ya se publicaron: al volver a su slide entran cerrados. No va al estado público. */
  revealedActivityIds: string[];
  /** Alias en la tabla de puntos del proyector; apagado, todos son «Participante N». */
  scoreboardNames: boolean;
}

export function initialSessionState(liveResults: boolean, autoApproveText: boolean): SessionState {
  return {
    status: "lobby",
    currentSlideId: null,
    h: 0,
    v: 0,
    fragmentIndex: -1,
    activityId: null,
    phase: "none",
    openedAtMs: null,
    revision: 0,
    resultsVisible: false,
    liveResults,
    autoApproveText,
    timerEndsAtMs: null,
    timerTotalSec: null,
    startedAtMs: null,
    teamsFormed: false,
    revealedActivityIds: [],
    scoreboardNames: false,
  };
}
