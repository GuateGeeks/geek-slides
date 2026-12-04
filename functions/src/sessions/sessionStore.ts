import type { CheerState, EffectState, Slide, SessionState, Team } from "@geek-slides/shared";
import type { Transaction } from "firebase-admin/firestore";
import { db, Timestamp } from "../lib/admin";
import { fail } from "../lib/callable";

export const SESSION_CAPACITY = 300;
export const JOIN_CODE_TTL_MS = 12 * 3600_000;
export const JOIN_FAILURE_LIMIT = 10;
export const JOIN_FAILURE_WINDOW_MS = 10 * 60_000;

/** Documento de sesión: campos de SessionState con `openedAt` como Timestamp. */
export function sessionDocFromState(state: SessionState): Record<string, unknown> {
  const { openedAtMs, ...rest } = state;
  return { ...rest, openedAt: openedAtMs === null ? null : Timestamp.fromMillis(openedAtMs) };
}

export function sessionStateFromDoc(data: FirebaseFirestore.DocumentData): SessionState {
  const openedAt = data.openedAt as Timestamp | null | undefined;
  return {
    status: data.status,
    currentSlideId: data.currentSlideId ?? null,
    h: data.h,
    v: data.v,
    fragmentIndex: -1,
    activityId: data.activityId ?? null,
    phase: data.phase,
    openedAtMs: openedAt ? openedAt.toMillis() : null,
    revision: data.revision,
    resultsVisible: data.resultsVisible,
    liveResults: data.liveResults,
    autoApproveText: data.autoApproveText ?? false,
    timerEndsAtMs: data.timerEndsAtMs ?? null,
    timerTotalSec: data.timerTotalSec ?? null,
    startedAtMs: data.startedAtMs ?? null,
    teamsFormed: data.teamsFormed ?? false,
    revealedActivityIds: (data.revealedActivityIds as string[] | undefined) ?? [],
    scoreboardNames: data.scoreboardNames ?? false,
    // Un documento escrito antes de la Entrega 4 no trae estos tres: reacciones encendidas, sin aplausómetro ni efecto.
    reactionsEnabled: data.reactionsEnabled ?? true,
    cheer: (data.cheer as CheerState | null | undefined) ?? null,
    effect: (data.effect as EffectState | null | undefined) ?? null,
  };
}

export interface SessionRead {
  ref: FirebaseFirestore.DocumentReference;
  data: FirebaseFirestore.DocumentData;
  state: SessionState;
}

export async function readSession(tx: Transaction, sessionId: string): Promise<SessionRead> {
  const ref = db.collection("sessions").doc(sessionId);
  const snap = await tx.get(ref);
  if (!snap.exists) fail("FORBIDDEN", "No tienes acceso a esta sesión.");
  const data = snap.data()!;
  return { ref, data, state: sessionStateFromDoc(data) };
}

export interface VersionData {
  slides: Slide[];
  teams: Team[] | null;
}

const versionCache = new Map<string, VersionData>();

/** Las versiones son inmutables, así que se cachean por presentationId/versionId. */
export async function loadVersion(presentationId: string, versionId: string): Promise<VersionData> {
  const cacheKey = `${presentationId}/${versionId}`;
  const hit = versionCache.get(cacheKey);
  if (hit) return hit;
  const snap = await db.doc(`presentations/${presentationId}/versions/${versionId}`).get();
  if (!snap.exists) fail("INVALID_ARGUMENT", "La versión no existe.");
  const settings = snap.get("settings") as { teams?: Team[] } | undefined;
  const version: VersionData = { slides: snap.get("slides") as Slide[], teams: settings?.teams ?? null };
  versionCache.set(cacheKey, version);
  return version;
}
