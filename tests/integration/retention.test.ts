import { beforeEach, describe, expect, it, vi } from "vitest";
import { Timestamp, db, rtdb } from "../../functions/src/lib/admin";
import { handleControlSession } from "../../functions/src/sessions/controlSession";
import { handleDeleteSession } from "../../functions/src/retention/deleteSession";
import { deleteSessionData, RETENTION_MS } from "../../functions/src/retention/deleteSessionData";
import { runRetentionCleanup } from "../../functions/src/retention/retentionCleanup";
import { globalReceiptRef } from "../../functions/src/lib/receipts";
import { JOIN_FAILURE_WINDOW_MS } from "../../functions/src/sessions/sessionStore";
import { anon, clearEmulators, host, rid, startedSession } from "./helpers";

beforeEach(clearEmulators);

// sesión + 2 miembros + 1 respuesta + 2 recibos (x__y y el de «end») + public/state
const SESSION_DOCS = 7;
const DAY = 24 * 3600_000;

async function endedSession() {
  const s = await startedSession();
  const sid = s.sessionId;
  const now = Timestamp.now();
  await db.doc(`sessions/${sid}/responses/activity-01__alice`).set({ uid: "alice", value: {}, createdAt: now, updatedAt: now });
  await db.doc(`sessions/${sid}/receipts/x__y`).set({ op: "submitResponse", createdAt: now });
  await rtdb.ref(`liveSessions/${sid}/presence/alice`).set(true);
  // Rutas en vivo de la Entrega 4: un nodo por persona, solo enteros y cadenas fijas.
  await rtdb.ref(`liveSessions/${sid}/reactions/alice`).set({ e: 2, at: 1_000 });
  await rtdb.ref(`liveSessions/${sid}/status/alice`).set({ s: "perdido", h: 1, v: 0, at: 1_000 });
  await rtdb.ref(`liveSessions/${sid}/claps/alice`).set({ c: 3, n: 4, at: 1_000 });
  const doc = (await db.doc(`sessions/${sid}`).get()).data()!;
  await handleControlSession(host, { requestId: rid(), sessionId: sid, expectedRevision: doc.revision, command: "end" } as never);
  return { ...s, hash: doc.joinCodeHash as string };
}

