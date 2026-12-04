import { beforeEach, describe, expect, it } from "vitest";
import { db, Timestamp } from "../../functions/src/lib/admin";
import { handleControlSession } from "../../functions/src/sessions/controlSession";
import { handleCreateSession } from "../../functions/src/sessions/createSession";
import { handleFormTeams, formTeamsSchema } from "../../functions/src/sessions/formTeams";
import { handleJoinSession } from "../../functions/src/sessions/joinSession";
import { anon, clearEmulators, host, importDemo, importTeamsDemo, rid } from "./helpers";
import type { CallContext } from "../../functions/src/lib/callable";

beforeEach(clearEmulators);

const TEAM_IDS = ["t1", "t2", "t3", "t4", "t5", "t6", "t7", "t8"];

function seeded(seed: number): () => number {
  let x = seed >>> 0;
  return () => {
    x = (Math.imul(x, 1664525) + 1013904223) >>> 0;
    return x / 2 ** 32;
  };
}

async function teamSession(members: number, teams = 8) {
  const { presentationId, versionId } = await importTeamsDemo(host, teams);
  const s = await handleCreateSession(host, { requestId: rid(), presentationId, versionId });
  const uids = Array.from({ length: members }, (_, i) => `m${String(i).padStart(2, "0")}`);
  for (const uid of uids) await handleJoinSession(anon(uid), { requestId: rid(), code: s.joinCode });
  return { sessionId: s.sessionId, joinCode: s.joinCode, uids };
}

const form = (
  sessionId: string,
  expectedRevision: number,
  extra: { requestId?: string; reshuffle?: boolean; ctx?: CallContext; seed?: number } = {},
) =>
  handleFormTeams(
    extra.ctx ?? host,
    { requestId: extra.requestId ?? rid(), sessionId, expectedRevision, ...(extra.reshuffle !== undefined ? { reshuffle: extra.reshuffle } : {}) },
    { rand: seeded(extra.seed ?? 1) },
  );

async function assignment(sessionId: string): Promise<Record<string, string | undefined>> {
  const snap = await db.collection(`sessions/${sessionId}/members`).get();
  return Object.fromEntries(snap.docs.map((d) => [d.id, d.get("teamId") as string | undefined]));
}

const sessionDoc = async (sid: string) => (await db.doc(`sessions/${sid}`).get()).data()!;
const publicDoc = async (sid: string) => (await db.doc(`sessions/${sid}/public/state`).get()).data()!;

