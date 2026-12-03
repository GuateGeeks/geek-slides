import {
  aggregate,
  buildPublicState,
  idSchema,
  isModerated,
  requestIdSchema,
  type ActivityResults,
  type Moderation,
  type PublicState,
  type Scoreboard,
} from "@geek-slides/shared";
import { z } from "zod";
import { db, Timestamp } from "../lib/admin";
import { fail, makeCallable, type CallContext } from "../lib/callable";
import { sessionReceiptRef } from "../lib/receipts";
import { recordFromDoc } from "../sessions/results";
import { loadVersion, readSession, sessionDocFromState } from "../sessions/sessionStore";

const RESPONSE_ID = /^[A-Za-z0-9_-]{1,64}__[A-Za-z0-9_-]{1,128}$/;

export const moderateResponseSchema = z.object({
  requestId: requestIdSchema,
  sessionId: idSchema,
  responseId: z.string().regex(RESPONSE_ID),
  decision: z.enum(["approve", "hide"]),
});

export interface ModerateResponseInput {
  requestId: string;
  sessionId: string;
  responseId: string;
  decision: "approve" | "hide";
}

export interface ModerateResponseResult {
  responseId: string;
  moderation: Moderation;
  revision: number;
  publicState: PublicState | null;
}

export async function handleModerateResponse(
  ctx: CallContext,
  data: ModerateResponseInput,
): Promise<ModerateResponseResult> {
  const { requestId, sessionId, responseId, decision } = data;
  const sessionRef = db.collection("sessions").doc(sessionId);
  const receiptRef = sessionReceiptRef(sessionId, ctx.uid, requestId);
  const publicRef = sessionRef.collection("public").doc("state");
  const responseRef = sessionRef.collection("responses").doc(responseId);
  // El id de actividad puede contener «_»: el separador es el último «__» (el uid no lo contiene).
  const preActivityId = responseId.slice(0, responseId.lastIndexOf("__"));
  const target: Moderation = decision === "approve" ? "approved" : "hidden";

  // Las versiones son inmutables: se leen antes de la transacción.
  const pre = await sessionRef.get();
  if (!pre.exists || pre.get("hostId") !== ctx.uid) fail("FORBIDDEN", "No tienes acceso a esta sesión.");
  const { slides, teams } = await loadVersion(pre.get("presentationId"), pre.get("versionId"));
  const interaction = slides.find((s) => s.interaction?.id === preActivityId)?.interaction ?? null;
  if (!interaction || !isModerated(interaction.type)) fail("INVALID_ARGUMENT", "La respuesta no se puede moderar.");

  return db.runTransaction(async (tx): Promise<ModerateResponseResult> => {
    // Todas las lecturas primero.
    const receipt = await tx.get(receiptRef);
    if (receipt.exists) {
      if (receipt.get("op") !== "moderateResponse") fail("INVALID_ARGUMENT", "requestId ya usado en otra operación.");
      return receipt.get("result") as ModerateResponseResult;
    }

    const session = await readSession(tx, sessionId);
    if (session.data.hostId !== ctx.uid) fail("FORBIDDEN", "No tienes acceso a esta sesión.");
    const response = await tx.get(responseRef);
    if (!response.exists || response.get("moderation") === undefined) fail("INVALID_ARGUMENT", "La respuesta no se puede moderar.");
    const activityId = response.get("activityId") as string;
    if (activityId !== preActivityId) fail("INVALID_ARGUMENT", "La respuesta no se puede moderar.");
    const { state } = session;
    const current = recordFromDoc(response).moderation;
    const now = Timestamp.now();

    // Decisión igual al estado actual: idempotente, sin escrituras salvo el recibo.
    if (current === target) {
      const result: ModerateResponseResult = { responseId, moderation: target, revision: state.revision, publicState: null };
      tx.set(receiptRef, { op: "moderateResponse", result, createdAt: now });
      return result;
    }

    const republish = state.resultsVisible && state.activityId === activityId;
    let results: ActivityResults | null = null;
    let scoreboard: Scoreboard | null = null;
    if (republish) {
      scoreboard = ((await tx.get(publicRef)).get("scoreboard") as Scoreboard | null | undefined) ?? null;
      // La escritura aún no es visible: se sustituye el registro en memoria.
      const snap = await tx.get(sessionRef.collection("responses").where("activityId", "==", activityId));
      const records = snap.docs.map((d) => (d.id === responseId ? { ...recordFromDoc(d), moderation: target } : recordFromDoc(d)));
      results = aggregate(interaction, records, { teams: teams ?? undefined });
    }

    tx.update(responseRef, { moderation: target, moderatedAt: now });
    let result: ModerateResponseResult;
    if (republish) {
      const next = { ...state, revision: state.revision + 1 };
      const publicState = buildPublicState(sessionId, next, slides, results, now.toDate().toISOString(), { teams, scoreboard });
      tx.update(session.ref, { ...sessionDocFromState(next), updatedAt: now });
      tx.set(publicRef, publicState);
      result = { responseId, moderation: target, revision: next.revision, publicState };
    } else {
      tx.update(session.ref, { updatedAt: now });
      result = { responseId, moderation: target, revision: state.revision, publicState: null };
    }
    tx.set(receiptRef, { op: "moderateResponse", result, createdAt: now });
    return result;
  });
}

export const moderateResponse = makeCallable(moderateResponseSchema, handleModerateResponse, { name: "moderateResponse" });
