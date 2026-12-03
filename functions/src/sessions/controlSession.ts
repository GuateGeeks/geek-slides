import {
  applyCommand,
  buildPublicState,
  commandSchema,
  idSchema,
  requestIdSchema,
  type ActivityResults,
  type Command,
  type PublicState,
  type Scoreboard,
} from "@geek-slides/shared";
import { z } from "zod";
import { db, Timestamp } from "../lib/admin";
import { fail, makeCallable, type CallContext } from "../lib/callable";
import { sessionReceiptRef } from "../lib/receipts";
import { computeResults } from "./results";
import { readScoreboard } from "./scoreboard";
import { loadVersion, readSession, sessionDocFromState } from "./sessionStore";

const baseShape = {
  requestId: requestIdSchema,
  sessionId: idSchema,
  expectedRevision: z.number().int().min(0),
};

export const controlSessionSchema = z.looseObject(baseShape).transform((raw, ctx) => {
  const { requestId, sessionId, expectedRevision, ...rest } = raw;
  const cmd = commandSchema.safeParse(rest);
  if (!cmd.success) {
    for (const issue of cmd.error.issues) ctx.addIssue({ code: "custom", message: issue.message, path: issue.path });
    return z.NEVER;
  }
  return { requestId, sessionId, expectedRevision, ...cmd.data };
});

export type ControlSessionInput = { requestId: string; sessionId: string; expectedRevision: number } & Command;
export type ControlSessionResult = { revision: number; publicState: PublicState };

export async function handleControlSession(ctx: CallContext, data: ControlSessionInput): Promise<ControlSessionResult> {
  const { requestId, sessionId, expectedRevision, ...cmd } = data;
  const receiptRef = sessionReceiptRef(sessionId, ctx.uid, requestId);
  const publicRef = db.collection("sessions").doc(sessionId).collection("public").doc("state");

  // Las versiones son inmutables: se leen antes de la transacción.
  const pre = await db.collection("sessions").doc(sessionId).get();
  if (!pre.exists || pre.get("hostId") !== ctx.uid) fail("FORBIDDEN", "No tienes acceso a esta sesión.");
  const { slides, teams } = await loadVersion(pre.get("presentationId"), pre.get("versionId"));

  return db.runTransaction(async (tx): Promise<ControlSessionResult> => {
    const receipt = await tx.get(receiptRef);
    if (receipt.exists) {
      if (receipt.get("op") !== "controlSession") fail("INVALID_ARGUMENT", "requestId ya usado en otra operación.");
      return receipt.get("result") as ControlSessionResult;
    }

    const session = await readSession(tx, sessionId);
    if (session.data.hostId !== ctx.uid) fail("FORBIDDEN", "No tienes acceso a esta sesión.");
    const publicSnap = await tx.get(publicRef);
    // Al finalizar, el código se libera solo si aún apunta a esta sesión (las lecturas van antes de las escrituras).
    const joinCodeRef = cmd.command === "end" ? db.collection("joinCodes").doc(session.data.joinCodeHash as string) : null;
    const joinCodeSnap = joinCodeRef ? await tx.get(joinCodeRef) : null;

    if (session.state.revision !== expectedRevision) {
      fail("REVISION_CONFLICT", "El estado cambió. Actualiza el panel.", { currentRevision: session.state.revision });
    }

    const nowMs = Date.now();
    const applied = applyCommand(session.state, slides, cmd, nowMs);
    if (!applied.ok) fail(applied.code, applied.message);
    const next = applied.state;

    const interaction = next.currentSlideId
      ? (slides.find((s) => s.id === next.currentSlideId)?.interaction ?? null)
      : null;
    let results: ActivityResults | null = null;
    if (next.resultsVisible && interaction) {
      if (applied.recomputeResults) {
        results = await computeResults(tx, sessionId, interaction, { teams, slides });
      } else if (next.activityId === session.state.activityId) {
        results = (publicSnap.get("results") as ActivityResults | null | undefined) ?? null;
      }
    }

    // Fuera de un slide `scoreboard` no hay tabla; dentro, se recalcula solo al entrar o con refreshResults.
    let scoreboard: Scoreboard | null = null;
    if (slides.find((s) => s.id === next.currentSlideId)?.scoreboard === true) {
      scoreboard = applied.recomputeScoreboard
        ? await readScoreboard(tx, sessionId, slides, teams, next.teamsFormed, next.scoreboardNames)
        : ((publicSnap.get("scoreboard") as Scoreboard | null | undefined) ?? null);
    }

    const now = Timestamp.fromMillis(nowMs);
    const publicState = buildPublicState(sessionId, next, slides, results, now.toDate().toISOString(), { teams, scoreboard });
    const result: ControlSessionResult = { revision: next.revision, publicState };

    tx.update(session.ref, { ...sessionDocFromState(next), updatedAt: now });
    tx.set(publicRef, publicState);
    if (joinCodeRef && joinCodeSnap?.get("sessionId") === sessionId) tx.delete(joinCodeRef);
    tx.set(receiptRef, { op: "controlSession", result, createdAt: now });
    return result;
  });
}

export const controlSession = makeCallable(controlSessionSchema, handleControlSession, { name: "controlSession" });