describe("formTeams", () => {
  it("formTeams asigna a todos, publica teams y es idempotente con el mismo requestId", async () => {
    const { sessionId, uids } = await teamSession(16);
    expect((await publicDoc(sessionId)).teams).toBeNull();

    const requestId = rid();
    const out = await form(sessionId, 0, { requestId });
    const even = Object.fromEntries(TEAM_IDS.map((t) => [t, 2]));
    expect(out.revision).toBe(1);
    expect(out.teamSizes).toEqual(even);

    const assigned = await assignment(sessionId);
    expect(Object.keys(assigned).sort()).toEqual(uids);
    for (const uid of uids) expect(TEAM_IDS).toContain(assigned[uid]);

    expect(await sessionDoc(sessionId)).toMatchObject({ teamsFormed: true, teamSizes: even, revision: 1 });
    const pub = await publicDoc(sessionId);
    expect(pub).toEqual(out.publicState);
    expect(pub.revision).toBe(1);
    expect(pub.teams).toEqual(TEAM_IDS.map((id, i) => ({ id, name: `Equipo ${i + 1}`, mission: `Misión ${i + 1}` })));
    expect(JSON.stringify(pub)).not.toContain("teamSizes");

    // Mismo requestId: mismo resultado, sin volver a escribir.
    const again = await handleFormTeams(host, { requestId, sessionId, expectedRevision: 0 }, { rand: seeded(999) });
    expect(again).toEqual(out);
    expect((await sessionDoc(sessionId)).revision).toBe(1);
    expect(await assignment(sessionId)).toEqual(assigned);

    // Un requestId de otra operación se rechaza.
    const ctlReq = rid();
    await handleControlSession(host, { requestId: ctlReq, sessionId, expectedRevision: 1, command: "start" } as never);
    await expect(form(sessionId, 2, { requestId: ctlReq })).rejects.toMatchObject({ code: "INVALID_ARGUMENT" });
  });

  it("reshuffle redistribuye; sin reshuffle no mueve a nadie", async () => {
    const { sessionId, uids } = await teamSession(16);
    await form(sessionId, 0, { seed: 1 });
    const first = await assignment(sessionId);

    // Una respuesta ya enviada conserva su teamId aunque se reparta de nuevo.
    const now = Timestamp.now();
    await db.doc(`sessions/${sessionId}/responses/activity-02__${uids[0]}`).set({
      activityId: "activity-02", uid: uids[0], value: { optionIds: ["a"] }, teamId: first[uids[0]!], requestId: rid(), createdAt: now, updatedAt: now,
    });
    // Un miembro sin equipo (p. ej. escrito antes de formarlos) se coloca en el más pequeño.
    await db.doc(`sessions/${sessionId}/members/zz`).set({ alias: null, admittedAt: now, role: "participant" });

    const keep = await form(sessionId, 1, { seed: 2 });
    const second = await assignment(sessionId);
    expect(second).toMatchObject(first);
    expect(second.zz).toBe("t1");
    expect(keep.revision).toBe(2);
    expect(keep.teamSizes).toEqual({ ...Object.fromEntries(TEAM_IDS.map((t) => [t, 2])), t1: 3 });

    const shuffled = await form(sessionId, 2, { reshuffle: true, seed: 7 });
    const third = await assignment(sessionId);
    expect(Object.keys(third)).toHaveLength(17);
    expect(uids.some((uid) => third[uid] !== first[uid])).toBe(true);
    const sizes = Object.values(shuffled.teamSizes);
    expect(Math.max(...sizes) - Math.min(...sizes)).toBe(1);
    expect(sizes.reduce((a, b) => a + b, 0)).toBe(17);
    expect((await sessionDoc(sessionId)).teamSizes).toEqual(shuffled.teamSizes);
    expect((await db.doc(`sessions/${sessionId}/responses/activity-02__${uids[0]}`).get()).get("teamId")).toBe(first[uids[0]!]);
  });

  it("presentación sin equipos → INVALID_ARGUMENT; no dueño → FORBIDDEN", async () => {
    const { presentationId, versionId } = await importDemo(host);
    const plain = await handleCreateSession(host, { requestId: rid(), presentationId, versionId });
    await expect(form(plain.sessionId, 0)).rejects.toMatchObject({
      code: "INVALID_ARGUMENT",
      message: "Esta presentación no define equipos.",
    });

    const { sessionId } = await teamSession(2);
    await expect(form(sessionId, 0, { ctx: anon("m00") })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(form(sessionId, 0, { ctx: anon("zed") })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(form("noexiste", 0)).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect((await sessionDoc(sessionId)).teamsFormed).toBe(false);
  });

  it("revisión vieja → REVISION_CONFLICT; sesión finalizada → SESSION_ENDED", async () => {
    const { sessionId } = await teamSession(2);
    await expect(form(sessionId, 3)).rejects.toMatchObject({ code: "REVISION_CONFLICT", details: { currentRevision: 0 } });
    await handleControlSession(host, { requestId: rid(), sessionId, expectedRevision: 0, command: "end" } as never);
    await expect(form(sessionId, 1)).rejects.toMatchObject({ code: "SESSION_ENDED" });
    expect(await assignment(sessionId)).toEqual({ m00: undefined, m01: undefined });
  });

  it("sin miembros forma equipos vacíos", async () => {
    const { sessionId } = await teamSession(0, 3);
    const out = await form(sessionId, 0);
    expect(out.teamSizes).toEqual({ t1: 0, t2: 0, t3: 0 });
    expect(out.publicState.teams).toHaveLength(3);
    expect(await sessionDoc(sessionId)).toMatchObject({ teamsFormed: true, teamSizes: { t1: 0, t2: 0, t3: 0 } });
  });

  it("en vivo conserva los resultados publicados y controlSession mantiene teams", async () => {
    const { sessionId } = await teamSession(3, 3);
    const ctl = (cmd: Record<string, unknown>, rev: number) =>
      handleControlSession(host, { requestId: rid(), sessionId, expectedRevision: rev, ...cmd } as never);
    await ctl({ command: "start" }, 0);
    await ctl({ command: "navigate", targetSlideId: "slide-02" }, 1);
    const pub = await ctl({ command: "publishResults" }, 2);
    expect(pub.publicState.results).not.toBeNull();
    expect(pub.publicState.teams).toBeNull();

    const out = await form(sessionId, 3);
    expect(out.publicState).toMatchObject({ status: "live", activityId: "activity-02", resultsVisible: true, revision: 4 });
    expect(out.publicState.results).toEqual(pub.publicState.results);

    const next = await ctl({ command: "navigate", targetSlideId: "slide-03" }, 4);
    expect(next.publicState.teams?.map((t) => t.id)).toEqual(["t1", "t2", "t3"]);
  });

  it("conserva cheer, effect y reactionsEnabled", async () => {
    const { sessionId } = await teamSession(3, 3);
    let rev = 0;
    const ctl = async (cmd: Record<string, unknown>) => {
      const r = await handleControlSession(host, { requestId: rid(), sessionId, expectedRevision: rev, ...cmd } as never);
      rev = r.revision;
      return r;
    };
    await ctl({ command: "start" });
    await ctl({ command: "setReactions", enabled: false });
    await ctl({ command: "celebrate" });
    const before = (await ctl({ command: "startCheer", seconds: 30 })).publicState;
    expect(before).toMatchObject({ reactionsEnabled: false, cheer: { totalSec: 30 }, effect: { kind: "confetti" } });

    const out = await form(sessionId, rev);
    expect(out.publicState).toMatchObject({ revision: rev + 1, teams: expect.any(Array) });
    expect(out.publicState.reactionsEnabled).toBe(false);
    expect(out.publicState.cheer).toEqual(before.cheer);
    expect(out.publicState.effect).toEqual(before.effect);
    expect(await publicDoc(sessionId)).toEqual(out.publicState);
    expect(await sessionDoc(sessionId)).toMatchObject({ reactionsEnabled: false, cheer: before.cheer, effect: before.effect });
  });

  it("formTeamsSchema valida la entrada", () => {
    const base = { requestId: rid(), sessionId: "s1", expectedRevision: 0 };
    expect(formTeamsSchema.safeParse(base).success).toBe(true);
    expect(formTeamsSchema.safeParse({ ...base, reshuffle: true }).success).toBe(true);
    expect(formTeamsSchema.safeParse({ ...base, expectedRevision: -1 }).success).toBe(false);
    expect(formTeamsSchema.safeParse({ ...base, expectedRevision: 1.5 }).success).toBe(false);
    expect(formTeamsSchema.safeParse({ ...base, reshuffle: "sí" }).success).toBe(false);
  });
});
