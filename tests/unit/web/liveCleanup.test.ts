import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Qué hace cada borrado, en orden (después, «ok»). La promesa no pasa por `vi.fn`: el espía la
 * observaría y un rechazo sin manejar no se vería.
 */
type Outcome = "ok" | "reject" | "throw" | "never";
const sdk = vi.hoisted(() => ({ queue: [] as Outcome[], denied: new Error("PERMISSION_DENIED") }));
const remove = vi.hoisted(() => vi.fn((..._a: unknown[]): void => undefined));
vi.mock("firebase/database", () => ({
  ref: (_db: unknown, path: string) => ({ path }),
  remove: (...a: unknown[]): Promise<void> => {
    remove(...a);
    const outcome = sdk.queue.shift() ?? "ok";
    if (outcome === "throw") throw sdk.denied;
    if (outcome === "never") return new Promise<void>(() => undefined);
    return outcome === "reject" ? Promise.reject(sdk.denied) : Promise.resolve();
  },
}));
vi.mock("../../../src/lib/firebase", () => ({ rtdb: {} }));

import { clearLiveNodes, clearQuickStatus } from "../../../src/features/presenter/liveCleanup";

const paths = () => remove.mock.calls.map(([r]) => (r as { path: string }).path);

beforeEach(() => {
  remove.mockClear();
  sdk.queue = [];
});

describe("liveCleanup", () => {
  it("clearQuickStatus borra liveSessions/S/status y propaga el rechazo", async () => {
    await expect(clearQuickStatus("S")).resolves.toBeUndefined();
    expect(paths()).toEqual(["liveSessions/S/status"]);

    sdk.queue = ["reject"];
    await expect(clearQuickStatus("S")).rejects.toBe(sdk.denied);
    // También si el SDK lanza en el acto: quien llama siempre recibe una promesa rechazada.
    sdk.queue = ["throw"];
    let pending: Promise<void> | undefined;
    expect(() => (pending = clearQuickStatus("S"))).not.toThrow();
    await expect(pending).rejects.toBe(sdk.denied);
    expect(paths()).toEqual(["liveSessions/S/status", "liveSessions/S/status", "liveSessions/S/status"]);
  });

  it("clearLiveNodes borra status, reactions y claps, no espera y traga los fallos", async () => {
    const unhandled = vi.fn();
    process.on("unhandledRejection", unhandled);
    try {
      // Ningún borrado termina todavía: la función vuelve igual, sin promesa.
      sdk.queue = ["never", "never", "never"];
      expect(clearLiveNodes("S")).toBeUndefined();
      expect(paths().sort()).toEqual(["liveSessions/S/claps", "liveSessions/S/reactions", "liveSessions/S/status"]);

      // Uno rechaza, otro lanza y otro rechaza: los tres se intentan y nada sale de la función.
      remove.mockClear();
      sdk.queue = ["reject", "throw", "reject"];
      expect(() => clearLiveNodes("S2")).not.toThrow();
      expect(paths().sort()).toEqual(["liveSessions/S2/claps", "liveSessions/S2/reactions", "liveSessions/S2/status"]);
      await new Promise((resolve) => setTimeout(resolve, 10));
      expect(unhandled).not.toHaveBeenCalled();
    } finally {
      process.off("unhandledRejection", unhandled);
    }
  });
});
