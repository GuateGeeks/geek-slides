import { beforeEach, describe, expect, it } from "vitest";
import { Timestamp, db } from "../../functions/src/lib/admin";
import { handleControlSession } from "../../functions/src/sessions/controlSession";
import { handleModerateResponse } from "../../functions/src/responses/moderateResponse";
import { sessionReceiptRef } from "../../functions/src/lib/receipts";
import { anon, clearEmulators, host, rid, startedSession } from "./helpers";

beforeEach(clearEmulators);

async function setup() {
  const { sessionId } = await startedSession();
  let rev = 0;
  const ctl = async (cmd: Record<string, unknown>) => {
    const r = await handleControlSession(host, { requestId: rid(), sessionId, expectedRevision: rev, ...cmd } as never);
    rev = r.revision;
    return r;
  };
  await ctl({ command: "start" });
  await ctl({ command: "navigate", targetSlideId: "slide-03" });
  const now = Timestamp.now();
  await db.doc(`sessions/${sessionId}/responses/activity-03__alice`).set({
    activityId: "activity-03", uid: "alice", value: { text: "hola mundo" }, moderation: "pending", moderatedAt: null,
    requestId: rid(), createdAt: now, updatedAt: now,
  });
  const mod = (decision: "approve" | "hide", extra: Record<string, unknown> = {}, ctx = host) =>
    handleModerateResponse(ctx, { requestId: rid(), sessionId, responseId: "activity-03__alice", decision, ...extra });
  const session = async () => (await db.doc(`sessions/${sessionId}`).get()).data()!;
  const pub = async () => (await db.doc(`sessions/${sessionId}/public/state`).get()).data()!;
  return { sessionId, ctl, mod, session, pub, getRev: () => rev };
}

describe("moderateResponse", () => {
  it("aprueba sin resultados visibles: sin publicState ni cambio de revisión", async () => {
    const { sessionId, mod, session, getRev } = await setup();
    const before = (await session()).updatedAt;
    const r = await mod("approve");
    expect(r).toEqual({ responseId: "activity-03__alice", moderation: "approved", revision: getRev(), publicState: null });
    const doc = (await db.doc(`sessions/${sessionId}/responses/activity-03__alice`).get()).data()!;
    expect(doc.moderation).toBe("approved");
    expect(doc.moderatedAt).toBeTruthy();
    const after = await session();
    expect(after.revision).toBe(getRev());
    expect(after.updatedAt.toMillis()).toBeGreaterThan(before.toMillis());
  });

  it("con resultados publicados: aprobar y ocultar suben la revisión y reescriben public/state", async () => {
    const { ctl, mod, pub, getRev } = await setup();
    await ctl({ command: "publishResults" });
    const rev0 = getRev();
    const a = await mod("approve");
    expect(a.revision).toBe(rev0 + 1);
    expect(a.publicState!.results).toMatchObject({ type: "free-text", items: [{ text: "hola mundo" }] });
    expect((await pub()).results.items.map((i: { text: string }) => i.text)).toEqual(["hola mundo"]);
    const h = await mod("hide");
    expect(h.revision).toBe(rev0 + 2);
    expect((await pub()).results.items).toEqual([]);
    expect((await pub()).revision).toBe(rev0 + 2);
  });

  it("decisión igual al estado actual: éxito sin cambios", async () => {
    const { mod, session } = await setup();
    await mod("approve");
    const before = await session();
    const r = await mod("approve");
    expect(r).toMatchObject({ moderation: "approved", revision: before.revision, publicState: null });
    expect((await session()).updatedAt.toMillis()).toBe(before.updatedAt.toMillis());
  });

  it("mismo requestId devuelve el mismo resultado; otro op → INVALID_ARGUMENT", async () => {
    const { sessionId, ctl, mod } = await setup();
    await ctl({ command: "publishResults" });
    const requestId = rid();
    const a = await mod("approve", { requestId });
    const b = await mod("approve", { requestId });
    expect(b).toEqual(a);
    const other = rid();
    await sessionReceiptRef(sessionId, "host", other).set({ op: "otra", result: {}, createdAt: new Date() });
    await expect(mod("hide", { requestId: other })).rejects.toMatchObject({ code: "INVALID_ARGUMENT" });
  });

  it("rechaza participante, sesión inexistente y respuestas inválidas", async () => {
    const { sessionId, mod } = await setup();
    await expect(mod("approve", {}, anon("alice") as never)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(mod("approve", { sessionId: "noexiste" })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(mod("approve", { responseId: "activity-03__nadie" })).rejects.toMatchObject({ code: "INVALID_ARGUMENT" });
    const now = Timestamp.now();
    await db.doc(`sessions/${sessionId}/responses/activity-02__alice`).set({
      activityId: "activity-02", uid: "alice", value: { optionIds: ["a"] }, requestId: rid(), createdAt: now, updatedAt: now,
    });
    await expect(mod("approve", { responseId: "activity-02__alice" })).rejects.toMatchObject({ code: "INVALID_ARGUMENT" });
  });

  it("actividad que no es la actual: publicState null y revisión sin cambio", async () => {
    const { sessionId, ctl, mod, getRev } = await setup();
    await ctl({ command: "publishResults" });
    const now = Timestamp.now();
    await db.doc(`sessions/${sessionId}/responses/activity-03__bob`).set({
      activityId: "activity-03", uid: "bob", value: { text: "otro" }, moderation: "pending", moderatedAt: null,
      requestId: rid(), createdAt: now, updatedAt: now,
    });
    await ctl({ command: "navigate", targetSlideId: "slide-02" });
    const rev = getRev();
    const r = await mod("approve", { responseId: "activity-03__bob" });
    expect(r).toMatchObject({ moderation: "approved", revision: rev, publicState: null });
    expect((await db.doc(`sessions/${sessionId}`).get()).get("revision")).toBe(rev);
  });
});
