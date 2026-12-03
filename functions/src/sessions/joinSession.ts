import { requestIdSchema, smallestTeam } from "@geek-slides/shared";
import { z } from "zod";
import { db, rtdb, Timestamp } from "../lib/admin";
import { fail, makeCallable, type CallContext } from "../lib/callable";
import { hashJoinCode, isWellFormedJoinCode, normalizeJoinCode } from "../lib/codes";
import { globalReceiptRef } from "../lib/receipts";
import { JOIN_FAILURE_LIMIT, JOIN_FAILURE_WINDOW_MS, SESSION_CAPACITY, loadVersion } from "./sessionStore";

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

function failureWrite(data: FirebaseFirestore.DocumentData | undefined, now: number) {
  const current = activeFailures(data, now);
  return { failures: current + 1, windowStartMs: current === 0 ? now : (data!.windowStartMs as number) };
}

function assertNotLimited(data: FirebaseFirestore.DocumentData | undefined): void {
  if (activeFailures(data, Date.now()) >= JOIN_FAILURE_LIMIT) {
    fail("RATE_LIMITED", "Demasiados intentos. Espera unos minutos.");
  }
}

/** Comprobar e incrementar en una sola transacción (códigos malformados). */
async function limitedFailure(uid: string): Promise<never> {
  const ref = rateLimitRef(uid);
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    assertNotLimited(snap.data());
    tx.set(ref, failureWrite(snap.data(), Date.now()));
  });
  return fail("INVALID_CODE", "Código inválido o caducado.");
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

  const code = normalizeJoinCode(data.code);
  if (!isWellFormedJoinCode(code)) return limitedFailure(ctx.uid);

  const receiptRef = globalReceiptRef(ctx.uid, data.requestId);
  const codeRef = db.collection("joinCodes").doc(hashJoinCode(code));
  const limitRef = rateLimitRef(ctx.uid);

  const outcome = await db.runTransaction(async (tx): Promise<Outcome> => {
    const [receipt, codeSnap, limit] = await Promise.all([tx.get(receiptRef), tx.get(codeRef), tx.get(limitRef)]);
    assertNotLimited(limit.data());

    if (receipt.exists) {
      if (receipt.get("op") !== "joinSession") fail("INVALID_ARGUMENT", "requestId ya usado en otra operación.");
      const result = receipt.get("result") as JoinSessionResult;
      const sRef = db.collection("sessions").doc(result.sessionId);
      const [session, member] = await Promise.all([tx.get(sRef), tx.get(sRef.collection("members").doc(ctx.uid))]);
      if (!session.exists) fail("INVALID_CODE", "Código inválido o caducado.");
      if (session.get("status") === "ended") fail("SESSION_ENDED", "La sesión ya finalizó.");
      if (!member.exists) fail("INVALID_CODE", "Código inválido o caducado.");
      return { kind: "ok", result };
    }

    if (!codeSnap.exists || (codeSnap.get("expiresAt") as Timestamp).toMillis() <= Date.now()) {
      tx.set(limitRef, failureWrite(limit.data(), Date.now()));
      return { kind: "invalid" };
    }
    const sessionId = codeSnap.get("sessionId") as string;
    const sessionRef = db.collection("sessions").doc(sessionId);
    const memberRef = sessionRef.collection("members").doc(ctx.uid);
    const [session, member] = await Promise.all([tx.get(sessionRef), tx.get(memberRef)]);
    if (!session.exists) {
      tx.set(limitRef, failureWrite(limit.data(), Date.now()));
      return { kind: "invalid" };
    }
    if (session.get("status") === "ended") fail("SESSION_ENDED", "La sesión ya finalizó.");

    const result: JoinSessionResult = { sessionId, role: "participant" };
    const now = Timestamp.now();
    if (!member.exists) {
      // Cupo aproximado bajo concurrencia: el conteo agregado no bloquea inserciones concurrentes.
      const count = (await tx.get(sessionRef.collection("members").count())).data().count;
      if (count >= capacity) fail("SESSION_FULL", "La sesión está llena.");
      // Con equipos formados, el miembro nuevo cae en el equipo más pequeño (un reingreso conserva el suyo).
      const teams = session.get("teamsFormed") === true
        ? (await loadVersion(session.get("presentationId"), session.get("versionId"))).teams
        : null;
      if (teams && teams.length > 0) {
        const teamIds = teams.map((t) => t.id);
        const stored = (session.get("teamSizes") as Record<string, number> | undefined) ?? {};
        const sizes = Object.fromEntries(teamIds.map((id) => [id, stored[id] ?? 0]));
        const teamId = smallestTeam(teamIds, sizes);
        tx.set(memberRef, { alias, admittedAt: now, role: "participant", teamId });
        tx.update(sessionRef, { teamSizes: { ...sizes, [teamId]: sizes[teamId]! + 1 } });
      } else {
        tx.set(memberRef, { alias, admittedAt: now, role: "participant" });
      }
    }
    tx.set(receiptRef, { op: "joinSession", result, createdAt: now });
    return { kind: "ok", result };
  });

  if (outcome.kind === "invalid") fail("INVALID_CODE", "Código inválido o caducado.");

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
