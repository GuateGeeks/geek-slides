import { assertFails, type RulesTestEnvironment } from "@firebase/rules-unit-testing";
import { ref, getBytes, uploadBytes } from "firebase/storage";
import { afterAll, beforeAll, test } from "vitest";
import { createEnv } from "./setup";

let env: RulesTestEnvironment;

beforeAll(async () => {
  env = await createEnv();
});

afterAll(async () => {
  await env.cleanup();
});

test("lectura y escritura denegadas en cualquier ruta", async () => {
  for (const ctx of [env.authenticatedContext("host"), env.unauthenticatedContext()]) {
    const r = ref(ctx.storage(), "any/path.txt");
    await assertFails(getBytes(r));
    await assertFails(uploadBytes(r, new Uint8Array([1, 2, 3])));
  }
});
