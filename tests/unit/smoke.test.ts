import { SHARED_READY } from "@geek-slides/shared";
import { expect, test } from "vitest";

test("el paquete compartido es importable", () => {
  expect(SHARED_READY).toBe(true);
});
