import {
  aggregate,
  type ActivityResults,
  type Interaction,
  type ResponseRecord,
  type ResponseValue,
  type Slide,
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

/** Agrega las respuestas de una actividad dentro de la transacción. `slides` permite resolver `compareWith` de una escala. */
export async function computeResults(
  tx: Transaction,
  sessionId: string,
  interaction: Interaction,
  ctx?: { teams?: Team[] | null; slides?: Slide[] },
): Promise<ActivityResults> {
  const responses = db.collection("sessions").doc(sessionId).collection("responses");
  const snap = await tx.get(responses.where("activityId", "==", interaction.id));
  const records = snap.docs.map(recordFromDoc);
  let baseline: ResponseRecord[] | undefined;
  if (interaction.type === "scale" && interaction.config.compareWith) {
    const ref = ctx?.slides?.find((s) => s.interaction?.id === interaction.config.compareWith)?.interaction;
    if (ref?.type === "scale") {
      const refSnap = await tx.get(responses.where("activityId", "==", ref.id));
      baseline = refSnap.docs.map(recordFromDoc);
    }
  }
  return aggregate(interaction, records, { teams: ctx?.teams ?? undefined, baseline });
}
