import {
  aggregate,
  type ActivityResults,
  type Interaction,
  type ResponseRecord,
  type ResponseValue,
  type Team,
} from "@geek-slides/shared";
import type { DocumentSnapshot, Transaction } from "firebase-admin/firestore";
import { db } from "../lib/admin";

const MODERATIONS: readonly string[] = ["pending", "approved", "hidden"];

/** Registro de respuesta desde su documento; una moderación desconocida queda en null (falla cerrado). */
export function recordFromDoc(doc: DocumentSnapshot): ResponseRecord {
  const moderation = doc.get("moderation");
  return {
    id: doc.id,
    value: doc.get("value") as ResponseValue,
    moderation: MODERATIONS.includes(moderation) ? (moderation as ResponseRecord["moderation"]) : null,
    updatedAtMs: doc.get("updatedAt")?.toMillis() ?? 0,
    teamId: (doc.get("teamId") as string | null | undefined) ?? null,
  };
}

/** Agrega las respuestas de una actividad dentro de la transacción. */
export async function computeResults(
  tx: Transaction,
  sessionId: string,
  interaction: Interaction,
  ctx?: { teams?: Team[] | null },
): Promise<ActivityResults> {
  const snap = await tx.get(
    db.collection("sessions").doc(sessionId).collection("responses").where("activityId", "==", interaction.id),
  );
  return aggregate(interaction, snap.docs.map(recordFromDoc), { teams: ctx?.teams ?? undefined });
}
