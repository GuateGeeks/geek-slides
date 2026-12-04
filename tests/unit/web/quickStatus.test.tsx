// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, renderHook } from "@testing-library/react";

type Snap = { val: () => unknown };
type Listener = { path: string; next: (snap: Snap) => void; fail: (err: Error) => void; unsub: ReturnType<typeof vi.fn> };
const clock = vi.hoisted(() => ({ connected: true }));
/** Qué hace la siguiente escritura. La promesa no pasa por `vi.fn`: el espía la observaría y un rechazo sin manejar no se vería. */
const sdk = vi.hoisted(() => ({ next: "ok" as "ok" | "reject" | "throw" | "hold", acks: [] as Array<() => void> }));
const set = vi.hoisted(() => vi.fn((..._a: unknown[]): void => undefined));
const listeners = vi.hoisted(() => [] as Listener[]);
vi.mock("firebase/database", () => ({
  ref: (_db: unknown, path: string) => ({ path }),
  serverTimestamp: () => "TS",
  set: (...a: unknown[]): Promise<void> => {
    set(...a);
    const outcome = sdk.next;
    sdk.next = "ok";
    if (outcome === "throw") throw new Error("boom");
    // «hold»: la escritura queda sin acuse (corte que `.info/connected` no ve) hasta que la prueba la confirme.
    if (outcome === "hold") return new Promise<void>((resolve) => void sdk.acks.push(resolve));
    return outcome === "reject" ? Promise.reject(new Error("PERMISSION_DENIED")) : Promise.resolve();
  },
  onValue: (r: { path: string }, next: Listener["next"], fail: Listener["fail"]) => {
    const unsub = vi.fn();
    listeners.push({ path: r.path, next, fail, unsub });
    return unsub;
  },
}));
vi.mock("../../../src/lib/firebase", () => ({ rtdb: {} }));
vi.mock("../../../src/lib/serverClock", () => ({
  startServerClock: () => undefined,
  serverNow: () => Date.now(),
  isServerClockSettled: () => true,
  isRealtimeConnected: () => clock.connected,
}));

import { createQuickStatusSender, useOwnQuickStatus } from "../../../src/features/participant/quickStatus";
import { STATUS_DEBOUNCE_MS } from "../../../src/lib/live";

const T0 = Date.UTC(2026, 11, 4, 15, 0, 0);
const emit = (listener: Listener, value: unknown) => act(() => listener.next({ val: () => value }));

