import { assertFails, assertSucceeds, type RulesTestEnvironment } from "@firebase/rules-unit-testing";
import { afterAll, beforeAll, describe, test } from "vitest";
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
    await db.doc("sessions/s1/public/state").set({ status: "live" });
    await db.doc("sessions/s1/members/alice").set({ alias: "A", role: "participant" });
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
  test("no lista presentaciones ajenas", async () => {
    await assertFails(host().collection("presentations").where("ownerId", "==", "other").get());
  });
});

describe("autenticado que no es dueño", () => {
  const other = () => env.authenticatedContext("other-host").firestore();
  test("lecturas denegadas", async () => {
    await assertFails(other().doc("presentations/p1").get());
    await assertFails(other().doc("sessions/s1").get());
    await assertFails(other().doc("presentations/p1/versions/v1").get());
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
  test("lecturas denegadas", async () => {
    await assertFails(alice().doc("sessions/s1").get());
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
