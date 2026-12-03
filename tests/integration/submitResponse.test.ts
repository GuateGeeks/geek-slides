import { beforeEach, describe, expect, it } from "vitest";
import { db, FieldValue } from "../../functions/src/lib/admin";
import { handleControlSession } from "../../functions/src/sessions/controlSession";
import { handleCreateSession } from "../../functions/src/sessions/createSession";
import { handleJoinSession } from "../../functions/src/sessions/joinSession";
import { handleSubmitResponse } from "../../functions/src/responses/submitResponse";
import { anon, clearEmulators, host, importTeamActivitiesDemo, loadDemo, rid, startedSession } from "./helpers";
import { handleFormTeams } from "../../functions/src/sessions/formTeams";
import { handleModerateResponse } from "../../functions/src/responses/moderateResponse";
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

  describe("moderación y escala", () => {
    const at = (sid: string, uid: string) => db.doc(`sessions/${sid}/responses/activity-03__${uid}`);
    const sendText = (send: ReturnType<typeof makeHelpers>["send"], uid: string, text: string) =>
      send(uid, { text }, { expectedActivityId: "activity-03" });
    async function textSetup(auto: boolean) {
      const s = await setup();
      if (auto) await s.ctl({ command: "setAutoApprove", enabled: true });
      await s.ctl({ command: "navigate", targetSlideId: "slide-03" });
      return s;
    }

    it("texto libre entra pending sin automático y approved con automático", async () => {
      const off = await textSetup(false);
      await sendText(off.send, "alice", "hola");
      expect((await at(off.sessionId, "alice").get()).data()).toMatchObject({ moderation: "pending", moderatedAt: null });
      await clearEmulators();
      const on = await textSetup(true);
      await sendText(on.send, "alice", "hola");
      expect((await at(on.sessionId, "alice").get()).data()).toMatchObject({ moderation: "approved", moderatedAt: null });
    });

    it("aprobado y luego editado con aprobación manual vuelve a pending", async () => {
      const { sessionId, send, ctl } = await textSetup(true);
      await sendText(send, "alice", "uno");
      expect((await at(sessionId, "alice").get()).get("moderation")).toBe("approved");
      await ctl({ command: "setAutoApprove", enabled: false });
      await sendText(send, "alice", "dos");
      expect((await at(sessionId, "alice").get()).data()).toMatchObject({ moderation: "pending", value: { text: "dos" } });
    });

    it("hidden sigue hidden al editar aunque el automático esté encendido", async () => {
      const { sessionId, send } = await textSetup(true);
      await sendText(send, "alice", "uno");
      await at(sessionId, "alice").update({ moderation: "hidden" });
      await sendText(send, "alice", "dos");
      expect((await at(sessionId, "alice").get()).data()).toMatchObject({ moderation: "hidden", value: { text: "dos" } });
    });

    it("reenvío idéntico conserva el estado y no escribe el documento", async () => {
      const { sessionId, send, ctl } = await textSetup(false);
      await sendText(send, "alice", "uno");
      await at(sessionId, "alice").update({ moderation: "hidden" });
      const before = (await at(sessionId, "alice").get()).data()!;
      await ctl({ command: "setAutoApprove", enabled: true });
      await sendText(send, "alice", "uno");
      expect((await at(sessionId, "alice").get()).data()).toEqual(before);
    });

    it("encender el automático no aprueba pendientes con texto idéntico", async () => {
      const { sessionId, send, ctl } = await textSetup(false);
      await sendText(send, "alice", "uno");
      await ctl({ command: "setAutoApprove", enabled: true });
      await sendText(send, "alice", "uno");
      expect((await at(sessionId, "alice").get()).get("moderation")).toBe("pending");
    });

    it("las respuestas que no son texto libre no guardan moderación", async () => {
      const { sessionId, send } = await setup();
      await send("alice", { optionIds: ["a"] });
      const d = (await db.doc(`sessions/${sessionId}/responses/activity-02__alice`).get()).data()!;
      expect(d).not.toHaveProperty("moderation");
      expect(d).not.toHaveProperty("moderatedAt");
    });

    it("la respuesta guarda el equipo del miembro", async () => {
      const { sessionId, send } = await textSetup(false);
      const member = (uid: string) => db.doc(`sessions/${sessionId}/members/${uid}`);
      await member("bob").update({ teamId: "t2" });
      await sendText(send, "bob", "con equipo");
      await sendText(send, "alice", "sin equipo");
      expect((await at(sessionId, "bob").get()).get("teamId")).toBe("t2");
      expect((await at(sessionId, "alice").get()).data()).toMatchObject({ teamId: null });
      // Al actualizar la respuesta se guarda el equipo actual del miembro.
      await member("alice").update({ teamId: "t1" });
      await sendText(send, "alice", "ya con equipo");
      expect((await at(sessionId, "alice").get()).data()).toMatchObject({ teamId: "t1", value: { text: "ya con equipo" } });
    });

    it("escala: 4 se acepta y 2.5 es INVALID_ARGUMENT", async () => {
      const { sessionId, send, ctl } = await setup();
      await ctl({ command: "navigate", targetSlideId: "slide-04" });
      const r = await send("alice", { value: 4 }, { expectedActivityId: "activity-04" });
      expect(r.value).toEqual({ value: 4 });
      await expect(send("bob", { value: 2.5 }, { expectedActivityId: "activity-04" })).rejects.toMatchObject({ code: "INVALID_ARGUMENT" });
      expect(await responseCount(sessionId)).toBe(1);
    });
  });

  describe("nube de palabras", () => {
    async function cloudSetup(auto: boolean) {
      const file = loadDemo() as any;
      file.slides[2].interaction = {
        ...file.slides[2].interaction, id: "activity-wc", type: "word-cloud", config: { maxWords: 3, maxWordLength: 20 }, resultMode: "word-cloud",
      };
      file.settings = { ...(file.settings ?? {}), autoApproveText: auto };
      const imp = await handleImportPresentation(host, { requestId: rid(), presentation: file });
      const s = await handleCreateSession(host, { requestId: rid(), presentationId: imp.presentationId, versionId: imp.versionId });
      for (const uid of ["alice", "bob"]) await handleJoinSession(anon(uid), { requestId: rid(), code: s.joinCode });
      const h = makeHelpers(s.sessionId);
      await h.ctl({ command: "start" });
      await h.ctl({ command: "navigate", targetSlideId: "slide-03" });
      const send = (uid: string, words: string[]) => h.send(uid, { words }, { expectedActivityId: "activity-wc" });
      return { ...s, ...h, sendWords: send };
    }

    it("sin aprobación automática queda pending, no se publica; al aprobarla sí", async () => {
      const { sessionId, ctl, sendWords } = await cloudSetup(false);
      const r = await sendWords("alice", ["  Ágil ", "agil", "equipo"]);
      expect(r.value).toEqual({ words: ["Ágil", "equipo"] });
      const ref = db.doc(`sessions/${sessionId}/responses/activity-wc__alice`);
      expect((await ref.get()).data()).toMatchObject({ moderation: "pending" });
      const hidden = await ctl({ command: "publishResults" });
      expect(hidden.publicState.results).toEqual({ type: "word-cloud", respondents: 1, approvedCount: 0, words: [] });
      await ref.update({ moderation: "approved" });
      const shown = await ctl({ command: "refreshResults" });
      expect(shown.publicState.results).toEqual({
        type: "word-cloud", respondents: 1, approvedCount: 1, words: [{ text: "Ágil", count: 1 }, { text: "equipo", count: 1 }],
      });
    });

    it("un reenvío idéntico no cambia el estado de moderación", async () => {
      const { sessionId, sendWords } = await cloudSetup(false);
      await sendWords("alice", ["uno", "dos"]);
      const ref = db.doc(`sessions/${sessionId}/responses/activity-wc__alice`);
      await ref.update({ moderation: "hidden" });
      const before = (await ref.get()).data();
      await sendWords("alice", ["uno", "dos"]);
      expect((await ref.get()).data()).toEqual(before);
    });

    it("con aprobación automática entra approved", async () => {
      const { sessionId, sendWords } = await cloudSetup(true);
      await sendWords("bob", ["hola"]);
      expect((await db.doc(`sessions/${sessionId}/responses/activity-wc__bob`).get()).get("moderation")).toBe("approved");
    });
  });
});

