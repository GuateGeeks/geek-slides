import { assertFails, assertSucceeds, type RulesTestEnvironment } from "@firebase/rules-unit-testing";
import { ref, get, set, serverTimestamp } from "firebase/database";
import { afterAll, beforeAll, describe, test } from "vitest";
import { createEnv } from "./setup";

let env: RulesTestEnvironment;

beforeAll(async () => {
  env = await createEnv();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.database();
    await set(ref(db, "liveSessions/s1/hostId"), "host");
    await set(ref(db, "liveSessions/s1/members/alice"), true);
  });
});

afterAll(async () => {
  await env.cleanup();
});

const dbOf = (uid: string) => env.authenticatedContext(uid).database();

describe("presencia", () => {
  test("host lee presence", async () => {
    await assertSucceeds(get(ref(dbOf("host"), "liveSessions/s1/presence")));
  });
  test("alice no lee presence", async () => {
    await assertFails(get(ref(dbOf("alice"), "liveSessions/s1/presence")));
  });
  test("alice escribe su presencia con timestamp de servidor", async () => {
    await assertSucceeds(
      set(ref(dbOf("alice"), "liveSessions/s1/presence/alice/c1"), { connectedAt: serverTimestamp() }),
    );
  });
  test("escrituras inválidas", async () => {
    const a = dbOf("alice");
    await assertFails(set(ref(a, "liveSessions/s1/presence/bob/c1"), { connectedAt: 1 }));
    await assertFails(set(ref(dbOf("eve"), "liveSessions/s1/presence/eve/c1"), { connectedAt: 1 }));
    await assertFails(set(ref(a, "liveSessions/s1/presence/alice/c1"), { connectedAt: "x" }));
    await assertFails(set(ref(a, "liveSessions/s1/presence/alice/c1"), { connectedAt: 1, extra: 1 }));
  });
  test("alice no escribe members ni hostId", async () => {
    const a = dbOf("alice");
    await assertFails(set(ref(a, "liveSessions/s1/members/alice"), true));
    await assertFails(set(ref(a, "liveSessions/s1/hostId"), "alice"));
  });
  test("nadie lee members del padre", async () => {
    await assertFails(get(ref(dbOf("host"), "liveSessions/s1/members")));
    await assertFails(get(ref(dbOf("alice"), "liveSessions/s1/members")));
  });
  test("cada uno puede leer su propio nodo de members", async () => {
    await assertSucceeds(get(ref(dbOf("alice"), "liveSessions/s1/members/alice")));
    await assertFails(get(ref(dbOf("alice"), "liveSessions/s1/members/bob")));
  });
});
