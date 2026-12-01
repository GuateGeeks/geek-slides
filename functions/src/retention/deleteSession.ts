import { idSchema, requestIdSchema } from "@geek-slides/shared";
import { z } from "zod";
import { db, Timestamp } from "../lib/admin";
import { fail, makeCallable, type CallContext } from "../lib/callable";
import { globalReceiptRef } from "../lib/receipts";
import { deleteSessionData, type DeleteCounts } from "./deleteSessionData";

export const deleteSessionSchema = z.object({ requestId: requestIdSchema, sessionId: idSchema });
export type DeleteSessionResult = { deleted: true; counts: DeleteCounts };

export async function handleDeleteSession(
  ctx: CallContext,
  data: { requestId: string; sessionId: string },
): Promise<DeleteSessionResult> {
  const receiptRef = globalReceiptRef(ctx.uid, data.requestId);
  const receipt = await receiptRef.get();
  if (receipt.exists) {
    if (receipt.get("op") !== "deleteSession") fail("INVALID_ARGUMENT", "requestId ya usado en otra operación.");
    if (receipt.get("sessionId") !== data.sessionId) fail("INVALID_ARGUMENT", "requestId ya usado con otra sesión.");
    return receipt.get("result") as DeleteSessionResult;
  }

  const session = await db.collection("sessions").doc(data.sessionId).get();
  if (!session.exists || session.get("hostId") !== ctx.uid) fail("FORBIDDEN", "No tienes acceso a esta sesión.");
  if (session.get("status") !== "ended") fail("INVALID_ARGUMENT", "Finaliza la sesión antes de borrarla.");

  const counts = await deleteSessionData(data.sessionId);
  const result: DeleteSessionResult = { deleted: true, counts };
  await receiptRef.set({ op: "deleteSession", sessionId: data.sessionId, result, createdAt: Timestamp.now() });
  return result;
}

export const deleteSession = makeCallable(deleteSessionSchema, handleDeleteSession, { name: "deleteSession" });
