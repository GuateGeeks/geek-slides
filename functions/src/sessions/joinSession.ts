import { requestIdSchema } from "@geek-slides/shared";
import { z } from "zod";
import { db, rtdb, Timestamp } from "../lib/admin";
import { fail, makeCallable, type CallContext } from "../lib/callable";
import { hashJoinCode, isWellFormedJoinCode, normalizeJoinCode } from "../lib/codes";
import { globalReceiptRef } from "../lib/receipts";
import { JOIN_FAILURE_LIMIT, JOIN_FAILURE_WINDOW_MS, SESSION_CAPACITY } from "./sessionStore";

export const joinSessionSchema = z.object({
  requestId: requestIdSchema,
  code: z.string().max(64),
  alias: z.string().optional(),
});

export type JoinSessionResult = { sessionId: string; role: "participant" };

const ALIAS_MAX = 40;

function rateLimitRef(uid: string) {
  return db.collection("rateLimits").doc(uid);
}

function activeFailures(data: FirebaseFirestore.DocumentData | undefined, now: number): number {
  if (!data || now - (data.windowStartMs as number) >= JOIN_FAILURE_WINDOW_MS) return 0;
  return data.failures as number;
}

async function recordFailure(uid: string): Promise<void> {
  const ref = rateLimitRef(uid);
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const now = Date.now();
    const current = activeFailures(snap.data(), now);
    tx.set(ref, {
      failures: current + 1,
      windowStartMs: current === 0 ? now : (snap.get("windowStartMs") as number),
    });
  });
}

type Outcome = { kind: "ok"; result: JoinSessionResult } | { kind: "invalid" };

export async function handleJoinSession(
  ctx: CallContext,
  data: z.infer<typeof joinSessionSchema>,
  opts: { capacity?: number } = {},
): Promise<JoinSessionResult> {
  const capacity = opts.capacity ?? SESSION_CAPACITY;

  let alias: string | null = null;
  if (data.alias !== undefined) {
    const trimmed = data.alias.trim();
    if (trimmed.length > ALIAS_MAX) {
      fail("INVALID_ARGUMENT", "El alias admite hasta 40 caracteres.", { issues: ["alias: máximo 40 caracteres"] });
    }
    alias = trimmed === "" ? null : trimmed;
  }

  const limitSnap = await rateLimitRef(ctx.uid).get();
  if (activeFailures(limitSnap.data(), Date.now()) >= JOIN_FAILURE_LIMIT) {
    fail("RATE_LIMITED", "Demasiados intentos. Espera unos minutos.");
  }

  const code = normalizeJoinCode(data.code);
  if (!isWellFormedJoinCode(code)) {
    await recordFailure(ctx.uid);
    fail("INVALID_CODE", "Código inválido o caducado.");
  }

  const receiptRef = globalReceiptRef(ctx.uid, data.requestId);
  const codeRef = db.collection("joinCodes").doc(hashJoinCode(code));

  const outcome = await db.runTransaction(async (tx): Promise<Outcome> => {
    const [receipt, codeSnap] = await Promise.all([tx.get(receiptRef), tx.get(codeRef)]);
    if (receipt.exists) return { kind: "ok", result: receipt.get("result") as JoinSessionResult };
    if (!codeSnap.exists || (codeSnap.get("expiresAt") as Timestamp).toMillis() <= Date.now()) {
      return { kind: "invalid" };
    }
    const sessionId = codeSnap.get("sessionId") as string;
    const sessionRef = db.collection("sessions").doc(sessionId);
    const memberRef = sessionRef.collection("members").doc(ctx.uid);
    const [session, member] = await Promise.all([tx.get(sessionRef), tx.get(memberRef)]);
    if (!session.exists) return { kind: "invalid" };
    if (session.get("status") === "ended") fail("SESSION_ENDED", "La sesión ya finalizó.");

    const result: JoinSessionResult = { sessionId, role: "participant" };
    const now = Timestamp.now();
    if (!member.exists) {
      // Cupo aproximado bajo concurrencia: el conteo agregado no bloquea inserciones concurrentes.
      const count = (await tx.get(sessionRef.collection("members").count())).data().count;
      if (count >= capacity) fail("SESSION_FULL", "La sesión está llena.");
      tx.set(memberRef, { alias, admittedAt: now, role: "participant" });
    }
    tx.set(receiptRef, { op: "joinSession", result, createdAt: now });
    return { kind: "ok", result };
  });

  if (outcome.kind === "invalid") {
    await recordFailure(ctx.uid);
    fail("INVALID_CODE", "Código inválido o caducado.");
  }

  const { sessionId } = outcome.result;
  try {
    const ref = rtdb.ref(`liveSessions/${sessionId}/members/${ctx.uid}`);
    await ref.set(true);
    if ((await ref.get()).val() !== true) throw new Error("mirror");
  } catch {
    fail("UNAVAILABLE", "No se pudo completar el ingreso. Inténtalo de nuevo.");
  }
  return outcome.result;
}

export const joinSession = makeCallable(joinSessionSchema, handleJoinSession, { name: "joinSession" });
