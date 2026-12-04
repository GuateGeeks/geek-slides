import { beforeEach, describe, expect, it } from "vitest";
import { db, FieldValue, Timestamp } from "../../functions/src/lib/admin";
import { hashJoinCode } from "../../functions/src/lib/codes";
import { sessionDocFromState, sessionStateFromDoc } from "../../functions/src/sessions/sessionStore";
import { handleControlSession, controlSessionSchema } from "../../functions/src/sessions/controlSession";
import { handleImportPresentation } from "../../functions/src/presentations/importPresentation";
import { handleCreateSession } from "../../functions/src/sessions/createSession";
import { handleJoinSession } from "../../functions/src/sessions/joinSession";
import { handleFormTeams } from "../../functions/src/sessions/formTeams";
import { anon, clearEmulators, host, loadDemo, rid, startedSession } from "./helpers";

beforeEach(clearEmulators);

type Cmd = Record<string, unknown> & { command: string };

async function setup() {
  const { sessionId, joinCode } = await startedSession();
  const ctl = (cmd: Cmd, rev: number, ctx = host) =>
    handleControlSession(ctx, { requestId: rid(), sessionId, expectedRevision: rev, ...cmd } as never);
  return { sessionId, joinCode, ctl };
}

async function seed(sessionId: string, uid: string, optionId: string) {
  const now = Timestamp.now();
  await db.doc(`sessions/${sessionId}/responses/activity-02__${uid}`).set({
    activityId: "activity-02", uid, value: { optionIds: [optionId] }, requestId: rid(), createdAt: now, updatedAt: now,
  });
}

const publicDoc = async (sid: string) => (await db.doc(`sessions/${sid}/public/state`).get()).data();