beforeEach(() => {
  clock.connected = true;
  listeners.length = 0;
  set.mockReset();
  sdk.next = "ok";
  sdk.acks.length = 0;
  vi.useFakeTimers();
  vi.setSystemTime(T0);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("createQuickStatusSender", () => {
  it("estado rápido: { s, h, v, at } con el (h, v) recibido; varias llamadas en 1500 ms dan una sola escritura con el último valor", () => {
    const sender = createQuickStatusSender("S", "u");
    sender.set("perdido", 3, 1);
    expect(set).not.toHaveBeenCalled();
    vi.advanceTimersByTime(700);
    sender.set("pregunta", 3, 1);
    vi.advanceTimersByTime(700);
    sender.set("listo", 4, 0);
    expect(set).not.toHaveBeenCalled();
    vi.advanceTimersByTime(STATUS_DEBOUNCE_MS - 1400 - 1);
    expect(set).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(set).toHaveBeenCalledTimes(1);
    expect(set.mock.calls[0]).toEqual([{ path: "liveSessions/S/status/u" }, { s: "listo", h: 4, v: 0, at: "TS" }]);
    // Nada más: ni repetición ni temporizador pendiente.
    vi.advanceTimersByTime(60_000);
    expect(set).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
    sender.stop();
  });

  it("dos escrituras seguidas quedan separadas al menos 1500 ms; «ninguno» se escribe, no se borra", async () => {
    const at: number[] = [];
    set.mockImplementation(() => void at.push(Date.now() - T0));
    const sender = createQuickStatusSender("S", "u");
    sender.set("perdido", 0, 0);
    // Con avance asíncrono: el acuse de cada escritura (una promesa) llega como en el navegador.
    await vi.advanceTimersByTimeAsync(STATUS_DEBOUNCE_MS);
    sender.set("ninguno", 0, 0);
    await vi.advanceTimersByTimeAsync(STATUS_DEBOUNCE_MS);
    expect(at).toEqual([STATUS_DEBOUNCE_MS, 2 * STATUS_DEBOUNCE_MS]);
    expect(set.mock.calls[1]![1]).toEqual({ s: "ninguno", h: 0, v: 0, at: "TS" });
    sender.stop();
  });

  it("sin conexión no escribe; el último valor sale una sola vez al volver la conexión", () => {
    const sender = createQuickStatusSender("S", "u");
    clock.connected = false;
    sender.set("perdido", 2, 0);
    vi.advanceTimersByTime(STATUS_DEBOUNCE_MS);
    sender.set("ninguno", 2, 0);
    vi.advanceTimersByTime(10 * STATUS_DEBOUNCE_MS);
    expect(set).not.toHaveBeenCalled();
    clock.connected = true;
    vi.advanceTimersByTime(STATUS_DEBOUNCE_MS);
    expect(set).toHaveBeenCalledTimes(1);
    expect(set.mock.calls[0]![1]).toEqual({ s: "ninguno", h: 2, v: 0, at: "TS" });
    vi.advanceTimersByTime(60_000);
    expect(set).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
    sender.stop();
  });

  it("stop cancela lo pendiente y lo que venga después", () => {
    const sender = createQuickStatusSender("S", "u");
    sender.set("listo", 0, 0);
    expect(vi.getTimerCount()).toBe(1);
    sender.stop();
    expect(vi.getTimerCount()).toBe(0);
    sender.set("perdido", 0, 0);
    vi.advanceTimersByTime(60_000);
    expect(set).not.toHaveBeenCalled();
  });

  it("un valor desconocido o un (h, v) que no es entero de 0 a 199 no se escribe", () => {
    const sender = createQuickStatusSender("S", "u");
    sender.set("otra" as "listo", 0, 0);
    sender.set("listo", 1.5, 0);
    sender.set("listo", 0, -1);
    sender.set("listo", 200, 0);
    sender.set("listo", Number.NaN, 0);
    vi.advanceTimersByTime(60_000);
    expect(set).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
    sender.stop();
  });

  it("una escritura sin acuse (corte que .info/connected no ve) frena la siguiente: el último valor sale una vez, tras el acuse y a más de 1 s", async () => {
    const sender = createQuickStatusSender("S", "u");
    sdk.next = "hold";
    sender.set("perdido", 2, 0);
    await vi.advanceTimersByTimeAsync(STATUS_DEBOUNCE_MS);
    expect(set).toHaveBeenCalledTimes(1);
    // Durante el corte la persona cambia dos veces de idea: nada sale mientras la primera no tenga acuse.
    sender.set("listo", 2, 0);
    await vi.advanceTimersByTimeAsync(2_000);
    sender.set("pregunta", 2, 0);
    await vi.advanceTimersByTimeAsync(30_000);
    expect(set).toHaveBeenCalledTimes(1);
    // Vuelve la red: llega el acuse. La siguiente escritura respeta la regla (`at + 1000 <= now`) contando desde él.
    sdk.acks.shift()!();
    await vi.advanceTimersByTimeAsync(0);
    await vi.advanceTimersByTimeAsync(1_099);
    expect(set).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(STATUS_DEBOUNCE_MS);
    expect(set).toHaveBeenCalledTimes(2);
    expect(set.mock.calls[1]![1]).toEqual({ s: "pregunta", h: 2, v: 0, at: "TS" });
    await vi.advanceTimersByTimeAsync(60_000);
    expect(set).toHaveBeenCalledTimes(2);
    expect(vi.getTimerCount()).toBe(0);
    sender.stop();
  });

  it("cancel descarta lo pendiente sin detener el emisor («Limpiar» del panel)", async () => {
    const sender = createQuickStatusSender("S", "u");
    sender.set("listo", 0, 0);
    expect(vi.getTimerCount()).toBe(1);
    sender.cancel();
    expect(vi.getTimerCount()).toBe(0);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(set).not.toHaveBeenCalled();
    // Sigue vivo: un toque posterior sale con normalidad.
    sender.set("perdido", 0, 0);
    await vi.advanceTimersByTimeAsync(STATUS_DEBOUNCE_MS);
    expect(set).toHaveBeenCalledTimes(1);
    expect(set.mock.calls[0]![1]).toEqual({ s: "perdido", h: 0, v: 0, at: "TS" });
    sender.stop();
  });

  it("estado rápido: una escritura rechazada se pierde en silencio", async () => {
    const unhandled = vi.fn();
    process.on("unhandledRejection", unhandled);
    try {
      sdk.next = "reject";
      const sender = createQuickStatusSender("S", "u");
      sender.set("listo", 0, 0);
      await vi.advanceTimersByTimeAsync(STATUS_DEBOUNCE_MS);
      expect(set).toHaveBeenCalledTimes(1);
      sdk.next = "throw";
      sender.set("perdido", 0, 0);
      await expect(vi.advanceTimersByTimeAsync(STATUS_DEBOUNCE_MS)).resolves.not.toThrow();
      expect(set).toHaveBeenCalledTimes(2);
      // Tras un fallo la siguiente escribe con normalidad.
      sender.set("ninguno", 0, 0);
      await vi.advanceTimersByTimeAsync(STATUS_DEBOUNCE_MS);
      expect(set).toHaveBeenCalledTimes(3);
      vi.useRealTimers();
      await new Promise((resolve) => setTimeout(resolve, 10));
      expect(unhandled).not.toHaveBeenCalled();
      sender.stop();
    } finally {
      process.off("unhandledRejection", unhandled);
    }
  });
});

describe("useOwnQuickStatus", () => {
  it("useOwnQuickStatus: null antes de la primera instantánea, el nodo después, null si se borra o llega mal formado, y sin uid no se suscribe", () => {
    const none = renderHook(() => useOwnQuickStatus("S", null));
    expect(none.result.current).toBeNull();
    expect(listeners).toHaveLength(0);
    none.unmount();

    const { result, unmount } = renderHook(() => useOwnQuickStatus("S", "u"));
    expect(result.current).toBeNull();
    expect(listeners).toHaveLength(1);
    const listener = listeners[0]!;
    expect(listener.path).toBe("liveSessions/S/status/u");

    emit(listener, { s: "perdido", h: 3, v: 1, at: 1_700_000_000_000 });
    expect(result.current).toEqual({ s: "perdido", h: 3, v: 1 });
    emit(listener, { s: "ninguno", h: 3, v: 1, at: 1_700_000_001_000 });
    expect(result.current).toEqual({ s: "ninguno", h: 3, v: 1 });

    // «Limpiar» del panel: el nodo desaparece.
    emit(listener, null);
    expect(result.current).toBeNull();

    for (const bad of [
      "perdido",
      7,
      [],
      { s: "otra", h: 0, v: 0, at: 1 },
      { s: "listo", h: "0", v: 0, at: 1 },
      { s: "listo", h: 0, at: 1 },
      { s: "listo", h: 1.5, v: 0, at: 1 },
      { s: "listo", h: 0, v: -1, at: 1 },
    ]) {
      emit(listener, { s: "listo", h: 0, v: 0, at: 1 });
      expect(result.current).toEqual({ s: "listo", h: 0, v: 0 });
      emit(listener, bad);
      expect(result.current).toBeNull();
    }

    // Un error del oyente (permiso retirado al terminar) también lo deja en null.
    emit(listener, { s: "listo", h: 0, v: 0, at: 1 });
    act(() => listener.fail(new Error("PERMISSION_DENIED")));
    expect(result.current).toBeNull();

    unmount();
    expect(listener.unsub).toHaveBeenCalledTimes(1);
  });

  it("el mismo estado con otro sello conserva el objeto (no vuelve a pintar a quien lo usa)", () => {
    let renders = 0;
    const { result } = renderHook(() => {
      renders++;
      return useOwnQuickStatus("S", "u");
    });
    const listener = listeners[0]!;
    emit(listener, { s: "perdido", h: 3, v: 1, at: 1 });
    const first = result.current;
    const before = renders;
    // El SDK entrega dos instantáneas por escritura: la local con el sello estimado y la confirmada.
    emit(listener, { s: "perdido", h: 3, v: 1, at: 2 });
    expect(result.current).toBe(first);
    expect(renders).toBe(before);
  });

  it("al cambiar de sesión o de persona vuelve a null y escucha el nodo nuevo", () => {
    const { result, rerender } = renderHook(({ sid, uid }: { sid: string; uid: string | null }) => useOwnQuickStatus(sid, uid), {
      initialProps: { sid: "S", uid: "u" as string | null },
    });
    emit(listeners[0]!, { s: "listo", h: 0, v: 0, at: 1 });
    expect(result.current).toEqual({ s: "listo", h: 0, v: 0 });
    rerender({ sid: "S2", uid: "u" });
    expect(result.current).toBeNull();
    expect(listeners[0]!.unsub).toHaveBeenCalledTimes(1);
    expect(listeners[1]!.path).toBe("liveSessions/S2/status/u");
    rerender({ sid: "S2", uid: null });
    expect(result.current).toBeNull();
    expect(listeners[1]!.unsub).toHaveBeenCalledTimes(1);
    expect(listeners).toHaveLength(2);
  });
});
