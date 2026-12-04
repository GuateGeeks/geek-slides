import { beforeEach, describe, expect, it } from "vitest";
import { db, rtdb, Timestamp } from "../../functions/src/lib/admin";
import { hashJoinCode } from "../../functions/src/lib/codes";
import { handleCreateSession } from "../../functions/src/sessions/createSession";
import { handleJoinSession } from "../../functions/src/sessions/joinSession";
import { handleImportPresentation } from "../../functions/src/presentations/importPresentation";
import { handleFormTeams } from "../../functions/src/sessions/formTeams";
import { anon, clearEmulators, host, importDemo, importTeamsDemo, loadDemo, rid } from "./helpers";

beforeEach(clearEmulators);

async function newSession() {
  const { presentationId, versionId } = await importDemo(host);
  const s = await handleCreateSession(host, { requestId: rid(), presentationId, versionId });
  return { presentationId, versionId, s };
}

describe("createSession", () => {
  it("crea sesión, estado público, código y hostId en RTDB; rechaza a no propietarios", async () => {
    const { presentationId, versionId, s } = await newSession();
    expect(s.joinCode).toMatch(/^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/);
    expect((await db.doc(`sessions/${s.sessionId}`).get()).data()).toMatchObject({ hostId: "host", status: "lobby", revision: 0, liveResults: true, openedAt: null, joinCode: s.joinCode });
    expect((await db.doc(`sessions/${s.sessionId}/public/state`).get()).data()).toMatchObject({ status: "lobby", revision: 0, results: null });
    expect((await rtdb.ref(`liveSessions/${s.sessionId}/hostId`).get()).val()).toBe("host");
    await expect(handleCreateSession({ uid: "intruso", isAnonymous: false }, { requestId: rid(), presentationId, versionId }))
      .rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(handleCreateSession(host, { requestId: rid(), presentationId, versionId: "nope" }))
      .rejects.toMatchObject({ code: "INVALID_ARGUMENT" });
  });

  it("una sesión nueva publica reactionsEnabled: true, cheer: null, effect: null", async () => {
    const { s } = await newSession();
    const fresh = { reactionsEnabled: true, cheer: null, effect: null };
    const pub = (await db.doc(`sessions/${s.sessionId}/public/state`).get()).data()!;
    expect(pub).toMatchObject(fresh);
    expect(pub.slide).toBeNull();
    expect((await db.doc(`sessions/${s.sessionId}`).get()).data()).toMatchObject(fresh);
  });

  it("autoApproveText viene de settings de la presentación; sin settings es false", async () => {
    const file = loadDemo();
    file.presentationId = "demo-auto";
    file.settings = { ...file.settings, autoApproveText: true };
    const imp = await handleImportPresentation(host, { requestId: rid(), presentation: file });
    const on = await handleCreateSession(host, { requestId: rid(), presentationId: imp.presentationId, versionId: imp.versionId });
    expect((await db.doc(`sessions/${on.sessionId}`).get()).data()).toMatchObject({ autoApproveText: true });
    const file2 = loadDemo();
    file2.presentationId = "demo-noauto";
    delete file2.settings;
    const imp2 = await handleImportPresentation(host, { requestId: rid(), presentation: file2 });
    const off = await handleCreateSession(host, { requestId: rid(), presentationId: imp2.presentationId, versionId: imp2.versionId });
    expect((await db.doc(`sessions/${off.sessionId}`).get()).data()).toMatchObject({ autoApproveText: false });
  });

  it("mismo requestId devuelve la misma sesión y rehace hostId", async () => {
    const { presentationId, versionId } = await importDemo(host);
    const req = rid();
    const a = await handleCreateSession(host, { requestId: req, presentationId, versionId });
    await rtdb.ref(`liveSessions/${a.sessionId}/hostId`).remove();
    const b = await handleCreateSession(host, { requestId: req, presentationId, versionId });
    expect(b).toEqual(a);
    expect((await rtdb.ref(`liveSessions/${a.sessionId}/hostId`).get()).val()).toBe("host");
    expect((await db.collection("sessions").get()).size).toBe(1);
  });
});

