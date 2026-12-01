import { aggregate, type ActivityResults, type Interaction, type ResponseRecord, type ResponseValue } from "@geek-slides/shared";
import type { Transaction } from "firebase-admin/firestore";
import { db } from "../lib/admin";

/** Agrega las respuestas de una actividad dentro de la transacción. */
export async function computeResults(
  tx: Transaction,
  sessionId: string,
  interaction: Interaction,
): Promise<ActivityResults> {
  const snap = await tx.get(
    db.collection("sessions").doc(sessionId).collection("responses").where("activityId", "==", interaction.id),
  );
  return aggregate(
    interaction,
    snap.docs.map(
      (d): ResponseRecord => ({
        id: d.id,
        value: d.get("value") as ResponseValue,
        moderation: (d.get("moderation") as ResponseRecord["moderation"] | undefined) ?? null,
        updatedAtMs: d.get("updatedAt")?.toMillis() ?? 0,
      }),
    ),
  );
}