describe("deleteSession", () => {
  it("borra todo, es idempotente por requestId y deleteSessionData se puede repetir", async () => {
    const { sessionId, hash } = await endedSession();
    await db.doc(`joinCodes/${hash}`).set({ sessionId, expiresAt: Timestamp.now() });
    const requestId = rid();
    const r = await handleDeleteSession(host, { requestId, sessionId });
    expect(r.deleted).toBe(true);
    expect(r.counts.sessionDocs).toBe(SESSION_DOCS);
    expect(r.counts.joinCode).toBe(true);
    expect(r.counts.rtdb).toBe(true);
    expect((await db.doc(`sessions/${sessionId}`).get()).exists).toBe(false);
    for (const c of ["members", "responses", "receipts", "public"]) {
      expect((await db.collection(`sessions/${sessionId}/${c}`).get()).empty).toBe(true);
    }
    expect((await rtdb.ref(`liveSessions/${sessionId}`).get()).val()).toBeNull();
    expect((await db.doc(`joinCodes/${hash}`).get()).exists).toBe(false);

    expect(await handleDeleteSession(host, { requestId, sessionId })).toEqual(r);
    const again = await deleteSessionData(sessionId);
    expect(again).toEqual({ sessionDocs: 0, rtdb: false, joinCode: false });
  });

  it("borra reactions, status y claps con el resto de liveSessions", async () => {
    const { sessionId } = await endedSession();
    const live = rtdb.ref(`liveSessions/${sessionId}`);
    expect(Object.keys((await live.get()).val()).sort()).toEqual(["claps", "hostId", "members", "presence", "reactions", "status"]);
    const r = await handleDeleteSession(host, { requestId: rid(), sessionId });
    expect(r.counts.rtdb).toBe(true);
    expect((await live.get()).exists()).toBe(false);
    for (const path of ["reactions/alice", "status/alice", "claps/alice"]) {
      expect((await live.child(path).get()).val()).toBeNull();
    }
  });

  it("decide `rtdb` leyendo solo hostId, y aun sin él borra el subárbol entero", async () => {
    const { sessionId } = await endedSession();
    const live = rtdb.ref(`liveSessions/${sessionId}`);
    await live.child("hostId").remove();
    expect((await live.get()).exists()).toBe(true);
    const counts = await deleteSessionData(sessionId);
    expect(counts.rtdb).toBe(false);
    expect((await live.get()).exists()).toBe(false);
  });

  it("rechaza sesión en vivo, participante y sesión inexistente", async () => {
    const { sessionId } = await startedSession();
    await expect(handleDeleteSession(host, { requestId: rid(), sessionId })).rejects.toMatchObject({
      code: "INVALID_ARGUMENT",
      message: "Finaliza la sesión antes de borrarla.",
    });
    await expect(handleDeleteSession(anon("alice"), { requestId: rid(), sessionId })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(handleDeleteSession(host, { requestId: rid(), sessionId: "nope" })).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("rechaza requestId usado en otra operación", async () => {
    const { sessionId } = await endedSession();
    const requestId = rid();
    await globalReceiptRef("host", requestId).set({ op: "importPresentation", result: {}, createdAt: Timestamp.now() });
    await expect(handleDeleteSession(host, { requestId, sessionId })).rejects.toMatchObject({ code: "INVALID_ARGUMENT" });
  });

  it("rechaza reutilizar un requestId con otra sesión", async () => {
    const a = await endedSession();
    const b = await endedSession();
    const requestId = rid();
    await handleDeleteSession(host, { requestId, sessionId: a.sessionId });
    await expect(handleDeleteSession(host, { requestId, sessionId: b.sessionId })).rejects.toMatchObject({ code: "INVALID_ARGUMENT" });
    expect((await db.doc(`sessions/${b.sessionId}`).get()).exists).toBe(true);
  });

  it("tras un fallo parcial, el reintento completa el borrado", async () => {
    const { sessionId, hash } = await endedSession();
    await db.doc(`joinCodes/${hash}`).set({ sessionId, expiresAt: Timestamp.now() });
    const spy = vi.spyOn(db, "recursiveDelete").mockRejectedValueOnce(new Error("boom"));
    await expect(deleteSessionData(sessionId)).rejects.toThrow("boom");
    spy.mockRestore();
    expect((await db.doc(`sessions/${sessionId}`).get()).exists).toBe(true);
    expect((await rtdb.ref(`liveSessions/${sessionId}`).get()).val()).toBeNull();
    const r = await handleDeleteSession(host, { requestId: rid(), sessionId });
    expect(r.deleted).toBe(true);
    expect((await db.doc(`sessions/${sessionId}`).get()).exists).toBe(false);
  });

  it("no borra un joinCode que apunta a otra sesión", async () => {
    const { sessionId, hash } = await endedSession();
    await db.doc(`joinCodes/${hash}`).set({ sessionId: "otra", expiresAt: Timestamp.now() });
    const r = await handleDeleteSession(host, { requestId: rid(), sessionId });
    expect(r.counts.joinCode).toBe(false);
    expect((await db.doc(`joinCodes/${hash}`).get()).exists).toBe(true);
  });
});

describe("runRetentionCleanup", () => {
  it("borra lo vencido y conserva lo reciente", async () => {
    const nowMs = Date.now();
    const old = await endedSession();
    const fresh = await endedSession();
    await db.doc(`sessions/${old.sessionId}`).update({ updatedAt: Timestamp.fromMillis(nowMs - 31 * DAY) });
    await db.doc(`sessions/${fresh.sessionId}`).update({ updatedAt: Timestamp.fromMillis(nowMs - 29 * DAY) });
    await db.doc("receipts/a__old").set({ op: "x", result: {}, createdAt: Timestamp.fromMillis(nowMs - RETENTION_MS - 1000) });
    await db.doc("receipts/a__new").set({ op: "x", result: {}, createdAt: Timestamp.fromMillis(nowMs - DAY) });
    await db.doc("rateLimits/u1").set({ failures: 3, windowStartMs: nowMs - JOIN_FAILURE_WINDOW_MS - 1 });
    await db.doc("rateLimits/u2").set({ failures: 3, windowStartMs: nowMs - 1000 });

    const r = await runRetentionCleanup(nowMs);
    expect(r).toEqual({ sessions: 1, receipts: 1, rateLimits: 1 });
    expect((await db.doc(`sessions/${old.sessionId}`).get()).exists).toBe(false);
    expect((await rtdb.ref(`liveSessions/${old.sessionId}`).get()).val()).toBeNull();
    expect((await db.doc(`sessions/${fresh.sessionId}`).get()).exists).toBe(true);
    expect((await db.doc("receipts/a__old").get()).exists).toBe(false);
    expect((await db.doc("receipts/a__new").get()).exists).toBe(true);
    expect((await db.doc("rateLimits/u1").get()).exists).toBe(false);
    expect((await db.doc("rateLimits/u2").get()).exists).toBe(true);
  });

  it("procesa más de un lote de 50", async () => {
    const nowMs = Date.now();
    for (let i = 0; i < 120; i++) {
      await db.doc(`receipts/b__${i}`).set({ op: "x", result: {}, createdAt: Timestamp.fromMillis(nowMs - 40 * DAY) });
    }
    expect((await runRetentionCleanup(nowMs)).receipts).toBe(120);
  });

  it("una sesión que falla no aborta la corrida ni la deja en bucle", async () => {
    const nowMs = Date.now();
    const bad = await endedSession();
    const good = await endedSession();
    for (const x of [bad, good]) await db.doc(`sessions/${x.sessionId}`).update({ updatedAt: Timestamp.fromMillis(nowMs - 31 * DAY) });
    const real = db.recursiveDelete.bind(db);
    const spy = vi.spyOn(db, "recursiveDelete").mockImplementation((ref, writer) => {
      if ((ref as { id: string }).id === bad.sessionId) return Promise.reject(Object.assign(new Error("boom"), { code: "unavailable" }));
      return real(ref, writer);
    });
    const r = await runRetentionCleanup(nowMs);
    spy.mockRestore();
    expect(r.sessions).toBe(1);
    expect((await db.doc(`sessions/${good.sessionId}`).get()).exists).toBe(false);
    expect((await db.doc(`sessions/${bad.sessionId}`).get()).exists).toBe(true);
  });

  it("con más de un lote de sesiones y una fallida, borra el resto", async () => {
    const nowMs = Date.now();
    const old = Timestamp.fromMillis(nowMs - 31 * DAY);
    const ids = Array.from({ length: 52 }, (_, i) => `ret${String(i).padStart(2, "0")}`);
    for (const id of ids) await db.doc(`sessions/${id}`).set({ hostId: "host", updatedAt: old });
    const real = db.recursiveDelete.bind(db);
    const spy = vi.spyOn(db, "recursiveDelete").mockImplementation((ref, writer) =>
      (ref as { id: string }).id === "ret00" ? Promise.reject(new Error("boom")) : real(ref, writer),
    );
    const r = await runRetentionCleanup(nowMs);
    spy.mockRestore();
    expect(r.sessions).toBe(51);
    expect((await db.doc("sessions/ret00").get()).exists).toBe(true);
    expect((await db.doc("sessions/ret51").get()).exists).toBe(false);
  });
});
