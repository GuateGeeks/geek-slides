import {
  assignTeams,
  buildPublicState,
  idSchema,
  requestIdSchema,
  teamSizes,
  type ActivityResults,
  type PublicState,
  type Scoreboard,
} from "@geek-slides/shared";
import { z } from "zod";
import { db, Timestamp } from "../lib/admin";
import { fail, makeCallable, type CallContext } from "../lib/callable";
import { sessionReceiptRef } from "../lib/receipts";
import { loadVersion, readSession, sessionDocFromState } from "./sessionStore";

export const formTeamsSchema = z.object({
  requestId: requestIdSchema,
  sessionId: idSchema,
  expectedRevision: z.number().int().min(0),
  reshuffle: z.boolean().optional(),
});

export type FormTeamsInput = z.infer<typeof formTeamsSchema>;
export type FormTeamsResult = { revision: number; publicState: PublicState; teamSizes: Record<string, number> };

/**
 * Reparte al azar y parejo a los miembros sin equipo (o a todos con `reshuffle`). Las respuestas ya enviadas
 * conservan el `teamId` con el que se guardaron: un `reshuffle` no las reescribe.
 */
export async function handleFormTeams(
  ctx: CallContext,
  data: FormTeamsInput,
  opts: { rand?: () => number } = {},
): Promise<FormTeamsResult> {
  const { requestId, sessionId, expectedRevision, reshuffle = false } = data;
  const rand = opts.rand ?? Math.random;
  const sessionRef = db.collection("sessions").doc(sessionId);
  const receiptRef = sessionReceiptRef(sessionId, ctx.uid, requestId);
  const publicRef = sessionRef.collection("public").doc("state");

  // Las versiones son inmutables: se leen antes de la transacción.
  const pre = await sessionRef.get();
  if (!pre.exists || pre.get("hostId") !== ctx.uid) fail("FORBIDDEN", "No tienes acceso a esta sesión.");
  const { slides, teams } = await loadVersion(pre.get("presentationId"), pre.get("versionId"));
  if (!teams || teams.length === 0) fail("INVALID_ARGUMENT", "Esta presentación no define equipos.");
  const teamIds = teams.map((t) => t.id);

  return db.runTransaction(async (tx): Promise<FormTeamsResult> => {
    // Todas las lecturas primero.
    const receipt = await tx.get(receiptRef);
    if (receipt.exists) {
      if (receipt.get("op") !== "formTeams") fail("INVALID_ARGUMENT", "requestId ya usado en otra operación.");
      return receipt.get("result") as FormTeamsResult;
    }

    const session = await readSession(tx, sessionId);
    if (session.data.hostId !== ctx.uid) fail("FORBIDDEN", "No tienes acceso a esta sesión.");
    if (session.state.status === "ended") fail("SESSION_ENDED", "La sesión ya finalizó.");
    if (session.state.revision !== expectedRevision) {
      fail("REVISION_CONFLICT", "El estado cambió. Actualiza el panel.", { currentRevision: session.state.revision });
    }
    const publicSnap = await tx.get(publicRef);
    // A lo sumo el cupo de la sesión (300 miembros).
    const members = await tx.get(sessionRef.collection("members"));

    const existing = new Map<string, string | undefined>(
      members.docs.map((d) => [d.id, d.get("teamId") as string | undefined]),
    );
    const current: Record<string, string> = {};
    if (!reshuffle) {
      for (const [uid, teamId] of existing) if (teamId !== undefined && teamIds.includes(teamId)) current[uid] = teamId;
    }
    const assignment = assignTeams([...existing.keys()], teamIds, current, rand);
    const sizes = teamSizes(teamIds, assignment);

    const next = { ...session.state, teamsFormed: true, revision: session.state.revision + 1 };
    const results = (publicSnap.get("results") as ActivityResults | null | undefined) ?? null;
    const scoreboard = (publicSnap.get("scoreboard") as Scoreboard | null | undefined) ?? null;
    const now = Timestamp.now();
    const publicState = buildPublicState(sessionId, next, slides, results, now.toDate().toISOString(), { teams, scoreboard });
    const result: FormTeamsResult = { revision: next.revision, publicState, teamSizes: sizes };

    for (const [uid, teamId] of Object.entries(assignment)) {
      if (existing.get(uid) !== teamId) tx.update(sessionRef.collection("members").doc(uid), { teamId });
    }
    tx.update(session.ref, { ...sessionDocFromState(next), teamSizes: sizes, updatedAt: now });
    tx.set(publicRef, publicState);
    tx.set(receiptRef, { op: "formTeams", result, createdAt: now });
    return result;
  });
}

export const formTeams = makeCallable(formTeamsSchema, handleFormTeams, { name: "formTeams" });
