import { assertFails, assertSucceeds, type RulesTestEnvironment } from "@firebase/rules-unit-testing";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { readFileSync } from "node:fs";
import { createEnv } from "./setup";

let env: RulesTestEnvironment;

beforeAll(async () => {
  env = await createEnv();
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await db.doc("presentations/p1").set({ ownerId: "host", title: "P" });
    await db.doc("presentations/p1/versions/v1").set({ title: "V", slides: [{ id: "s", notes: "secreto" }] });
    await db.doc("sessions/s1").set({ hostId: "host", presentationId: "p1", joinCode: "ABC234" });
    await db.doc("sessions/s2").set({ hostId: "host", presentationId: "p1", joinCode: "DEF234", createdAt: new Date("2026-01-02T00:00:00Z") });
    await db.doc("sessions/s3").set({ hostId: "host", presentationId: "p1", joinCode: "GHJ234", createdAt: new Date("2026-01-03T00:00:00Z") });
    await db.doc("sessions/s4").set({ hostId: "other-host", presentationId: "p9", joinCode: "KLM234", createdAt: new Date("2026-01-04T00:00:00Z") });
    await db.doc("sessions/s1/public/state").set({ status: "live" });
    await db.doc("sessions/s1/members/alice").set({ alias: "A", role: "participant", teamId: "t1" });
    await db.doc("sessions/s1/members/bob").set({ alias: "B", role: "participant", teamId: "t2" });
    await db.doc("sessions/s1/responses/activity-02__alice").set({ activityId: "activity-02", uid: "alice", value: "a" });
    await db.doc("sessions/s1/responses/activity-02__bob").set({ activityId: "activity-02", uid: "bob", value: "b" });
  });
});

afterAll(async () => {
  await env.cleanup();
});

describe("dueño", () => {
  const host = () => env.authenticatedContext("host").firestore();
  test("lecturas permitidas", async () => {
    await assertSucceeds(host().doc("presentations/p1").get());
    await assertSucceeds(host().doc("presentations/p1/versions/v1").get());
    await assertSucceeds(host().doc("sessions/s1").get());
    await assertSucceeds(host().doc("sessions/s1/public/state").get());
    await assertSucceeds(host().doc("sessions/s1/members/alice").get());
    await assertSucceeds(host().collection("sessions/s1/members").get());
  });
  test("consulta de respuestas por actividad", async () => {
    await assertSucceeds(
      host().collection("sessions/s1/responses").where("activityId", "==", "activity-02").get(),
    );
  });
  test("lista sus presentaciones por ownerId", async () => {
    await assertSucceeds(host().collection("presentations").where("ownerId", "==", "host").get());
  });
  test("lista sus sesiones por hostId ordenadas por createdAt desc", async () => {
    const snap = await assertSucceeds(
      host().collection("sessions").where("hostId", "==", "host").orderBy("createdAt", "desc").get(),
    );
    expect(snap.docs.map((d) => d.id)).toEqual(["s3", "s2"]);
  });
  test("no lista sesiones ajenas", async () => {
    await assertFails(
      host().collection("sessions").where("hostId", "==", "other-host").orderBy("createdAt", "desc").get(),
    );
  });
  test("no lista presentaciones ajenas", async () => {
    await assertFails(host().collection("presentations").where("ownerId", "==", "other").get());
  });
});

describe("sesión inexistente", () => {
  test("cualquier autenticado puede hacer get (para distinguir «ya no existe»); sin sesión no", async () => {
    await assertSucceeds(env.authenticatedContext("host").firestore().doc("sessions/borrada").get());
    await assertSucceeds(env.authenticatedContext("other-host").firestore().doc("sessions/borrada").get());
    await assertFails(env.unauthenticatedContext().firestore().doc("sessions/borrada").get());
    await assertFails(env.authenticatedContext("other-host").firestore().doc("sessions/s1").get());
    await assertFails(env.authenticatedContext("other-host").firestore().doc("sessions/borrada/public/state").get());
  });
});

describe("autenticado que no es dueño", () => {
  const other = () => env.authenticatedContext("other-host").firestore();
  test("lecturas denegadas", async () => {
    await assertFails(other().doc("presentations/p1").get());
    await assertFails(other().doc("sessions/s1").get());
    await assertFails(other().doc("presentations/p1/versions/v1").get());
  });
  test("no lista las sesiones de otro dueño", async () => {
    await assertFails(
      other().collection("sessions").where("hostId", "==", "host").orderBy("createdAt", "desc").get(),
    );
  });
});

describe("miembro alice", () => {
  const alice = () => env.authenticatedContext("alice").firestore();
  test("lecturas permitidas", async () => {
    await assertSucceeds(alice().doc("sessions/s1/public/state").get());
    await assertSucceeds(alice().doc("sessions/s1/members/alice").get());
    await assertSucceeds(alice().doc("sessions/s1/responses/activity-02__alice").get());
    await assertSucceeds(alice().doc("sessions/s1/responses/activity-04__alice").get());
  });
  test("lee su equipo en su propio documento de miembro, no el de otro", async () => {
    const own = await assertSucceeds(alice().doc("sessions/s1/members/alice").get());
    expect(own.get("teamId")).toBe("t1");
    await assertFails(alice().doc("sessions/s1/members/bob").get());
  });
  test("lecturas denegadas", async () => {
    await assertFails(alice().doc("sessions/s1").get());
    await assertFails(alice().collection("sessions").where("hostId", "==", "host").orderBy("createdAt", "desc").get());
    await assertFails(alice().collection("sessions").get());
    await assertFails(alice().doc("presentations/p1/versions/v1").get());
    await assertFails(alice().doc("sessions/s1/members/bob").get());
    await assertFails(alice().doc("sessions/s1/responses/activity-02__bob").get());
    await assertFails(alice().collection("sessions/s1/responses").get());
    await assertFails(alice().collection("sessions/s1/members").get());
  });
});

describe("no miembros", () => {
  test("eve autenticada no lee public/state", async () => {
    await assertFails(env.authenticatedContext("eve").firestore().doc("sessions/s1/public/state").get());
  });
  test("sin auth no lee public/state", async () => {
    await assertFails(env.unauthenticatedContext().firestore().doc("sessions/s1/public/state").get());
  });
});

describe("escrituras de cliente", () => {
  for (const uid of ["host", "alice"]) {
    test(`${uid} no puede escribir`, async () => {
      const db = env.authenticatedContext(uid).firestore();
      await assertFails(db.doc("sessions/s1").set({ hostId: uid }));
      await assertFails(db.doc("sessions/s1/public/state").set({ status: "x" }));
      await assertFails(db.doc("sessions/s1/responses/activity-02__alice").set({ value: "z" }));
      await assertFails(db.doc("sessions/s1/members/alice").set({ alias: "z" }));
      await assertFails(db.doc("presentations/p2").set({ ownerId: uid }));
      await assertFails(db.doc("joinCodes/x").set({ sessionId: "s1" }));
      await assertFails(db.doc("receipts/x").set({ ok: true }));
    });
  }
});

describe("índices", () => {
  test("sessions (hostId ASC, createdAt DESC) está declarado", () => {
    const cfg = JSON.parse(readFileSync("firestore.indexes.json", "utf8"));
    expect(cfg.indexes).toContainEqual({
      collectionGroup: "sessions",
      queryScope: "COLLECTION",
      fields: [
        { fieldPath: "hostId", order: "ASCENDING" },
        { fieldPath: "createdAt", order: "DESCENDING" },
      ],
    });
  });
});
