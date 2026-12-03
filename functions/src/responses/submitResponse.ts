import {
  idSchema,
  isActivityOpen,
  isModerated,
  nextModeration,
  type Moderation,
  requestIdSchema,
  sameResponse,
  SUPPORTED_RESPONSE_TYPES,
  validateResponse,
  type ResponseValue,
} from "@geek-slides/shared";
import { z } from "zod";
import { db, Timestamp } from "../lib/admin";
import { fail, makeCallable, type CallContext } from "../lib/callable";
import { sessionReceiptRef } from "../lib/receipts";
import { loadVersion, readSession } from "../sessions/sessionStore";

export const submitResponseSchema = z.object({
  requestId: requestIdSchema,
  sessionId: idSchema,
  expectedActivityId: idSchema,
  value: z.unknown(),
});

export interface SubmitResponseInput {
  requestId: string;
  sessionId: string;
  expectedActivityId: string;
  value: unknown;
}

export interface SubmitResponseResult {
  activityId: string;
  value: ResponseValue;
  createdAt: string;
  updatedAt: string;
}

function toResult(activityId: string, data: FirebaseFirestore.DocumentData): SubmitResponseResult {
  return {
    activityId,
    value: data.value as ResponseValue,
    createdAt: (data.createdAt as Timestamp).toDate().toISOString(),
    updatedAt: (data.updatedAt as Timestamp).toDate().toISOString(),
  };
}

export async function handleSubmitResponse(ctx: CallContext, data: SubmitResponseInput): Promise<SubmitResponseResult> {
  const { requestId, sessionId, expectedActivityId, value } = data;
  const sessionRef = db.collection("sessions").doc(sessionId);
  const receiptRef = sessionReceiptRef(sessionId, ctx.uid, requestId);
  const memberRef = sessionRef.collection("members").doc(ctx.uid);
  const responseRef = sessionRef.collection("responses").doc(`${expectedActivityId}__${ctx.uid}`);

  // Las versiones son inmutables: se leen antes de la transacción.
  const pre = await sessionRef.get();
  if (!pre.exists) fail("FORBIDDEN", "No tienes acceso a esta sesión.");
  const { slides, teams } = await loadVersion(pre.get("presentationId"), pre.get("versionId"));

  return db.runTransaction(async (tx): Promise<SubmitResponseResult> => {
    // Todas las lecturas primero.
    const receipt = await tx.get(receiptRef);
    if (receipt.exists) {
      if (receipt.get("op") !== "submitResponse") fail("INVALID_ARGUMENT", "requestId ya usado en otra operación.");
      const activityId = receipt.get("result.activityId") as string;
      const prev = await tx.get(sessionRef.collection("responses").doc(`${activityId}__${ctx.uid}`));
      if (!prev.exists) fail("UNAVAILABLE", "No se pudo recuperar la respuesta. Inténtalo de nuevo.");
      return toResult(activityId, prev.data()!);
    }

    const session = await readSession(tx, sessionId);
    const [member, previous] = await Promise.all([tx.get(memberRef), tx.get(responseRef)]);
    if (!member.exists) fail("FORBIDDEN", "No tienes acceso a esta sesión.");

    const { state } = session;
    if (state.status === "ended") fail("SESSION_ENDED", "La sesión ha finalizado.");
    if (state.status !== "live") fail("ACTIVITY_CLOSED", "La actividad aún no está abierta.");
    if (state.activityId !== expectedActivityId) fail("STALE_ACTIVITY", "La actividad cambió.");
    const interaction = slides.find((s) => s.interaction?.id === state.activityId)?.interaction ?? null;
    if (!interaction || !isActivityOpen(state, interaction, Date.now())) {
      fail("ACTIVITY_CLOSED", "La actividad está cerrada.");
    }
    if (!(SUPPORTED_RESPONSE_TYPES as readonly string[]).includes(interaction.type)) {
      fail("INVALID_ARGUMENT", "Este tipo de actividad aún no admite respuestas.");
    }
    const teamId = (member.get("teamId") as string | null | undefined) ?? null;
    if ((interaction.type === "team-vote" || interaction.type === "team-link") && (!state.teamsFormed || teamId === null)) {
      fail("INVALID_ARGUMENT", "Aún no tienes equipo.");
    }
    const parsed = validateResponse(interaction, value, { teams: teams ?? undefined, teamId });
    if (!parsed.ok) fail("INVALID_ARGUMENT", `Respuesta no válida: ${parsed.issues.join("; ")}`);
    const normalized = parsed.value;

    const now = Timestamp.now();
    const moderated = isModerated(interaction.type);
    const moderationFor = (textChanged: boolean) =>
      nextModeration((previous.get("moderation") as Moderation | undefined) ?? null, state.autoApproveText, textChanged);
    let stored: FirebaseFirestore.DocumentData;
    if (previous.exists) {
      if (sameResponse(previous.get("value") as ResponseValue, normalized)) {
        stored = previous.data()!;
      } else if (!interaction.allowUpdate) {
        fail("ALREADY_SUBMITTED", "Ya enviaste tu respuesta.");
      } else {
        stored = {
          ...previous.data()!,
          value: normalized,
          requestId,
          updatedAt: now,
          teamId,
          ...(moderated ? { moderation: moderationFor(true) } : {}),
        };
        tx.set(responseRef, stored);
      }
    } else {
      stored = {
        activityId: interaction.id,
        uid: ctx.uid,
        value: normalized,
        requestId,
        createdAt: now,
        updatedAt: now,
        teamId,
        ...(moderated ? { moderation: moderationFor(true), moderatedAt: null } : {}),
      };
      tx.set(responseRef, stored);
    }
    tx.set(receiptRef, { op: "submitResponse", result: { activityId: interaction.id }, createdAt: now });
    return toResult(interaction.id, stored);
  });
}

export const submitResponse = makeCallable(submitResponseSchema, handleSubmitResponse, { name: "submitResponse" });