describe("voto y entrega por equipo", () => {
  async function teamSetup(form: boolean) {
    const { presentationId, versionId } = await importTeamActivitiesDemo(host);
    const s = await handleCreateSession(host, { requestId: rid(), presentationId, versionId });
    for (const uid of ["alice", "bob", "carol", "dave"]) await handleJoinSession(anon(uid), { requestId: rid(), code: s.joinCode });
    let rev = 0;
    const ctl = async (cmd: Cmd) => {
      const r = await handleControlSession(host, { requestId: rid(), sessionId: s.sessionId, expectedRevision: rev, ...cmd } as never);
      rev = r.revision;
      return r;
    };
    if (form) {
      const f = await handleFormTeams(host, { requestId: rid(), sessionId: s.sessionId, expectedRevision: rev });
      rev = f.revision;
    }
    await ctl({ command: "start" });
    const teamOf = async (uid: string) => (await db.doc(`sessions/${s.sessionId}/members/${uid}`).get()).get("teamId") as string | undefined;
    const send = (uid: string, activityId: string, value: unknown) =>
      handleSubmitResponse(anon(uid), { requestId: rid(), sessionId: s.sessionId, expectedActivityId: activityId, value });
    return { sessionId: s.sessionId, ctl, teamOf, send };
  }

  it("sin equipo → INVALID_ARGUMENT «Aún no tienes equipo.»", async () => {
    const a = await teamSetup(false);
    await a.ctl({ command: "navigate", targetSlideId: "slide-05" });
    await expect(a.send("alice", "activity-05", { teamId: "t1" })).rejects.toMatchObject({ code: "INVALID_ARGUMENT", message: "Aún no tienes equipo." });
    await a.ctl({ command: "navigate", targetSlideId: "slide-06" });
    await expect(a.send("alice", "activity-06", { url: "https://a.co/x", note: "" })).rejects.toMatchObject({ code: "INVALID_ARGUMENT", message: "Aún no tienes equipo." });
    expect(await responseCount(a.sessionId)).toBe(0);

    // Equipos formados pero el miembro quedó sin equipo.
    const b = await teamSetup(true);
    await db.doc(`sessions/${b.sessionId}/members/alice`).update({ teamId: FieldValue.delete() });
    await b.ctl({ command: "navigate", targetSlideId: "slide-05" });
    await expect(b.send("alice", "activity-05", { teamId: "t1" })).rejects.toMatchObject({ code: "INVALID_ARGUMENT", message: "Aún no tienes equipo." });
  });

  it("votar por el equipo propio → INVALID_ARGUMENT; por otro, se guarda con el teamId", async () => {
    const { sessionId, ctl, teamOf, send } = await teamSetup(true);
    await ctl({ command: "navigate", targetSlideId: "slide-05" });
    const own = (await teamOf("alice"))!;
    const other = own === "t1" ? "t2" : "t1";
    const err = await send("alice", "activity-05", { teamId: own }).catch((e) => e);
    expect(err).toMatchObject({ code: "INVALID_ARGUMENT" });
    expect(err.message).toContain("No puedes votar por tu propio equipo.");
    expect(await responseCount(sessionId)).toBe(0);
    await send("alice", "activity-05", { teamId: other });
    expect((await db.doc(`sessions/${sessionId}/responses/activity-05__alice`).get()).data()).toMatchObject({
      value: { teamId: other }, teamId: own,
    });
    // team-vote no se modera
    expect((await db.doc(`sessions/${sessionId}/responses/activity-05__alice`).get()).get("moderation")).toBeUndefined();
  });

  it("la entrega queda pending y aparece en resultados al aprobarla", async () => {
    const { sessionId, ctl, teamOf, send } = await teamSetup(true);
    await ctl({ command: "navigate", targetSlideId: "slide-06" });
    const own = (await teamOf("alice"))!;
    await send("alice", "activity-06", { url: " https://canva.com/poster ", note: " nuestro póster " });
    const ref = db.doc(`sessions/${sessionId}/responses/activity-06__alice`);
    expect((await ref.get()).data()).toMatchObject({ moderation: "pending", teamId: own, value: { url: "https://canva.com/poster", note: "nuestro póster" } });
    await expect(send("bob", "activity-06", { url: "http://canva.com/x", note: "" })).rejects.toMatchObject({ code: "INVALID_ARGUMENT" });
    const pub = await ctl({ command: "publishResults" });
    expect(pub.publicState!.results).toMatchObject({ type: "team-link", respondents: 1, entries: [] });
    const m = await handleModerateResponse(host, { requestId: rid(), sessionId, responseId: "activity-06__alice", decision: "approve" });
    expect(m.publicState!.results).toMatchObject({
      type: "team-link",
      entries: [{ teamId: own, url: "https://canva.com/poster", note: "nuestro póster" }],
    });
  });
});

