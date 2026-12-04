export type SessionStatus = "lobby" | "live" | "ended";
export type ActivityPhase = "none" | "open" | "closed";

/** Aplausómetro. `id` es la revisión en que se lanzó: única y creciente dentro de la sesión. */
export interface CheerState { id: number; endsAtMs: number; totalSec: number } // endsAtMs: reloj del servidor
/** Efecto de un solo disparo («Celebrar»). */
export interface EffectState { id: number; kind: "confetti"; atMs: number }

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
  /** Reacciones visibles en el proyector. Un documento anterior a la Entrega 4 no lo trae: se lee como `true`. */
  reactionsEnabled: boolean;
  /** Pertenece al slide donde se lanzó: `navigate`, `openActivity` y `end` lo quitan. */
  cheer: CheerState | null;
  /** No se limpia nunca: el id y la antigüedad ya impiden repetirlo. */
  effect: EffectState | null;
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
    reactionsEnabled: true,
    cheer: null,
    effect: null,
  };
}
