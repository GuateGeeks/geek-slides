import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const clock = vi.hoisted(() => ({ connected: true }));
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
  startServerClock: () => undefined,
  serverNow: () => Date.now(),
  isServerClockSettled: () => true,
  isRealtimeConnected: () => clock.connected,
}));

import { createClapSender } from "../../../src/features/participant/claps";
import { CLAP_FLUSH_MS } from "../../../src/lib/live";

const T0 = Date.UTC(2026, 11, 4, 15, 0, 0);
const writes = () => set.mock.calls.map(([, value]) => value);
const taps = (sender: { tap(): void }, count: number) => {
  for (let i = 0; i < count; i++) sender.tap();
};

beforeEach(() => {
  clock.connected = true;
  set.mockReset();
  sdk.next = "ok";
  vi.useFakeTimers();
  vi.setSystemTime(T0);
});
afterEach(() => {
  vi.useRealTimers();
});

describe("createClapSender", () => {
  it("aplausos: el primer toque sale en el acto con n: 1 y c = cheerId", () => {
    const sender = createClapSender("S", "u", 7);
    sender.tap();
    expect(set).toHaveBeenCalledTimes(1);
    expect(set.mock.calls[0]).toEqual([{ path: "liveSessions/S/claps/u" }, { c: 7, n: 1, at: "TS" }]);
    sender.stop();
  });

  it("aplausos: 12 toques en la ventana siguiente dan una escritura con n: 8 a los 500 ms; lo que sobra se descarta", () => {
    const sender = createClapSender("S", "u", 7);
    sender.tap();
    vi.advanceTimersByTime(100);
    taps(sender, 12);
    expect(set).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(CLAP_FLUSH_MS - 101);
    expect(set).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1);
    expect(writes()).toEqual([
      { c: 7, n: 1, at: "TS" },
      { c: 7, n: 8, at: "TS" },
    ]);
    // Los cuatro que sobraron no se arrastran a la ventana siguiente.
    vi.advanceTimersByTime(60_000);
    expect(set).toHaveBeenCalledTimes(2);
    expect(vi.getTimerCount()).toBe(0);
    sender.stop();
  });

  it("aplausos: nunca más de una escritura por 500 ms; sin conexión los toques se descartan; stop cancela lo pendiente", () => {
    const sender = createClapSender("S", "u", 7);
    // Un toque cada 50 ms durante 3 s: nunca dos escrituras a menos de 500 ms.
    const at: number[] = [];
    set.mockImplementation(() => void at.push(Date.now() - T0));
    for (let i = 0; i < 60; i++) {
      sender.tap();
      vi.advanceTimersByTime(50);
    }
    expect(at).toEqual([0, 500, 1000, 1500, 2000, 2500, 3000]);
    expect(writes().map((w) => (w as { n: number }).n)).toEqual([1, 8, 8, 8, 8, 8, 8]);

    // Tras una pausa larga el primer toque vuelve a salir en el acto.
    vi.advanceTimersByTime(5_000);
    set.mockClear();
    sender.tap();
    expect(set).toHaveBeenCalledTimes(1);
    expect(set.mock.calls[0]![1]).toEqual({ c: 7, n: 1, at: "TS" });

    // Un toque suelto antes de que cierre la ventana espera a que cierre, no sale antes.
    vi.advanceTimersByTime(CLAP_FLUSH_MS - 50);
    sender.tap();
    vi.advanceTimersByTime(49);
    expect(set).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1);
    expect(set).toHaveBeenCalledTimes(2);
    expect(set.mock.calls[1]![1]).toEqual({ c: 7, n: 1, at: "TS" });

    // Sin conexión: nada se escribe ni se guarda para después, ni queda un temporizador esperando.
    set.mockClear();
    vi.advanceTimersByTime(100);
    clock.connected = false;
    taps(sender, 3);
    expect(vi.getTimerCount()).toBe(0);
    vi.advanceTimersByTime(5_000);
    taps(sender, 5);
    vi.advanceTimersByTime(5_000);
    expect(set).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
    clock.connected = true;
    vi.advanceTimersByTime(5_000);
    expect(set).not.toHaveBeenCalled();

    // Toques acumulados con conexión que se pierde antes del envío: también se descartan.
    sender.tap();
    expect(set).toHaveBeenCalledTimes(1);
    taps(sender, 3);
    clock.connected = false;
    vi.advanceTimersByTime(CLAP_FLUSH_MS);
    expect(set).toHaveBeenCalledTimes(1);
    clock.connected = true;
    vi.advanceTimersByTime(5_000);
    expect(set).toHaveBeenCalledTimes(1);

    // stop cancela lo pendiente.
    set.mockClear();
    sender.tap();
    taps(sender, 4);
    expect(set).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(1);
    sender.stop();
    expect(vi.getTimerCount()).toBe(0);
    vi.advanceTimersByTime(5_000);
    expect(set).toHaveBeenCalledTimes(1);
    sender.tap();
    vi.advanceTimersByTime(5_000);
    expect(set).toHaveBeenCalledTimes(1);
  });

  it("un reloj que retrocede una hora no frena los toques: el siguiente espera una ventana, no una hora", () => {
    const sender = createClapSender("S", "u", 7);
    sender.tap();
    expect(set).toHaveBeenCalledTimes(1);
    vi.setSystemTime(T0 - 3_600_000);
    sender.tap();
    vi.advanceTimersByTime(CLAP_FLUSH_MS - 1);
    expect(set).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1);
    expect(set).toHaveBeenCalledTimes(2);
    expect(set.mock.calls[1]![1]).toEqual({ c: 7, n: 1, at: "TS" });
    sender.stop();
  });

  it("una escritura rechazada se pierde en silencio y no frena las siguientes", async () => {
    vi.useRealTimers();
    const unhandled = vi.fn();
    process.on("unhandledRejection", unhandled);
    try {
      sdk.next = "reject";
      const sender = createClapSender("S", "u", 7);
      sender.tap();
      await new Promise((resolve) => setTimeout(resolve, 10));
      expect(unhandled).not.toHaveBeenCalled();
      // La ventana siguiente escribe con normalidad; y si el SDK lanza en el acto, tampoco sale nada.
      sender.tap();
      sdk.next = "throw";
      await new Promise((resolve) => setTimeout(resolve, CLAP_FLUSH_MS + 20));
      expect(set).toHaveBeenCalledTimes(2);
      sender.tap();
      await new Promise((resolve) => setTimeout(resolve, CLAP_FLUSH_MS + 20));
      expect(set).toHaveBeenCalledTimes(3);
      expect(unhandled).not.toHaveBeenCalled();
      sender.stop();
    } finally {
      process.off("unhandledRejection", unhandled);
    }
  });
});
