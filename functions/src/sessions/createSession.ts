import { idSchema, initialSessionState, buildPublicState, requestIdSchema, type Slide, type Team } from "@geek-slides/shared";
import { z } from "zod";
import { db, rtdb, Timestamp } from "../lib/admin";
import { fail, makeCallable, type CallContext } from "../lib/callable";
import { generateJoinCode, hashJoinCode } from "../lib/codes";
import { globalReceiptRef } from "../lib/receipts";
import { JOIN_CODE_TTL_MS, sessionDocFromState } from "./sessionStore";

export { SESSION_CAPACITY, JOIN_CODE_TTL_MS, JOIN_FAILURE_LIMIT, JOIN_FAILURE_WINDOW_MS } from "./sessionStore";

export const createSessionSchema = z.object({
  requestId: requestIdSchema,
  presentationId: idSchema,
  versionId: idSchema,
});

export type CreateSessionResult = { sessionId: string; joinCode: string; expiresAt: string };

const CODE_ATTEMPTS = 5;

export async function handleCreateSession(
  ctx: CallContext,
  data: z.infer<typeof createSessionSchema>,
): Promise<CreateSessionResult> {
  const receiptRef = globalReceiptRef(ctx.uid, data.requestId);
  const presRef = db.collection("presentations").doc(data.presentationId);
  const versionRef = presRef.collection("versions").doc(data.versionId);

  const result = await db.runTransaction(async (tx) => {
    const [receipt, pres, version] = await Promise.all([tx.get(receiptRef), tx.get(presRef), tx.get(versionRef)]);
    if (receipt.exists) {
      if (receipt.get("op") !== "createSession") fail("INVALID_ARGUMENT", "requestId ya usado en otra operación.");
      const prev = receipt.get("result") as CreateSessionResult;
      const session = await tx.get(db.collection("sessions").doc(prev.sessionId));
      if (!session.exists) fail("INVALID_ARGUMENT", "La sesión no existe.");
      if (session.get("status") === "ended") fail("SESSION_ENDED", "La sesión ya finalizó.");
      return prev;
    }
    if (!pres.exists || pres.get("ownerId") !== ctx.uid) {
      fail("FORBIDDEN", "No puedes crear sesiones de esta presentación.");
    }
    if (!version.exists) fail("INVALID_ARGUMENT", "La versión no existe.");

    const now = Date.now();
    let joinCode: string | null = null;
    let codeRef: FirebaseFirestore.DocumentReference | null = null;
    for (let i = 0; i < CODE_ATTEMPTS && !joinCode; i++) {
      const candidate = generateJoinCode();
      const ref = db.collection("joinCodes").doc(hashJoinCode(candidate));
      const snap = await tx.get(ref);
      const exp = snap.exists ? (snap.get("expiresAt") as Timestamp).toMillis() : 0;
      if (!snap.exists || exp <= now) {
        joinCode = candidate;
        codeRef = ref;
      }
    }
    if (!joinCode || !codeRef) fail("UNAVAILABLE", "No se pudo reservar un código. Inténtalo de nuevo.");

    const sessionRef = db.collection("sessions").doc();
    const state = initialSessionState(version.get("settings")?.liveResults === true, version.get("settings")?.autoApproveText === true);
    const slides = version.get("slides") as Slide[];
    const createdAt = Timestamp.fromMillis(now);
    const expiresAt = Timestamp.fromMillis(now + JOIN_CODE_TTL_MS);
    const joinCodeHash = hashJoinCode(joinCode);

    tx.set(sessionRef, {
      ...sessionDocFromState(state),
      hostId: ctx.uid,
      presentationId: data.presentationId,
      versionId: data.versionId,
      joinCode,
      joinCodeHash,
      createdAt,
      updatedAt: createdAt,
    });
    const teams = (version.get("settings")?.teams as Team[] | undefined) ?? null;
    tx.set(
      sessionRef.collection("public").doc("state"),
      buildPublicState(sessionRef.id, state, slides, null, createdAt.toDate().toISOString(), { teams }),
    );
    tx.set(codeRef, { sessionId: sessionRef.id, expiresAt });
    const out: CreateSessionResult = { sessionId: sessionRef.id, joinCode, expiresAt: expiresAt.toDate().toISOString() };
    tx.set(receiptRef, { op: "createSession", result: out, createdAt });
    return out;
  });

  try {
    await rtdb.ref(`liveSessions/${result.sessionId}/hostId`).set(ctx.uid);
  } catch {
    fail("UNAVAILABLE", "No se pudo registrar la sesión en vivo. Inténtalo de nuevo.");
  }
  return result;
}

export const createSession = makeCallable(createSessionSchema, handleCreateSession, { name: "createSession" });