describe("quiz revelado", () => {
  it("publicar → navegar → volver: quien no respondió no puede enviar (ACTIVITY_CLOSED)", async () => {
    const file = loadDemo() as any;
    file.slides[1].interaction = {
      ...file.slides[1].interaction, type: "quiz", resultMode: "quiz",
      config: { options: [{ id: "a", label: "A" }, { id: "b", label: "B" }], correctOptionId: "b", points: 100 },
    };
    const imp = await handleImportPresentation(host, { requestId: rid(), presentation: file });
    const s = await handleCreateSession(host, { requestId: rid(), presentationId: imp.presentationId, versionId: imp.versionId });
    for (const uid of ["alice", "bob"]) await handleJoinSession(anon(uid), { requestId: rid(), code: s.joinCode });
    const { ctl, send } = makeHelpers(s.sessionId);
    await ctl({ command: "start" });
    await ctl({ command: "navigate", targetSlideId: "slide-02" });
    await send("alice", { optionIds: ["a"] });
    await ctl({ command: "publishResults" });
    await ctl({ command: "navigate", targetSlideId: "slide-03" });
    const back = await ctl({ command: "navigate", targetSlideId: "slide-02" });
    expect(back.publicState).toMatchObject({ activityId: "activity-02", activityPhase: "closed", resultsVisible: false });
    expect(JSON.stringify(back.publicState)).not.toContain("revealedActivityIds");
    expect((await db.doc(`sessions/${s.sessionId}`).get()).get("revealedActivityIds")).toEqual(["activity-02"]);
    await expect(send("bob", { optionIds: ["b"] })).rejects.toMatchObject({ code: "ACTIVITY_CLOSED" });
    expect((await db.doc(`sessions/${s.sessionId}/responses/activity-02__bob`).get()).exists).toBe(false);
  });
});
