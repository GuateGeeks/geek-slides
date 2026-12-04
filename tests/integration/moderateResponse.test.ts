import { beforeEach, describe, expect, it } from "vitest";
import { Timestamp, db } from "../../functions/src/lib/admin";
import { handleControlSession } from "../../functions/src/sessions/controlSession";
import { handleModerateResponse } from "../../functions/src/responses/moderateResponse";
import { sessionReceiptRef } from "../../functions/src/lib/receipts";
import { recordFromDoc } from "../../functions/src/sessions/results";
import { handleImportPresentation } from "../../functions/src/presentations/importPresentation";
import { handleCreateSession } from "../../functions/src/sessions/createSession";
import { handleJoinSession } from "../../functions/src/sessions/joinSession";
import { anon, loadDemo, clearEmulators, host, rid, startedSession } from "./helpers";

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

  it("conserva cheer, effect y reactionsEnabled", async () => {
    const { ctl, mod, session, pub, getRev } = await setup();
    await ctl({ command: "publishResults" });
    // El aplausómetro exige la actividad cerrada.
    await ctl({ command: "closeActivity" });
    await ctl({ command: "setReactions", enabled: false });
    await ctl({ command: "celebrate" });
    const before = (await ctl({ command: "startCheer", seconds: 30 })).publicState;
    expect(before).toMatchObject({ reactionsEnabled: false, cheer: { totalSec: 30 }, effect: { kind: "confetti" } });

    const rev = getRev();
    const approved = await mod("approve");
    expect(approved.revision).toBe(rev + 1);
    expect(approved.publicState).toMatchObject({ results: { type: "free-text", items: [{ text: "hola mundo" }] } });
    expect(approved.publicState!.reactionsEnabled).toBe(false);
    expect(approved.publicState!.cheer).toEqual(before.cheer);
    expect(approved.publicState!.effect).toEqual(before.effect);
    expect(await pub()).toEqual(approved.publicState);
    expect(await session()).toMatchObject({ reactionsEnabled: false, cheer: before.cheer, effect: before.effect });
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

  it("con resultados publicados, aprobar A republica solo A mientras B sigue pendiente", async () => {
    const { sessionId, ctl, mod, pub } = await setup();
    const now = Timestamp.now();
    await db.doc(`sessions/${sessionId}/responses/activity-03__bob`).set({
      activityId: "activity-03", uid: "bob", value: { text: "texto de B" }, moderation: "pending", moderatedAt: null,
      requestId: rid(), createdAt: now, updatedAt: now,
    });
    await ctl({ command: "publishResults" });
    const r = await mod("approve");
    const texts = (r.publicState!.results as { items: { text: string }[] }).items.map((i) => i.text);
    expect(texts).toEqual(["hola mundo"]);
    expect(JSON.stringify(r.publicState)).not.toContain("texto de B");
    expect(JSON.stringify(await pub())).not.toContain("texto de B");
  });
  it("solo modera tipos moderados aunque la respuesta traiga moderación", async () => {
    const { sessionId, mod } = await setup();
    const now = Timestamp.now();
    await db.doc(`sessions/${sessionId}/responses/activity-04__alice`).set({
      activityId: "activity-04", uid: "alice", value: { value: 3 }, moderation: "pending", moderatedAt: null,
      requestId: rid(), createdAt: now, updatedAt: now,
    });
    await expect(mod("approve", { responseId: "activity-04__alice" })).rejects.toMatchObject({
      code: "INVALID_ARGUMENT", message: "La respuesta no se puede moderar.",
    });
  });

  it("con equipo en la respuesta, republica igual y recordFromDoc expone teamId (null si falta)", async () => {
    const { sessionId, ctl, mod } = await setup();
    const ref = db.doc(`sessions/${sessionId}/responses/activity-03__alice`);
    expect(recordFromDoc(await ref.get()).teamId).toBeNull();
    await ref.update({ teamId: "t2" });
    expect(recordFromDoc(await ref.get()).teamId).toBe("t2");
    await ctl({ command: "publishResults" });
    const r = await mod("approve");
    expect(r.publicState!.results).toMatchObject({ type: "free-text", approvedCount: 1, items: [{ text: "hola mundo" }] });
  });
});

describe("moderateResponse con ids de actividad que contienen «__» o terminan en «_»", () => {
  it.each(["q__1", "q_"])("actividad %s", async (aid) => {
    const file = loadDemo();
    const slide = file.slides.find((s) => s.interaction?.id === "activity-03")!;
    slide.interaction!.id = aid;
    const { presentationId, versionId } = await handleImportPresentation(host, { requestId: rid(), presentation: file });
    const s = await handleCreateSession(host, { requestId: rid(), presentationId, versionId });
    await handleJoinSession(anon("alice"), { requestId: rid(), code: s.joinCode });
    let rev = 0;
    const ctl = async (cmd: Record<string, unknown>) => {
      rev = (await handleControlSession(host, { requestId: rid(), sessionId: s.sessionId, expectedRevision: rev, ...cmd } as never)).revision;
    };
    await ctl({ command: "start" });
    await ctl({ command: "navigate", targetSlideId: "slide-03" });
    await ctl({ command: "publishResults" });
    const now = Timestamp.now();
    const responseId = `${aid}__alice`;
    await db.doc(`sessions/${s.sessionId}/responses/${responseId}`).set({
      activityId: aid, uid: "alice", value: { text: "hola" }, moderation: "pending", moderatedAt: null,
      requestId: rid(), createdAt: now, updatedAt: now,
    });
    const r = await handleModerateResponse(host, { requestId: rid(), sessionId: s.sessionId, responseId, decision: "approve" });
    expect(r.moderation).toBe("approved");
    expect(r.publicState!.results).toMatchObject({ type: "free-text", items: [{ text: "hola" }] });
  });
});
