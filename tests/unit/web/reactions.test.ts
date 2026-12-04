import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const clock = vi.hoisted(() => ({ connected: true }));
const startServerClock = vi.hoisted(() => vi.fn());
/** Qué hace la siguiente escritura. La promesa no pasa por `vi.fn`: el espía la observaría y un rechazo sin manejar no se vería. */
const sdk = vi.hoisted(() => ({ next: "ok" as "ok" | "reject" | "throw" }));
const set = vi.hoisted(() => vi.fn((..._a: unknown[]): void => undefined));
vi.mock("firebase/database", () => ({
  ref: (_db: unknown, path: string) => ({ path }),
  serverTimestamp: () => "TS",
  set: (...a: unknown[]): Promise<void> => {
    set(...a);
    const outcome = sdk.next;
    sdk.next = "ok";
    if (outcome === "throw") throw new Error("boom");
    return outcome === "reject" ? Promise.reject(new Error("PERMISSION_DENIED")) : Promise.resolve();
  },
  onValue: () => () => undefined,
}));
vi.mock("../../../src/lib/firebase", () => ({ rtdb: {} }));
vi.mock("../../../src/lib/serverClock", () => ({
  startServerClock: () => startServerClock(),
  serverNow: () => Date.now(),
  isServerClockSettled: () => true,
  isRealtimeConnected: () => clock.connected,
}));

import { createReactionSender } from "../../../src/features/participant/reactions";
import { createQuickStatusSender } from "../../../src/features/participant/quickStatus";
import { createClapSender } from "../../../src/features/participant/claps";
import { REACTION_COOLDOWN_MS } from "../../../src/lib/live";

const T0 = Date.UTC(2026, 11, 4, 15, 0, 0);

beforeEach(() => {
  clock.connected = true;
  startServerClock.mockClear();
  set.mockClear();
  sdk.next = "ok";
  vi.useFakeTimers();
  vi.setSystemTime(T0);
});
afterEach(() => {
  vi.useRealTimers();
});

describe("emisores del teléfono", () => {
  it("crear cualquiera de los tres emisores arranca el reloj de servidor", () => {
    createReactionSender("S", "u").stop();
    expect(startServerClock).toHaveBeenCalledTimes(1);
    createQuickStatusSender("S", "u").stop();
    expect(startServerClock).toHaveBeenCalledTimes(2);
    createClapSender("S", "u", 7).stop();
    expect(startServerClock).toHaveBeenCalledTimes(3);
    // Crear no escribe nada ni deja temporizadores.
    expect(set).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe("createReactionSender", () => {
  it("reacción: escribe el nodo entero { e, at: serverTimestamp() } en liveSessions/S/reactions/u y devuelve true", () => {
    const sender = createReactionSender("S", "u");
    expect(sender.send(3)).toBe(true);
    expect(set).toHaveBeenCalledTimes(1);
    expect(set.mock.calls[0]).toEqual([{ path: "liveSessions/S/reactions/u" }, { e: 3, at: "TS" }]);
    sender.stop();
  });

  it("reacción: una por segundo; dentro del segundo devuelve false y no escribe", () => {
    const sender = createReactionSender("S", "u");
    expect(sender.send(0)).toBe(true);
    expect(sender.send(1)).toBe(false);
    vi.advanceTimersByTime(REACTION_COOLDOWN_MS - 1);
    expect(sender.send(2)).toBe(false);
    expect(set).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1);
    expect(sender.send(4)).toBe(true);
    expect(set).toHaveBeenCalledTimes(2);
    expect(set.mock.calls[1]![1]).toEqual({ e: 4, at: "TS" });
    // Los toques ignorados no alargan la espera ni quedan pendientes.
    vi.advanceTimersByTime(60_000);
    expect(set).toHaveBeenCalledTimes(2);
    expect(vi.getTimerCount()).toBe(0);
    sender.stop();
  });

  it("reacción: un reloj del dispositivo que retrocede una hora no deja las teclas bloqueadas", () => {
    const sender = createReactionSender("S", "u");
    expect(sender.send(0)).toBe(true);
    vi.setSystemTime(T0 - 3_600_000);
    expect(sender.send(1)).toBe(true);
    expect(set).toHaveBeenCalledTimes(2);
    // Desde la hora nueva vuelve a contar la espera de un segundo.
    expect(sender.send(2)).toBe(false);
    sender.stop();
  });

  it("reacción sin conexión RTDB: false, no escribe y no queda encolada al reconectar", () => {
    const sender = createReactionSender("S", "u");
    clock.connected = false;
    expect(sender.send(2)).toBe(false);
    expect(set).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
    clock.connected = true;
    vi.advanceTimersByTime(60_000);
    expect(set).not.toHaveBeenCalled();
    // El toque descartado tampoco gastó el turno: la siguiente sale en el acto.
    expect(sender.send(1)).toBe(true);
    expect(set).toHaveBeenCalledTimes(1);
    expect(set.mock.calls[0]![1]).toEqual({ e: 1, at: "TS" });
    sender.stop();
  });

  it("una escritura rechazada se pierde en silencio", async () => {
    vi.useRealTimers();
    const unhandled = vi.fn();
    process.on("unhandledRejection", unhandled);
    try {
      sdk.next = "reject";
      const sender = createReactionSender("S", "u");
      expect(sender.send(0)).toBe(true);
      // También si el SDK lanza en el acto en vez de rechazar.
      sdk.next = "throw";
      const other = createReactionSender("S", "v");
      expect(() => other.send(1)).not.toThrow();
      expect(set).toHaveBeenCalledTimes(2);
      await new Promise((resolve) => setTimeout(resolve, 10));
      expect(unhandled).not.toHaveBeenCalled();
      sender.stop();
      other.stop();
    } finally {
      process.off("unhandledRejection", unhandled);
    }
  });

  it("un índice fuera de 0..4 o no entero no se escribe", () => {
    const sender = createReactionSender("S", "u");
    for (const bad of [5, -1, 1.5, Number.NaN]) expect(sender.send(bad as 0)).toBe(false);
    expect(set).not.toHaveBeenCalled();
    expect(sender.send(4)).toBe(true);
    sender.stop();
  });

  it("después de stop no escribe", () => {
    const sender = createReactionSender("S", "u");
    sender.stop();
    expect(sender.send(0)).toBe(false);
    expect(set).not.toHaveBeenCalled();
  });
});
