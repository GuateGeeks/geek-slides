import { afterEach, describe, expect, it, vi } from "vitest";
import { newRequestId } from "../../../src/lib/requestId";

afterEach(() => vi.unstubAllGlobals());

describe("newRequestId", () => {
  it("genera 32 hex válidos y distintos", () => {
    const a = newRequestId();
    expect(a).toMatch(/^[0-9a-f]{32}$/);
    expect(a).toMatch(/^[A-Za-z0-9_-]{8,64}$/);
    expect(newRequestId()).not.toBe(a);
  });
  it("funciona sin crypto.randomUUID (origen http en la LAN)", () => {
    vi.stubGlobal("crypto", { getRandomValues: globalThis.crypto.getRandomValues.bind(globalThis.crypto) });
    expect((globalThis.crypto as { randomUUID?: unknown }).randomUUID).toBeUndefined();
    expect(newRequestId()).toMatch(/^[0-9a-f]{32}$/);
  });
});