describe("controlSession", () => {
  it("start y navigate incrementan revisión y reescriben public/state", async () => {
    const { sessionId, ctl } = await setup();
    expect((await ctl({ command: "start" }, 0)).revision).toBe(1);
    const nav = await ctl({ command: "navigate", targetSlideId: "slide-02" }, 1);
    expect(nav.publicState).toMatchObject({ revision: 2, activityId: "activity-02", activityPhase: "open", horizontalIndex: 1 });
    expect(await publicDoc(sessionId)).toEqual(nav.publicState);
    const sess = (await db.doc(`sessions/${sessionId}`).get()).data()!;
    expect(sess.revision).toBe(2);
    expect(sess.openedAt).toBeInstanceOf(Timestamp);
  });

  it("revisión obsoleta → REVISION_CONFLICT con currentRevision", async () => {
    const { ctl } = await setup();
    await ctl({ command: "start" }, 0);
    await ctl({ command: "navigate", targetSlideId: "slide-02" }, 1);
    await expect(ctl({ command: "closeActivity" }, 1)).rejects.toMatchObject({ code: "REVISION_CONFLICT", details: { currentRevision: 2 } });
  });

  it("dos comandos con la misma revisión: exactamente uno gana", async () => {
    const { ctl } = await setup();
    await ctl({ command: "start" }, 0);
    await ctl({ command: "navigate", targetSlideId: "slide-02" }, 1);
    const both = await Promise.allSettled([ctl({ command: "navigate", targetSlideId: "slide-03" }, 2), ctl({ command: "closeActivity" }, 2)]);
    expect(both.filter((x) => x.status === "fulfilled")).toHaveLength(1);
    const lost = both.find((x) => x.status === "rejected") as PromiseRejectedResult;
    expect(lost.reason).toMatchObject({ code: "REVISION_CONFLICT" });
  });

  it("participante miembro y ajeno reciben FORBIDDEN", async () => {
    const { sessionId, ctl } = await setup();
    await ctl({ command: "start" }, 0);
    await expect(ctl({ command: "end" }, 1, anon("alice"))).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(ctl({ command: "end" }, 1, anon("zed"))).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(handleControlSession(host, { requestId: rid(), sessionId: "noexiste", expectedRevision: 0, command: "start" })).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect((await db.doc(`sessions/${sessionId}`).get()).get("status")).toBe("live");
  });

  it("comando inválido → INVALID_ARGUMENT sin cambiar la revisión", async () => {
    const { sessionId, ctl } = await setup();
    await expect(ctl({ command: "closeActivity" }, 0)).rejects.toMatchObject({ code: "INVALID_ARGUMENT" });
    expect((await db.doc(`sessions/${sessionId}`).get()).get("revision")).toBe(0);
  });

  it("mismo requestId devuelve el mismo resultado sin incrementar revisión", async () => {
    const { sessionId } = await setup();
    const req = rid();
    const a = await handleControlSession(host, { requestId: req, sessionId, expectedRevision: 0, command: "start" });
    const b = await handleControlSession(host, { requestId: req, sessionId, expectedRevision: 0, command: "start" });
    expect(b).toEqual(a);
    expect((await db.doc(`sessions/${sessionId}`).get()).get("revision")).toBe(1);
  });

  it("un requestId de otra operación se rechaza", async () => {
    const { sessionId } = await setup();
    const req = rid();
    await db.doc(`sessions/${sessionId}/receipts/host__${req}`).set({ op: "other", result: {}, createdAt: Timestamp.now() });
    await expect(handleControlSession(host, { requestId: req, sessionId, expectedRevision: 0, command: "start" })).rejects.toMatchObject({ code: "INVALID_ARGUMENT" });
  });

  it("publicar resultados recalcula desde las respuestas", async () => {
    const { sessionId, ctl } = await setup();
    await ctl({ command: "start" }, 0);
    await ctl({ command: "navigate", targetSlideId: "slide-02" }, 1);
    await seed(sessionId, "alice", "a");
    await seed(sessionId, "bob", "b");
    const r = await ctl({ command: "publishResults" }, 2);
    expect(r.publicState.results).toEqual({ type: "multiple-choice", respondents: 2, counts: { a: 1, b: 1, c: 0 } });
    expect((await publicDoc(sessionId))!.results).toEqual(r.publicState.results);
  });

  it("cerrar con resultados visibles recalcula; encender en vivo conserva y apagarlo recalcula", async () => {
    const { sessionId, ctl } = await setup();
    await ctl({ command: "start" }, 0);
    await ctl({ command: "navigate", targetSlideId: "slide-02" }, 1);
    await seed(sessionId, "alice", "a");
    await ctl({ command: "publishResults" }, 2);
    await seed(sessionId, "bob", "b");
    const closed = await ctl({ command: "closeActivity" }, 3);
    expect(closed.publicState.results).toEqual({ type: "multiple-choice", respondents: 2, counts: { a: 1, b: 1, c: 0 } });
    await db.doc(`sessions/${sessionId}/responses/activity-02__bob`).delete();
    const liveOn = await ctl({ command: "setLiveResults", enabled: true }, 4);
    expect(liveOn.publicState.results).toMatchObject({ respondents: 2 });
    await db.doc(`sessions/${sessionId}/responses/activity-02__bob`).set({
      activityId: "activity-02", uid: "bob", value: { optionIds: ["b"] }, requestId: rid(), createdAt: Timestamp.now(), updatedAt: Timestamp.now(),
    });
    const liveOff = await ctl({ command: "setLiveResults", enabled: false }, 5);
    expect(liveOff.publicState.results).toEqual({ type: "multiple-choice", respondents: 2, counts: { a: 1, b: 1, c: 0 } });
    await db.doc(`sessions/${sessionId}/responses/activity-02__bob`).delete();
    const refreshed = await ctl({ command: "refreshResults" }, 6);
    expect(refreshed.publicState.results).toEqual({ type: "multiple-choice", respondents: 1, counts: { a: 1, b: 0, c: 0 } });
  });

  it("publishResults de texto libre publica solo aprobados y no filtra pendientes", async () => {
    const { sessionId, ctl } = await setup();
    await ctl({ command: "start" }, 0);
    await ctl({ command: "navigate", targetSlideId: "slide-03" }, 1);
    const now = Timestamp.now();
    for (const [uid, text, moderation] of [["alice", "texto aprobado", "approved"], ["bob", "secreto pendiente", "pending"]] as const) {
      await db.doc(`sessions/${sessionId}/responses/activity-03__${uid}`).set({
        activityId: "activity-03", uid, value: { text }, moderation, moderatedAt: null, requestId: rid(), createdAt: now, updatedAt: now,
      });
    }
    const r = await ctl({ command: "publishResults" }, 2);
    const results = r.publicState.results as { type: string; items: { id: string; text: string }[] };
    expect(results.type).toBe("free-text");
    expect(results.items.map((i) => i.text)).toEqual(["texto aprobado"]);
    const stored = await publicDoc(sessionId);
    expect(JSON.stringify(stored)).not.toContain("secreto pendiente");
    expect(JSON.stringify(stored)).not.toContain("alice");
  });

  it("setAutoApprove cambia autoApproveText en el documento e incrementa revision", async () => {
    const { sessionId, ctl } = await setup();
    expect((await db.doc(`sessions/${sessionId}`).get()).data()!.autoApproveText).toBe(false);
    const lobby = await ctl({ command: "setAutoApprove", enabled: true }, 0);
    expect(lobby.revision).toBe(1);
    expect((await db.doc(`sessions/${sessionId}`).get()).data()).toMatchObject({ autoApproveText: true, revision: 1 });
    await ctl({ command: "start" }, 1);
    const off = await ctl({ command: "setAutoApprove", enabled: false }, 2);
    expect(off.revision).toBe(3);
    expect((await db.doc(`sessions/${sessionId}`).get()).data()).toMatchObject({ autoApproveText: false, revision: 3 });
  });

  it("ocultar resultados deja results en null", async () => {
    const { sessionId, ctl } = await setup();
    await ctl({ command: "start" }, 0);
    await ctl({ command: "navigate", targetSlideId: "slide-02" }, 1);
    await ctl({ command: "publishResults" }, 2);
    const hidden = await ctl({ command: "hideResults" }, 3);
    expect(hidden.publicState).toMatchObject({ resultsVisible: false, results: null });
    expect((await publicDoc(sessionId))!.results).toBeNull();
  });

  it("navegar oculta resultados", async () => {
    const { ctl } = await setup();
    await ctl({ command: "start" }, 0);
    await ctl({ command: "navigate", targetSlideId: "slide-02" }, 1);
    await ctl({ command: "publishResults" }, 2);
    const nav = await ctl({ command: "navigate", targetSlideId: "slide-03" }, 3);
    expect(nav.publicState).toMatchObject({ resultsVisible: false, results: null });
  });

  it("end: finalizada, fase closed y código eliminado", async () => {
    const { sessionId, joinCode, ctl } = await setup();
    await ctl({ command: "start" }, 0);
    await ctl({ command: "navigate", targetSlideId: "slide-02" }, 1);
    const ended = await ctl({ command: "end" }, 2);
    expect(ended.publicState).toMatchObject({ status: "ended", activityPhase: "closed" });
    expect((await db.doc(`sessions/${sessionId}`).get()).get("status")).toBe("ended");
    expect((await db.doc(`joinCodes/${hashJoinCode(joinCode)}`).get()).exists).toBe(false);
    await expect(ctl({ command: "start" }, 3)).rejects.toMatchObject({ code: "SESSION_ENDED" });
  });

  it("end no borra un joinCode que apunta a otra sesión", async () => {
    const { sessionId, joinCode, ctl } = await setup();
    await ctl({ command: "start" }, 0);
    const ref = db.doc(`joinCodes/${hashJoinCode(joinCode)}`);
    await ref.update({ sessionId: "otra-sesion" });
    await ctl({ command: "end" }, 1);
    expect((await db.doc(`sessions/${sessionId}`).get()).get("status")).toBe("ended");
    expect((await ref.get()).get("sessionId")).toBe("otra-sesion");
  });

  it("startTimer escribe timer en public/state y stopTimer lo limpia; seconds 4 se rechaza en el esquema", async () => {
    const { sessionId, ctl } = await setup();
    const r = await ctl({ command: "startTimer", seconds: 60 }, 0);
    expect(r.publicState.timer).toMatchObject({ totalSec: 60 });
    const pub = await publicDoc(sessionId);
    expect(pub!.timer.endsAtMs).toBeGreaterThan(Date.now());
    const sess = (await db.doc(`sessions/${sessionId}`).get()).data()!;
    expect(sess).toMatchObject({ timerTotalSec: 60, timerEndsAtMs: pub!.timer.endsAtMs, revision: 1 });
    // La validación de `seconds` ocurre en el esquema del callable (que responde INVALID_ARGUMENT), no en el handler.
    expect(controlSessionSchema.safeParse({ requestId: rid(), sessionId, expectedRevision: 1, command: "startTimer", seconds: 4 }).success).toBe(false);
    const stopped = await ctl({ command: "stopTimer" }, 1);
    expect(stopped.publicState.timer).toBeNull();
    expect((await publicDoc(sessionId))!.timer).toBeNull();
  });

  it("una sesión antigua sin campos de cronómetro se lee con null; el doc guarda números", () => {
    const old = sessionStateFromDoc({ status: "live", h: 0, v: 0, phase: "none", revision: 3, resultsVisible: false, liveResults: false });
    expect(old).toMatchObject({ timerEndsAtMs: null, timerTotalSec: null, startedAtMs: null, teamsFormed: false, revealedActivityIds: [] });
    const doc = sessionDocFromState({ ...old, timerEndsAtMs: 5_000, timerTotalSec: 60, startedAtMs: 1_000 });
    expect(doc).toMatchObject({ timerEndsAtMs: 5_000, timerTotalSec: 60, startedAtMs: 1_000, teamsFormed: false });
  });

  it("el esquema separa metadatos y comando, y rechaza campos extra", () => {
    const ok = controlSessionSchema.safeParse({ requestId: rid(), sessionId: "s1", expectedRevision: 0, command: "navigate", targetSlideId: "slide-02" });
    expect(ok.success && ok.data).toMatchObject({ command: "navigate", targetSlideId: "slide-02", expectedRevision: 0 });
    expect(controlSessionSchema.safeParse({ requestId: rid(), sessionId: "s1", expectedRevision: -1, command: "start" }).success).toBe(false);
    expect(controlSessionSchema.safeParse({ requestId: rid(), sessionId: "s1", expectedRevision: 0, command: "start", extra: 1 }).success).toBe(false);
    expect(controlSessionSchema.safeParse({ requestId: rid(), sessionId: "s1", expectedRevision: 0, command: "nope" }).success).toBe(false);
  });

  it("quiz: el estado público no contiene la respuesta correcta hasta publicar", async () => {
    const file = loadDemo() as any;
    file.slides[1].interaction = {
      ...file.slides[1].interaction, type: "quiz", resultMode: "quiz",
      config: { options: [{ id: "a", label: "A" }, { id: "b", label: "B" }], correctOptionId: "b", points: 100 },
    };
    const imp = await handleImportPresentation(host, { requestId: rid(), presentation: file });
    const s = await handleCreateSession(host, { requestId: rid(), presentationId: imp.presentationId, versionId: imp.versionId });
    await handleJoinSession(anon("alice"), { requestId: rid(), code: s.joinCode });
    const ctl = (cmd: Cmd, rev: number) => handleControlSession(host, { requestId: rid(), sessionId: s.sessionId, expectedRevision: rev, ...cmd } as never);
    await ctl({ command: "start" }, 0);
    const nav = await ctl({ command: "navigate", targetSlideId: "slide-02" }, 1);
    expect(JSON.stringify(nav.publicState)).not.toContain("correctOptionId");
    await seed(s.sessionId, "alice", "a");
    const closed = await ctl({ command: "closeActivity" }, 2);
    expect(JSON.stringify(closed.publicState)).not.toContain("correctOptionId");
    expect(JSON.stringify(await publicDoc(s.sessionId))).not.toContain("correctOptionId");
    const pub = await ctl({ command: "publishResults" }, 3);
    expect(pub.publicState).toMatchObject({ activityPhase: "closed", resultsVisible: true });
    expect(pub.publicState.results).toEqual({ type: "quiz", respondents: 1, counts: { a: 1, b: 0 }, correctOptionId: "b", correctCount: 0 });
    await expect(ctl({ command: "openActivity" }, 4)).rejects.toMatchObject({ code: "INVALID_ARGUMENT" });
    const hidden = await ctl({ command: "hideResults" }, 4);
    expect(JSON.stringify(hidden.publicState)).not.toContain("correctOptionId");
  });
});

