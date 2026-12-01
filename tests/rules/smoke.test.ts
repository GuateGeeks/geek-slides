import { readFileSync } from "node:fs";
import {
  assertFails,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import { afterAll, beforeAll, test } from "vitest";

let env: RulesTestEnvironment;

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: "demo-geek-slides",
    firestore: { rules: readFileSync("firestore.rules", "utf8") },
    database: { rules: readFileSync("database.rules.json", "utf8") },
  });
});

afterAll(async () => {
  await env.cleanup();
});

test("un usuario autenticado no puede leer sessions/x", async () => {
  const db = env.authenticatedContext("u1").firestore();
  await assertFails(db.doc("sessions/x").get());
});