describe("joinSession", () => {
  it("une con código flexible, recorta alias, es idempotente y valida alias", async () => {
    const { s } = await newSession();
    const j = await handleJoinSession(anon("alice"), { requestId: rid(), code: s.joinCode.toLowerCase().replace(/(...)/, "$1 "), alias: "  Alice  " });
    expect(j).toEqual({ sessionId: s.sessionId, role: "participant" });
    expect((await db.doc(`sessions/${s.sessionId}/members/alice`).get()).data()).toMatchObject({ alias: "Alice", role: "participant" });
    expect((await rtdb.ref(`liveSessions/${s.sessionId}/members/alice`).get()).val()).toBe(true);
    expect(await handleJoinSession(anon("alice"), { requestId: rid(), code: s.joinCode })).toEqual(j);
    await handleJoinSession(anon("dan"), { requestId: rid(), code: s.joinCode, alias: "   " });
    expect((await db.doc(`sessions/${s.sessionId}/members/dan`).get()).get("alias")).toBeNull();
    await expect(handleJoinSession(anon("bob"), { requestId: rid(), code: s.joinCode, alias: "x".repeat(41) })).rejects.toMatchObject({ code: "INVALID_ARGUMENT" });
  });

  it("repetir requestId rehace el espejo RTDB", async () => {
    const { s } = await newSession();
    const req = rid();
    const j = await handleJoinSession(anon("alice"), { requestId: req, code: s.joinCode });
    await rtdb.ref(`liveSessions/${s.sessionId}/members/alice`).remove();
    expect(await handleJoinSession(anon("alice"), { requestId: req, code: s.joinCode })).toEqual(j);
    expect((await rtdb.ref(`liveSessions/${s.sessionId}/members/alice`).get()).val()).toBe(true);
  });

  it("código inválido, malformado, límite de intentos y caducado", async () => {
    const { s } = await newSession();
    await expect(handleJoinSession(anon("eve"), { requestId: rid(), code: "ZZZZZZ" })).rejects.toMatchObject({ code: "INVALID_CODE" });
    await expect(handleJoinSession(anon("eve"), { requestId: rid(), code: "abc" })).rejects.toMatchObject({ code: "INVALID_CODE" });
    for (let i = 2; i < 10; i++) await handleJoinSession(anon("eve"), { requestId: rid(), code: "ZZZZZZ" }).catch(() => {});
    await expect(handleJoinSession(anon("eve"), { requestId: rid(), code: s.joinCode })).rejects.toMatchObject({ code: "RATE_LIMITED" });
    await db.doc(`joinCodes/${hashJoinCode(s.joinCode)}`).update({ expiresAt: Timestamp.fromMillis(Date.now() - 1) });
    await expect(handleJoinSession(anon("carol"), { requestId: rid(), code: s.joinCode })).rejects.toMatchObject({ code: "INVALID_CODE" });
  });

  it("la ventana de fallos se reinicia al caducar", async () => {
    const { s } = await newSession();
    await db.doc("rateLimits/eve").set({ failures: 10, windowStartMs: Date.now() - 11 * 60_000 });
    await expect(handleJoinSession(anon("eve"), { requestId: rid(), code: s.joinCode })).resolves.toMatchObject({ role: "participant" });
  });

  it("SESSION_FULL con capacidad 2; miembros existentes siguen entrando", async () => {
    const { s } = await newSession();
    await handleJoinSession(anon("a"), { requestId: rid(), code: s.joinCode }, { capacity: 2 });
    await handleJoinSession(anon("b"), { requestId: rid(), code: s.joinCode }, { capacity: 2 });
    await expect(handleJoinSession(anon("c"), { requestId: rid(), code: s.joinCode }, { capacity: 2 })).rejects.toMatchObject({ code: "SESSION_FULL" });
    await expect(handleJoinSession(anon("a"), { requestId: rid(), code: s.joinCode }, { capacity: 2 })).resolves.toMatchObject({ role: "participant" });
  });

  it("sesión finalizada con código vivo → SESSION_ENDED", async () => {
    const { s } = await newSession();
    await db.doc(`sessions/${s.sessionId}`).update({ status: "ended" });
    await expect(handleJoinSession(anon("z"), { requestId: rid(), code: s.joinCode })).rejects.toMatchObject({ code: "SESSION_ENDED" });
  });

  it("repetir requestId tras finalizar falla y no escribe RTDB", async () => {
    const { s } = await newSession();
    const req = rid();
    await handleJoinSession(anon("alice"), { requestId: req, code: s.joinCode });
    await db.doc(`sessions/${s.sessionId}`).update({ status: "ended" });
    await rtdb.ref(`liveSessions/${s.sessionId}`).remove();
    await expect(handleJoinSession(anon("alice"), { requestId: req, code: s.joinCode })).rejects.toMatchObject({ code: "SESSION_ENDED" });
    expect((await rtdb.ref(`liveSessions/${s.sessionId}/members/alice`).get()).exists()).toBe(false);
  });

  it("ráfaga concurrente respeta el límite de fallos", async () => {
    await newSession();
    const res = await Promise.allSettled(
      Array.from({ length: 20 }, () => handleJoinSession(anon("eve"), { requestId: rid(), code: "ZZZZZZ" })),
    );
    const codes = res.map((r) => (r.status === "rejected" ? (r.reason as { code: string }).code : "OK"));
    expect(codes.filter((c) => c === "INVALID_CODE").length).toBeLessThanOrEqual(10);
    expect(codes.filter((c) => c === "RATE_LIMITED").length).toBeGreaterThanOrEqual(10);
  });

  it("quien entra después cae en el equipo más pequeño (Review Focus 3)", async () => {
    const { presentationId, versionId } = await importTeamsDemo(host, 3);
    const s = await handleCreateSession(host, { requestId: rid(), presentationId, versionId });
    expect((await db.doc(`sessions/${s.sessionId}/public/state`).get()).get("teams")).toBeNull();
    const join = (uid: string) => handleJoinSession(anon(uid), { requestId: rid(), code: s.joinCode });
    const teamOf = async (uid: string) => (await db.doc(`sessions/${s.sessionId}/members/${uid}`).get()).get("teamId");
    const sizes = async () => (await db.doc(`sessions/${s.sessionId}`).get()).get("teamSizes");

    // Antes de formar equipos nadie recibe equipo al entrar.
    for (const uid of ["a", "b", "c", "d"]) await join(uid);
    expect(await teamOf("a")).toBeUndefined();
    await handleFormTeams(host, { requestId: rid(), sessionId: s.sessionId, expectedRevision: 0 }, { rand: () => 0 });
    const before = await sizes();
    expect(Object.values(before).sort()).toEqual([1, 1, 2]);
    const smallest = ["t1", "t2", "t3"].find((t) => before[t] === 1)!;

    await join("e");
    expect(await teamOf("e")).toBe(smallest);
    expect(await sizes()).toEqual({ ...before, [smallest]: 2 });
    await join("f");
    const last = ["t1", "t2", "t3"].find((t) => before[t] === 1 && t !== smallest)!;
    expect(await teamOf("f")).toBe(last);
    expect(await sizes()).toEqual({ t1: 2, t2: 2, t3: 2 });
    // Empate: el primero en el orden de la presentación.
    await join("g");
    expect(await teamOf("g")).toBe("t1");
    expect(await sizes()).toEqual({ t1: 3, t2: 2, t3: 2 });

    // Un reingreso no cambia de equipo ni de tamaños.
    const aTeam = await teamOf("a");
    await join("a");
    expect(await teamOf("a")).toBe(aTeam);
    expect(await sizes()).toEqual({ t1: 3, t2: 2, t3: 2 });
    // La revisión del estado no cambia por entrar.
    expect((await db.doc(`sessions/${s.sessionId}`).get()).get("revision")).toBe(1);
  });

  it("con teamsFormed y sin teamSizes guardado, cuenta todo en 0", async () => {
    const { presentationId, versionId } = await importTeamsDemo(host, 2);
    const s = await handleCreateSession(host, { requestId: rid(), presentationId, versionId });
    await db.doc(`sessions/${s.sessionId}`).update({ teamsFormed: true });
    await handleJoinSession(anon("a"), { requestId: rid(), code: s.joinCode });
    expect((await db.doc(`sessions/${s.sessionId}/members/a`).get()).get("teamId")).toBe("t1");
    expect((await db.doc(`sessions/${s.sessionId}`).get()).get("teamSizes")).toEqual({ t1: 1, t2: 0 });
  });

  it("un requestId de otra operación se rechaza", async () => {
    const { presentationId, versionId } = await importDemo(host);
    const req = rid();
    await handleCreateSession(host, { requestId: req, presentationId, versionId });
    await expect(handleJoinSession(host, { requestId: req, code: "ZZZZZZ" })).rejects.toMatchObject({ code: "INVALID_ARGUMENT" });
  });
});

describe("createSession replay", () => {
  it("repetir tras finalizar no reescribe hostId", async () => {
    const { presentationId, versionId } = await importDemo(host);
    const req = rid();
    const a = await handleCreateSession(host, { requestId: req, presentationId, versionId });
    await db.doc(`sessions/${a.sessionId}`).update({ status: "ended" });
    await rtdb.ref(`liveSessions/${a.sessionId}`).remove();
    await expect(handleCreateSession(host, { requestId: req, presentationId, versionId })).rejects.toMatchObject({ code: "SESSION_ENDED" });
    expect((await rtdb.ref(`liveSessions/${a.sessionId}/hostId`).get()).exists()).toBe(false);
  });
});
