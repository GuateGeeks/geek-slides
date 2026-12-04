// @vitest-environment jsdom
import { StrictMode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vitest";
import { act, cleanup, renderHook } from "@testing-library/react";
import type { CheerState } from "@geek-slides/shared";

const clock = vi.hoisted(() => ({ settled: true, offsetMs: 0 }));
vi.mock("../../../src/lib/serverClock", () => ({
  startServerClock: () => undefined,
  serverNow: () => Date.now() + clock.offsetMs,
  isServerClockSettled: () => clock.settled,
  isRealtimeConnected: () => true,
}));

import { useCheerRunning } from "../../../src/lib/useCheerRunning";

const T0 = Date.UTC(2026, 11, 4, 15, 0, 0);
const cheerIn = (ms: number, id = 7): CheerState => ({ id, endsAtMs: Date.now() + clock.offsetMs + ms, totalSec: 10 });
const advance = (ms: number) => act(() => void vi.advanceTimersByTime(ms));
const mount = (cheer: CheerState | null) =>
  renderHook(({ c }: { c: CheerState | null }) => useCheerRunning(c), { initialProps: { c: cheer } });

let setTimeoutSpy: MockInstance<typeof setTimeout>;
/** Esperas pedidas con `setTimeout` desde la última vez que se preguntó. */
function delays(): number[] {
  const out = setTimeoutSpy.mock.calls.map(([, ms]) => Number(ms));
  setTimeoutSpy.mockClear();
  return out;
}

beforeEach(() => {
  clock.settled = true;
  clock.offsetMs = 0;
  vi.useFakeTimers();
  vi.setSystemTime(T0);
  setTimeoutSpy = vi.spyOn(globalThis, "setTimeout");
});
afterEach(() => {
  cleanup();
  setTimeoutSpy.mockRestore();
  vi.useRealTimers();
});

describe("useCheerRunning", () => {
  it("sin cheer es falso y no deja temporizadores", () => {
    const { result, rerender, unmount } = mount(null);
    expect(result.current).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
    expect(delays()).toEqual([]);
    // Tampoco al quitar el medidor a mitad de una ronda, ni al desmontar con una en curso.
    rerender({ c: cheerIn(10_000) });
    expect(result.current).toBe(true);
    expect(vi.getTimerCount()).toBe(1);
    rerender({ c: null });
    expect(result.current).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
    rerender({ c: cheerIn(10_000, 8) });
    expect(vi.getTimerCount()).toBe(1);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("verdadero hasta endsAtMs y falso después con un solo setTimeout", () => {
    const { result } = mount(cheerIn(10_000));
    expect(result.current).toBe(true);
    expect(delays()).toEqual([10_000]);
    expect(vi.getTimerCount()).toBe(1);
    advance(9_999);
    expect(result.current).toBe(true);
    expect(vi.getTimerCount()).toBe(1);
    advance(1);
    expect(result.current).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
    advance(60_000);
    expect(result.current).toBe(false);
    // Ni un temporizador más en toda la ronda.
    expect(delays()).toEqual([]);
  });

  it("mide lo que falta con el reloj del servidor, no con el del dispositivo", () => {
    clock.offsetMs = -7 * 60_000;
    const { result } = mount(cheerIn(5_000));
    expect(result.current).toBe(true);
    expect(delays()).toEqual([5_000]);
    advance(5_000);
    expect(result.current).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("falso mientras el reloj no está asentado; sondea cada 250 ms solo en ese caso", () => {
    clock.settled = false;
    const { result } = mount(cheerIn(10_000));
    expect(result.current).toBe(false);
    expect(delays()).toEqual([250]);
    advance(250);
    expect(result.current).toBe(false);
    expect(delays()).toEqual([250]);
    expect(vi.getTimerCount()).toBe(1);
    advance(249);
    clock.settled = true;
    // Asentarse no avisa a nadie: lo descubre el siguiente sondeo.
    expect(result.current).toBe(false);
    advance(1);
    expect(result.current).toBe(true);
    // Ya asentado, un solo temporizador hasta el final y ningún sondeo más.
    expect(delays()).toEqual([9_500]);
    expect(vi.getTimerCount()).toBe(1);
    advance(9_499);
    expect(result.current).toBe(true);
    expect(delays()).toEqual([]);
    advance(1);
    expect(result.current).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
    expect(delays()).toEqual([]);
  });

  it("el sondeo no vuelve a pintar a quien lo usa hasta que el reloj se asienta, y el final pinta una sola vez", () => {
    clock.settled = false;
    let renders = 0;
    const cheer = cheerIn(10_000);
    const { result } = renderHook(() => {
      renders += 1;
      return useCheerRunning(cheer);
    });
    const alMontar = renders;
    advance(2_000);
    expect(renders).toBe(alMontar);
    clock.settled = true;
    advance(250);
    expect(result.current).toBe(true);
    expect(renders).toBe(alMontar + 1);
    advance(7_749);
    expect(renders).toBe(alMontar + 1);
    advance(1);
    expect(result.current).toBe(false);
    expect(renders).toBe(alMontar + 2);
  });

  it("sin cheer no sondea aunque el reloj no esté asentado, y el sondeo se apaga al desmontar", () => {
    clock.settled = false;
    const { result, rerender, unmount } = mount(null);
    expect(result.current).toBe(false);
    advance(1_000);
    expect(delays()).toEqual([]);
    expect(vi.getTimerCount()).toBe(0);
    rerender({ c: cheerIn(10_000) });
    expect(vi.getTimerCount()).toBe(1);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("una ronda que ya terminó cuando el reloj se asienta no deja temporizadores", () => {
    clock.settled = false;
    const { result } = mount(cheerIn(400));
    advance(500);
    clock.settled = true;
    advance(250);
    expect(result.current).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("stopCheer (endsAtMs = ahora) lo apaga sin esperar al temporizador viejo", () => {
    const cheer = cheerIn(20_000);
    const { result, rerender } = mount(cheer);
    advance(3_000);
    expect(result.current).toBe(true);
    delays();
    rerender({ c: { ...cheer, endsAtMs: Date.now() } });
    expect(result.current).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
    expect(delays()).toEqual([]);
    advance(20_000);
    expect(result.current).toBe(false);
  });

  it("un cheer que sustituye a otro vuelve a medir: el temporizador viejo no lo apaga antes de tiempo", () => {
    const { result, rerender } = mount(cheerIn(5_000, 7));
    advance(4_000);
    rerender({ c: cheerIn(20_000, 9) });
    expect(vi.getTimerCount()).toBe(1);
    advance(1_000);
    expect(result.current).toBe(true);
    advance(18_999);
    expect(result.current).toBe(true);
    advance(1);
    expect(result.current).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("otra instantánea con el mismo cheer no rearma el temporizador", () => {
    const cheer = cheerIn(10_000);
    const { result, rerender } = mount(cheer);
    delays();
    advance(2_000);
    rerender({ c: { ...cheer } });
    rerender({ c: { ...cheer } });
    expect(delays()).toEqual([]);
    expect(vi.getTimerCount()).toBe(1);
    advance(8_000);
    expect(result.current).toBe(false);
  });

  it("si al vencer el temporizador el reloj del servidor dice que aún falta, espera el resto", () => {
    const { result } = mount(cheerIn(10_000));
    delays();
    advance(5_000);
    // El desfase real llega a media ronda: el servidor va 2 s por detrás de lo que se creía.
    clock.offsetMs = -2_000;
    advance(5_000);
    expect(result.current).toBe(true);
    expect(delays()).toEqual([2_000]);
    advance(2_000);
    expect(result.current).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("en StrictMode queda un solo temporizador y se limpia al desmontar", () => {
    const cheer = cheerIn(10_000);
    const { result, unmount } = renderHook(() => useCheerRunning(cheer), { wrapper: StrictMode });
    expect(result.current).toBe(true);
    expect(vi.getTimerCount()).toBe(1);
    advance(10_000);
    expect(result.current).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });
});