describe("controlSession: aplausómetro, celebrar y reacciones", () => {
  const sessionDoc = async (sid: string) => (await db.doc(`sessions/${sid}`).get()).data()!;

  /** Sesión de la demo con un `ctl` que lleva la revisión; `live` la deja en el primer slide (sin actividad). */
  async function cheerSetup(live = true) {
    const { sessionId } = await startedSession();
    let rev = 0;
    const ctl = async (cmd: Cmd) => {
      const r = await handleControlSession(host, { requestId: rid(), sessionId, expectedRevision: rev, ...cmd } as never);
      rev = r.revision;
      return r;
    };
    if (live) await ctl({ command: "start" });
    return { sessionId, ctl, getRev: () => rev };
  }

  it("startCheer escribe cheer en el documento de sesión y en public/state, igual al publicState devuelto", async () => {
    const { sessionId, ctl, getRev } = await cheerSetup();
    const before = getRev();
    const r = await ctl({ command: "startCheer", seconds: 10 });
    const cheer = r.publicState.cheer!;
    expect(r.revision).toBe(before + 1);
    expect(cheer).toEqual({ id: before + 1, endsAtMs: expect.any(Number), totalSec: 10 });
    const left = cheer.endsAtMs - Date.now();
    expect(left).toBeGreaterThanOrEqual(9_000);
    expect(left).toBeLessThanOrEqual(10_500);
    expect((await sessionDoc(sessionId)).cheer).toEqual(cheer);
    const pub = await publicDoc(sessionId);
    expect(pub!.cheer).toEqual(cheer);
    expect(pub).toEqual(r.publicState);
    // Otro lo sustituye, con id nuevo.
    const again = await ctl({ command: "startCheer", seconds: 20 });
    expect(again.publicState.cheer).toMatchObject({ id: before + 2, totalSec: 20 });
    expect((await sessionDoc(sessionId)).cheer).toEqual(again.publicState.cheer);
    // Los segundos se validan en el esquema del callable, como los del cronómetro.
    const parse = (seconds: unknown) =>
      controlSessionSchema.safeParse({ requestId: rid(), sessionId, expectedRevision: 0, command: "startCheer", seconds }).success;
    expect([4, 5, 30, 31, 10.5].map(parse)).toEqual([false, true, true, false, false]);
  });

  it("stopCheer y clearCheer", async () => {
    const { sessionId, ctl } = await cheerSetup();
    const started = (await ctl({ command: "startCheer", seconds: 30 })).publicState.cheer!;
    const stopped = await ctl({ command: "stopCheer" });
    const cheer = stopped.publicState.cheer!;
    // Termina ya y sigue en pantalla con su id y su total.
    expect(cheer).toMatchObject({ id: started.id, totalSec: 30 });
    expect(cheer.endsAtMs).toBeLessThan(started.endsAtMs);
    expect(cheer.endsAtMs).toBeLessThanOrEqual(Date.now());
    expect((await sessionDoc(sessionId)).cheer).toEqual(cheer);
    expect(await publicDoc(sessionId)).toEqual(stopped.publicState);

    const cleared = await ctl({ command: "clearCheer" });
    expect(cleared.publicState.cheer).toBeNull();
    expect((await sessionDoc(sessionId)).cheer).toBeNull();
    expect((await publicDoc(sessionId))!.cheer).toBeNull();
    // Sin aplausómetro en pantalla los dos fallan y no cambian la revisión.
    const rev = cleared.revision;
    await expect(ctl({ command: "stopCheer" })).rejects.toMatchObject({ code: "INVALID_ARGUMENT", message: "No hay un aplausómetro en pantalla" });
    await expect(ctl({ command: "clearCheer" })).rejects.toMatchObject({ code: "INVALID_ARGUMENT", message: "No hay un aplausómetro en pantalla" });
    expect((await sessionDoc(sessionId)).revision).toBe(rev);
  });

  it("startCheer con actividad abierta y en la sala de espera fallan", async () => {
    const { sessionId, ctl } = await cheerSetup(false);
    for (const cmd of [{ command: "startCheer", seconds: 10 }, { command: "stopCheer" }, { command: "clearCheer" }, { command: "celebrate" }]) {
      await expect(ctl(cmd)).rejects.toMatchObject({ code: "INVALID_ARGUMENT", message: "La sesión no ha iniciado" });
    }
    expect(await sessionDoc(sessionId)).toMatchObject({ revision: 0, cheer: null, effect: null });
    await ctl({ command: "start" });
    const nav = await ctl({ command: "navigate", targetSlideId: "slide-02" });
    expect(nav.publicState.activityPhase).toBe("open");
    await expect(ctl({ command: "startCheer", seconds: 10 })).rejects.toMatchObject({
      code: "INVALID_ARGUMENT", message: "Cierra la actividad antes de lanzar el aplausómetro",
    });
    expect(await sessionDoc(sessionId)).toMatchObject({ revision: nav.revision, cheer: null });
    expect((await publicDoc(sessionId))!.cheer).toBeNull();
    // Con la actividad cerrada sí.
    await ctl({ command: "closeActivity" });
    expect((await ctl({ command: "startCheer", seconds: 10 })).publicState.cheer).toMatchObject({ totalSec: 10 });
  });

  it("openActivity y end limpian cheer", async () => {
    const { sessionId, ctl } = await cheerSetup();
    await ctl({ command: "navigate", targetSlideId: "slide-02" });
    await ctl({ command: "closeActivity" });
    expect((await ctl({ command: "startCheer", seconds: 30 })).publicState.cheer).not.toBeNull();
    const opened = await ctl({ command: "openActivity" });
    expect(opened.publicState).toMatchObject({ activityPhase: "open", cheer: null });
    expect((await sessionDoc(sessionId)).cheer).toBeNull();
    expect((await publicDoc(sessionId))!.cheer).toBeNull();

    await ctl({ command: "closeActivity" });
    await ctl({ command: "startCheer", seconds: 30 });
    // Navegar también: el medidor pertenece al slide donde se lanzó.
    expect((await ctl({ command: "navigate", targetSlideId: "slide-01" })).publicState.cheer).toBeNull();
    expect((await sessionDoc(sessionId)).cheer).toBeNull();

    await ctl({ command: "startCheer", seconds: 30 });
    const ended = await ctl({ command: "end" });
    expect(ended.publicState).toMatchObject({ status: "ended", cheer: null });
    expect((await sessionDoc(sessionId)).cheer).toBeNull();
    expect((await publicDoc(sessionId))!.cheer).toBeNull();
  });

  it("un requestId repetido en startCheer devuelve el mismo endsAtMs", async () => {
    const { sessionId, getRev } = await cheerSetup();
    const requestId = rid();
    const input = { requestId, sessionId, expectedRevision: getRev(), command: "startCheer", seconds: 10 } as never;
    const a = await handleControlSession(host, input);
    await new Promise((resolve) => setTimeout(resolve, 30));
    const b = await handleControlSession(host, input);
    expect(b).toEqual(a);
    expect(b.publicState.cheer!.endsAtMs).toBe(a.publicState.cheer!.endsAtMs);
    // El reintento no escribe: ni alarga la ventana ni sube la revisión.
    expect(await sessionDoc(sessionId)).toMatchObject({ revision: a.revision, cheer: a.publicState.cheer });
    expect((await publicDoc(sessionId))!.cheer).toEqual(a.publicState.cheer);
  });

  it("stopCheer sobre uno vencido acierta sin cambio", async () => {
    const { sessionId, ctl, getRev } = await cheerSetup();
    await ctl({ command: "startCheer", seconds: 10 });
    // Vencido hace rato: se envejece el documento con el SDK de administración (el mínimo del comando son 5 s).
    const expired = { id: getRev(), endsAtMs: Date.now() - 60_000, totalSec: 10 };
    await db.doc(`sessions/${sessionId}`).update({ cheer: expired });
    const rev = getRev();
    const late = await ctl({ command: "stopCheer" });
    expect(late.revision).toBe(rev + 1);
    expect(late.publicState.cheer).toEqual(expired);
    expect((await sessionDoc(sessionId)).cheer).toEqual(expired);
    expect((await publicDoc(sessionId))!.cheer).toEqual(expired);
    // Detenido a mano y vuelto a detener: la segunda vez ya está vencido.
    await ctl({ command: "startCheer", seconds: 30 });
    const stopped = (await ctl({ command: "stopCheer" })).publicState.cheer;
    const twice = await ctl({ command: "stopCheer" });
    expect(twice.publicState.cheer).toEqual(stopped);
    expect((await sessionDoc(sessionId)).cheer).toEqual(stopped);
  });

  it("celebrate dos veces da ids crecientes", async () => {
    const { sessionId, ctl, getRev } = await cheerSetup();
    const before = getRev();
    const t0 = Date.now();
    const first = await ctl({ command: "celebrate" });
    expect(first.publicState.effect).toEqual({ id: before + 1, kind: "confetti", atMs: expect.any(Number) });
    expect(first.publicState.effect!.atMs).toBeGreaterThanOrEqual(t0);
    expect(first.publicState.effect!.atMs).toBeLessThanOrEqual(Date.now());
    expect((await sessionDoc(sessionId)).effect).toEqual(first.publicState.effect);
    expect(await publicDoc(sessionId)).toEqual(first.publicState);
    const second = await ctl({ command: "celebrate" });
    expect(second.publicState.effect!.id).toBe(before + 2);
    expect(second.publicState.effect!.id).toBeGreaterThan(first.publicState.effect!.id);
    expect(second.publicState.effect!.atMs).toBeGreaterThanOrEqual(first.publicState.effect!.atMs);
    // Un reintento de red no dispara otro confeti.
    const requestId = rid();
    const input = { requestId, sessionId, expectedRevision: getRev(), command: "celebrate" } as never;
    const a = await handleControlSession(host, input);
    expect(await handleControlSession(host, input)).toEqual(a);
    expect((await sessionDoc(sessionId)).effect).toEqual(a.publicState.effect);
    // `effect` no se limpia nunca: sobrevive a navegar, abrir una actividad y finalizar.
    const nav = await handleControlSession(host, { requestId: rid(), sessionId, expectedRevision: a.revision, command: "navigate", targetSlideId: "slide-02" });
    expect(nav.publicState.effect).toEqual(a.publicState.effect);
    const ended = await handleControlSession(host, { requestId: rid(), sessionId, expectedRevision: nav.revision, command: "end" });
    expect(ended.publicState.effect).toEqual(a.publicState.effect);
    expect((await publicDoc(sessionId))!.effect).toEqual(a.publicState.effect);
  });

  it("setReactions en espera y en vivo", async () => {
    const { sessionId, ctl } = await cheerSetup(false);
    expect((await sessionDoc(sessionId)).reactionsEnabled).toBe(true);
    const off = await ctl({ command: "setReactions", enabled: false });
    expect(off).toMatchObject({ revision: 1, publicState: { status: "lobby", reactionsEnabled: false } });
    expect(await sessionDoc(sessionId)).toMatchObject({ reactionsEnabled: false, revision: 1 });
    expect((await publicDoc(sessionId))!.reactionsEnabled).toBe(false);
    // Repetir el valor actual se acepta.
    expect((await ctl({ command: "setReactions", enabled: false })).revision).toBe(2);
    // El interruptor sobrevive a `start` y a navegar.
    expect((await ctl({ command: "start" })).publicState.reactionsEnabled).toBe(false);
    expect((await ctl({ command: "navigate", targetSlideId: "slide-02" })).publicState.reactionsEnabled).toBe(false);
    const on = await ctl({ command: "setReactions", enabled: true });
    expect(on.publicState).toMatchObject({ status: "live", activityPhase: "open", reactionsEnabled: true });
    expect((await sessionDoc(sessionId)).reactionsEnabled).toBe(true);
    expect(await publicDoc(sessionId)).toEqual(on.publicState);
    expect(controlSessionSchema.safeParse({ requestId: rid(), sessionId, expectedRevision: 0, command: "setReactions" }).success).toBe(false);
    // Solo el anfitrión.
    await expect(
      handleControlSession(anon("alice"), { requestId: rid(), sessionId, expectedRevision: on.revision, command: "setReactions", enabled: false }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("una sesión antigua sin los campos se lee con los valores por defecto", async () => {
    expect(
      sessionStateFromDoc({ status: "live", h: 0, v: 0, phase: "none", revision: 1, resultsVisible: false, liveResults: false }),
    ).toMatchObject({ reactionsEnabled: true, cheer: null, effect: null });
    const stored = { id: 4, endsAtMs: 9_000, totalSec: 10 };
    expect(
      sessionStateFromDoc({ status: "live", h: 0, v: 0, phase: "none", revision: 5, resultsVisible: false, liveResults: false, reactionsEnabled: false, cheer: stored, effect: null }),
    ).toMatchObject({ reactionsEnabled: false, cheer: stored, effect: null });

    // Documentos escritos por la versión anterior: se les quitan los tres campos con el SDK de administración.
    const { sessionId, ctl } = await cheerSetup();
    const gone = { reactionsEnabled: FieldValue.delete(), cheer: FieldValue.delete(), effect: FieldValue.delete() };
    await db.doc(`sessions/${sessionId}`).update(gone);
    await db.doc(`sessions/${sessionId}/public/state`).update(gone);
    const old = await sessionDoc(sessionId);
    for (const key of ["reactionsEnabled", "cheer", "effect"]) expect(old).not.toHaveProperty(key);

    const off = await ctl({ command: "setReactions", enabled: false });
    expect(off.publicState).toMatchObject({ reactionsEnabled: false, cheer: null, effect: null });
    const pub = await publicDoc(sessionId);
    expect(pub).toEqual(off.publicState);
    expect(pub).toMatchObject({ reactionsEnabled: false, cheer: null, effect: null });
    // El primer comando los deja escritos en el documento de sesión.
    expect(await sessionDoc(sessionId)).toMatchObject({ reactionsEnabled: false, cheer: null, effect: null });

    // Y si el primer comando es otro cualquiera, las reacciones siguen encendidas.
    const other = await cheerSetup();
    await db.doc(`sessions/${other.sessionId}`).update(gone);
    const nav = await other.ctl({ command: "navigate", targetSlideId: "slide-02" });
    expect(nav.publicState).toMatchObject({ reactionsEnabled: true, cheer: null, effect: null });
    expect(await sessionDoc(other.sessionId)).toMatchObject({ reactionsEnabled: true, cheer: null, effect: null });
  });
});

describe("controlSession: comparación antes/después", () => {
  async function twoScales(compareWith: boolean) {
    const file = loadDemo() as any;
    const scale = (id: string, extra: object) => ({
      ...file.slides[3].interaction, id, config: { min: 1, max: 5, step: 1, minLabel: "a", maxLabel: "b", ...extra },
    });
    file.slides[1].interaction = scale("antes", {});
    file.slides[3].interaction = scale("despues", compareWith ? { compareWith: "antes" } : {});
    const imp = await handleImportPresentation(host, { requestId: rid(), presentation: file });
    const s = await handleCreateSession(host, { requestId: rid(), presentationId: imp.presentationId, versionId: imp.versionId });
    for (const uid of ["alice", "bob"]) await handleJoinSession(anon(uid), { requestId: rid(), code: s.joinCode });
    const put = async (activityId: string, uid: string, value: number) => {
      const now = Timestamp.now();
      await db.doc(`sessions/${s.sessionId}/responses/${activityId}__${uid}`).set({
        activityId, uid, value: { value }, requestId: rid(), createdAt: now, updatedAt: now,
      });
    };
    const ctl = (cmd: Cmd, rev: number) => handleControlSession(host, { requestId: rid(), sessionId: s.sessionId, expectedRevision: rev, ...cmd } as never);
    return { put, ctl, sessionId: s.sessionId };
  }

  it("publicar la escala «después» incluye baseline con las respuestas de la «antes»", async () => {
    const { put, ctl } = await twoScales(true);
    await put("antes", "alice", 2);
    await put("antes", "bob", 3);
    await put("despues", "alice", 5);
    await ctl({ command: "start" }, 0);
    await ctl({ command: "navigate", targetSlideId: "slide-04" }, 1);
    const pub = await ctl({ command: "publishResults" }, 2);
    expect(pub.publicState.results).toEqual({
      type: "scale", respondents: 1, distribution: { "1": 0, "2": 0, "3": 0, "4": 0, "5": 1 }, mean: 5,
      baseline: { respondents: 2, distribution: { "1": 0, "2": 1, "3": 1, "4": 0, "5": 0 }, mean: 2.5 },
    });
  });

  it("sin compareWith no hay baseline", async () => {
    const { put, ctl } = await twoScales(false);
    await put("antes", "alice", 2);
    await put("despues", "alice", 5);
    await ctl({ command: "start" }, 0);
    await ctl({ command: "navigate", targetSlideId: "slide-04" }, 1);
    const pub = await ctl({ command: "publishResults" }, 2);
    expect(pub.publicState.results).toEqual({
      type: "scale", respondents: 1, distribution: { "1": 0, "2": 0, "3": 0, "4": 0, "5": 1 }, mean: 5,
    });
  });
});

describe("controlSession: tabla de puntos", () => {
  async function scoreSession(withTeams = false) {
    const file = loadDemo() as any;
    const quizOf = (base: any, correct: string, points: number) => ({
      ...base, type: "quiz", resultMode: "quiz",
      config: { options: [{ id: "a", label: "A" }, { id: "b", label: "B" }], correctOptionId: correct, points },
    });
    file.slides[1].interaction = quizOf(file.slides[1].interaction, "b", 10);
    file.slides[2].interaction = quizOf(file.slides[2].interaction, "a", 20);
    file.slides[3] = { id: "slide-04", h: 3, v: 0, title: "Puntos", content: { type: "markdown", body: "" }, interaction: null, scoreboard: true };
    if (withTeams) file.settings = { ...file.settings, teams: [{ id: "t1", name: "Uno", mission: "m" }, { id: "t2", name: "Dos", mission: "m" }] };
    const imp = await handleImportPresentation(host, { requestId: rid(), presentation: file });
    const s = await handleCreateSession(host, { requestId: rid(), presentationId: imp.presentationId, versionId: imp.versionId });
    for (const [uid, alias] of [["alice", "Ali"], ["bob", undefined], ["carol", "Caro"]] as const) {
      await handleJoinSession(anon(uid), { requestId: rid(), code: s.joinCode, ...(alias ? { alias } : {}) });
    }
    const put = async (activityId: string, uid: string, optionId: string) => {
      const now = Timestamp.now();
      await db.doc(`sessions/${s.sessionId}/responses/${activityId}__${uid}`).set({
        activityId, uid, value: { optionIds: [optionId] }, requestId: rid(), createdAt: now, updatedAt: now,
      });
    };
    await put("activity-02", "alice", "b");
    await put("activity-03", "alice", "a");
    await put("activity-02", "bob", "b");
    await put("activity-02", "carol", "a");
    let rev = 0;
    const ctl = async (cmd: Cmd) => {
      const r = await handleControlSession(host, { requestId: rid(), sessionId: s.sessionId, expectedRevision: rev, ...cmd } as never);
      rev = r.revision;
      return r;
    };
    return { sessionId: s.sessionId, ctl, put };
  }

  it("calcula al entrar, conserva con otros comandos, recalcula con refreshResults y limpia al salir", async () => {
    const { sessionId, ctl, put } = await scoreSession();
    await ctl({ command: "start" });
    expect((await ctl({ command: "navigate", targetSlideId: "slide-02" })).publicState.scoreboard).toBeNull();
    const entered = await ctl({ command: "navigate", targetSlideId: "slide-04" });
    // Interruptor de alias apagado (por defecto): todos son «Participante N».
    const expected = { individuals: [{ name: "Participante 1", points: 30 }, { name: "Participante 2", points: 10 }], teams: null, maxPoints: 30 };
    expect(entered.publicState.scoreboard).toEqual(expected);
    expect((await publicDoc(sessionId))?.scoreboard).toEqual(expected);

    // Una respuesta nueva no aparece hasta recalcular; otros comandos conservan la tabla anterior.
    await put("activity-03", "bob", "a");
    expect((await ctl({ command: "startTimer", seconds: 30 })).publicState.scoreboard).toEqual(expected);
    const refreshed = await ctl({ command: "refreshResults" });
    expect(refreshed.publicState.scoreboard).toEqual({
      individuals: [{ name: "Participante 1", points: 30 }, { name: "Participante 2", points: 30 }], teams: null, maxPoints: 30,
    });

    const left = await ctl({ command: "navigate", targetSlideId: "slide-02" });
    expect(left.publicState.scoreboard).toBeNull();
    expect((await publicDoc(sessionId))?.scoreboard).toBeNull();
  });

  it("los alias no llegan a public/state hasta que el presentador enciende setScoreboardNames", async () => {
    const { sessionId, ctl } = await scoreSession();
    const noAlias = (x: unknown) => expect(JSON.stringify(x)).not.toMatch(/Ali|Caro/);
    // En la sala de espera el interruptor ya se puede usar y no publica nada.
    const lobby = await ctl({ command: "setScoreboardNames", enabled: false });
    noAlias(lobby.publicState);
    await ctl({ command: "start" });
    const entered = await ctl({ command: "navigate", targetSlideId: "slide-04" });
    noAlias(entered.publicState);
    noAlias(await publicDoc(sessionId));
    expect((await db.doc(`sessions/${sessionId}`).get()).get("scoreboardNames")).toBe(false);

    const shown = await ctl({ command: "setScoreboardNames", enabled: true });
    expect(shown.publicState.scoreboard?.individuals).toEqual([{ name: "Ali", points: 30 }, { name: "Participante 2", points: 10 }]);
    expect((await publicDoc(sessionId))?.scoreboard).toEqual(shown.publicState.scoreboard);
    expect((await db.doc(`sessions/${sessionId}`).get()).get("scoreboardNames")).toBe(true);
    expect(JSON.stringify(shown.publicState)).not.toContain("scoreboardNames");

    const hidden = await ctl({ command: "setScoreboardNames", enabled: false });
    noAlias(hidden.publicState);
    noAlias(await publicDoc(sessionId));
  });

  it("una sesión antigua sin scoreboardNames se lee con el interruptor apagado", () => {
    expect(sessionStateFromDoc({ status: "live", h: 0, v: 0, phase: "none", revision: 1, resultsVisible: false, liveResults: false }).scoreboardNames).toBe(false);
  });

  it("formTeams conserva la tabla; el siguiente recálculo ya trae promedios por equipo", async () => {
    const { sessionId, ctl } = await scoreSession(true);
    await ctl({ command: "start" });
    const entered = await ctl({ command: "navigate", targetSlideId: "slide-04" });
    expect(entered.publicState.scoreboard?.teams).toBeNull();
    const formed = await handleFormTeams(host, { requestId: rid(), sessionId, expectedRevision: entered.revision });
    expect(formed.publicState.scoreboard).toEqual(entered.publicState.scoreboard);
    const refreshed = await handleControlSession(host, { requestId: rid(), sessionId, expectedRevision: formed.revision, command: "refreshResults" });
    const sb = refreshed.publicState.scoreboard!;
    expect(sb.teams?.reduce((n, t) => n + t.members, 0)).toBe(3);
    expect(sb.teams?.every((t) => t.average >= 0)).toBe(true);
  });
});

describe("controlSession: pin", () => {
  it("publishResults de un pin publica los puntos como objetos (Firestore no admite arrays anidados)", async () => {
    const file = loadDemo() as any;
    file.slides[1].interaction = {
      ...file.slides[1].interaction, type: "pin", resultMode: "scatter",
      config: { xMinLabel: "a", xMaxLabel: "b", yMinLabel: "c", yMaxLabel: "d", imageUrl: null },
    };
    const imp = await handleImportPresentation(host, { requestId: rid(), presentation: file });
    const s = await handleCreateSession(host, { requestId: rid(), presentationId: imp.presentationId, versionId: imp.versionId });
    const now = Timestamp.now();
    for (const [uid, x, y] of [["alice", 0.1, 0.9], ["bob", 0.7, 0.2]] as const) {
      await db.doc(`sessions/${s.sessionId}/responses/activity-02__${uid}`).set({
        activityId: "activity-02", uid, value: { x, y }, requestId: rid(), createdAt: now, updatedAt: now,
      });
    }
    let rev = 0;
    const ctl = async (cmd: Cmd) => {
      const r = await handleControlSession(host, { requestId: rid(), sessionId: s.sessionId, expectedRevision: rev, ...cmd } as never);
      rev = r.revision;
      return r;
    };
    await ctl({ command: "start" });
    await ctl({ command: "navigate", targetSlideId: "slide-02" });
    await ctl({ command: "publishResults" });
    expect((await publicDoc(s.sessionId))?.results).toEqual({
      type: "pin", respondents: 2, points: [{ x: 0.1, y: 0.9 }, { x: 0.7, y: 0.2 }],
    });
  });
});
