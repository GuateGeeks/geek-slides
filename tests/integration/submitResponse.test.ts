import { beforeEach, describe, expect, it } from "vitest";
import { db } from "../../functions/src/lib/admin";
import { handleControlSession } from "../../functions/src/sessions/controlSession";
import { handleCreateSession } from "../../functions/src/sessions/createSession";
import { handleJoinSession } from "../../functions/src/sessions/joinSession";
import { handleSubmitResponse } from "../../functions/src/responses/submitResponse";
import { anon, clearEmulators, host, loadDemo, rid, startedSession } from "./helpers";
import { handleImportPresentation } from "../../functions/src/presentations/importPresentation";

beforeEach(clearEmulators);

type Cmd = Record<string, unknown> & { command: string };

function makeHelpers(sessionId: string) {
  let rev = 0;
  const ctl = async (cmd: Cmd) => {
    const r = await handleControlSession(host, { requestId: rid(), sessionId, expectedRevision: rev, ...cmd } as never);
    rev = r.revision;
    return r;
  };
  const send = (uid: string, value: unknown, extra: Record<string, unknown> = {}) =>
    handleSubmitResponse(anon(uid), {
      requestId: rid(),
      sessionId,
      expectedActivityId: "activity-02",
      value,
      ...extra,
    } as never);
  return { ctl, send };
}

async function setup() {
  const { sessionId, joinCode } = await startedSession();
  const h = makeHelpers(sessionId);
  await h.ctl({ command: "start" });
  await h.ctl({ command: "navigate", targetSlideId: "slide-02" });
  return { sessionId, joinCode, ...h };
}

const responseCount = async (sid: string) => (await db.collection(`sessions/${sid}/responses`).get()).size;

describe("submitResponse", () => {
  it("acepta, es idempotente y respeta allowUpdate=false", async () => {
    const { sessionId, send } = await setup();
    const r = await send("alice", { optionIds: ["a"] });
    expect(r).toMatchObject({ activityId: "activity-02", value: { optionIds: ["a"] } });
    expect(typeof r.createdAt).toBe("string");
    const doc = (await db.doc(`sessions/${sessionId}/responses/activity-02__alice`).get()).data()!;
    expect(doc).toMatchObject({ activityId: "activity-02", uid: "alice", value: { optionIds: ["a"] } });
    expect(await send("alice", { optionIds: ["a"] })).toMatchObject({ value: { optionIds: ["a"] } });
    await expect(send("alice", { optionIds: ["b"] })).rejects.toMatchObject({ code: "ALREADY_SUBMITTED" });
    expect(await responseCount(sessionId)).toBe(1);
  });

  it("mismo requestId concurrente devuelve el mismo resultado", async () => {
    const { send } = await setup();
    const req = rid();
    const [x, y] = await Promise.all([
      send("bob", { optionIds: ["c"] }, { requestId: req }),
      send("bob", { optionIds: ["c"] }, { requestId: req }),
    ]);
    expect(x).toEqual(y);
  });

  it("requestId reutilizado en otra operación → INVALID_ARGUMENT", async () => {
    const { sessionId, send } = await setup();
    const req = rid();
    const { sessionReceiptRef } = await import("../../functions/src/lib/receipts");
    await sessionReceiptRef(sessionId, "alice", req).set({ op: "otra", result: {}, createdAt: new Date() });
    await expect(send("alice", { optionIds: ["a"] }, { requestId: req })).rejects.toMatchObject({ code: "INVALID_ARGUMENT" });
  });

  it("rechaza stale, no miembro y valor inválido", async () => {
    const { sessionId, send, ctl } = await setup();
    await expect(send("alice", { optionIds: ["a"] }, { expectedActivityId: "activity-04" })).rejects.toMatchObject({ code: "STALE_ACTIVITY" });
    await expect(send("eve", { optionIds: ["a"] })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(send("alice", { optionIds: ["zz"] })).rejects.toMatchObject({ code: "INVALID_ARGUMENT" });
    expect(await responseCount(sessionId)).toBe(0);
  });

  it("texto libre ya se acepta", async () => {
    const { sessionId, send, ctl } = await setup();
    await ctl({ command: "navigate", targetSlideId: "slide-03" });
    await send("alice", { text: "hola" }, { expectedActivityId: "activity-03" });
    expect(await responseCount(sessionId)).toBe(1);
  });

  it("lobby → ACTIVITY_CLOSED; cerrada → ACTIVITY_CLOSED; finalizada → SESSION_ENDED", async () => {
    const lobby = await startedSession();
    const lh = makeHelpers(lobby.sessionId);
    await expect(lh.send("alice", { optionIds: ["a"] })).rejects.toMatchObject({ code: "ACTIVITY_CLOSED" });

    const { send, ctl } = await setup();
    await ctl({ command: "closeActivity" });
    await expect(send("alice", { optionIds: ["a"] })).rejects.toMatchObject({ code: "ACTIVITY_CLOSED" });
    await ctl({ command: "end" });
    await expect(send("alice", { optionIds: ["a"] })).rejects.toMatchObject({ code: "SESSION_ENDED" });
  });

  it("allowUpdate=true reemplaza y avanza updatedAt", async () => {
    const file = loadDemo();
    file.presentationId = "demo-update";
    const slide = file.slides.find((s) => s.id === "slide-02")!;
    (slide.interaction as { allowUpdate: boolean }).allowUpdate = true;
    const imp = await handleImportPresentation(host, { requestId: rid(), presentation: file });
    const s = await handleCreateSession(host, { requestId: rid(), presentationId: imp.presentationId, versionId: imp.versionId });
    await handleJoinSession(anon("alice"), { requestId: rid(), code: s.joinCode });
    const { ctl, send } = makeHelpers(s.sessionId);
    await ctl({ command: "start" });
    await ctl({ command: "navigate", targetSlideId: "slide-02" });
    const first = await send("alice", { optionIds: ["a"] });
    await new Promise((r) => setTimeout(r, 10));
    const second = await send("alice", { optionIds: ["b"] });
    expect(second.value).toEqual({ optionIds: ["b"] });
    expect(second.createdAt).toBe(first.createdAt);
    expect(Date.parse(second.updatedAt)).toBeGreaterThan(Date.parse(first.updatedAt));
    expect(await responseCount(s.sessionId)).toBe(1);
  });

  it("20 envíos concurrentes con el cierre: ninguno se acepta tras el cierre", async () => {
    const { sessionId, joinCode, send, ctl } = await setup();
    const uids = Array.from({ length: 20 }, (_, i) => `u${i}`);
    for (const uid of uids) await handleJoinSession(anon(uid), { requestId: rid(), code: joinCode });
    const settled = await Promise.allSettled([
      ...uids.map((uid) => send(uid, { optionIds: ["a"] })),
      ctl({ command: "closeActivity" }),
    ]);
    const closeRes = settled[20]!;
    expect(closeRes.status).toBe("fulfilled");
    const subs = settled.slice(0, 20);
    const docs = new Set((await db.collection(`sessions/${sessionId}/responses`).get()).docs.map((d) => d.get("uid")));
    let accepted = 0;
    subs.forEach((r, i) => {
      if (r.status === "fulfilled") {
        accepted++;
        expect(docs.has(uids[i]!)).toBe(true);
      } else {
        expect(r.reason).toMatchObject({ code: "ACTIVITY_CLOSED" });
        expect(docs.has(uids[i]!)).toBe(false);
      }
    });
    expect(docs.size).toBe(accepted);
    await expect(send("alice", { optionIds: ["a"] })).rejects.toMatchObject({ code: "ACTIVITY_CLOSED" });
  });
});
