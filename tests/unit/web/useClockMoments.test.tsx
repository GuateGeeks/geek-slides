// @vitest-environment jsdom
import { StrictMode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, renderHook } from "@testing-library/react";
import { useClockMoments } from "../../../src/lib/useClockMoments";

/*
 * «Últimos 10 s» y «se acabó» a partir de una hora límite (spec 9.8): dos temporizadores, y el cruce solo
 * cuenta si se observa (pestaña visible y temporizador puntual).
 */

const T0 = 1_700_000_000_000;

function hideDocument(hidden: boolean) {
  Object.defineProperty(document, "hidden", { configurable: true, get: () => hidden });
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(T0);
});

afterEach(() => {
  cleanup();
  Reflect.deleteProperty(document, "hidden");
  vi.useRealTimers();
});

const spies = () => ({ last10: vi.fn(), timeUp: vi.fn() });

describe("useClockMoments", () => {
  it("programa last10 a endsAtMs - 10000 y timeUp a endsAtMs; null no programa nada", () => {
    const off = spies();
    renderHook(() => useClockMoments(null, off));
    expect(vi.getTimerCount()).toBe(0);
    vi.advanceTimersByTime(120_000);
    expect(off.last10).not.toHaveBeenCalled();
    expect(off.timeUp).not.toHaveBeenCalled();
    cleanup();

    vi.setSystemTime(T0);
    const on = spies();
    renderHook(() => useClockMoments(T0 + 30_000, on));
    expect(vi.getTimerCount()).toBe(2);
    vi.advanceTimersByTime(19_999);
    expect(on.last10).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(on.last10).toHaveBeenCalledTimes(1);
    expect(on.timeUp).not.toHaveBeenCalled();
    vi.advanceTimersByTime(9_999);
    expect(on.timeUp).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(on.timeUp).toHaveBeenCalledTimes(1);
    expect(on.last10).toHaveBeenCalledTimes(1);
    // nada queda programado y nada se repite
    expect(vi.getTimerCount()).toBe(0);
    vi.advanceTimersByTime(60_000);
    expect(on.last10).toHaveBeenCalledTimes(1);
    expect(on.timeUp).toHaveBeenCalledTimes(1);
  });

  it("un cruce que ya pasó al montar no se dispara: con 4 s por delante solo llega timeUp, y con la hora vencida nada", () => {
    const late = spies();
    renderHook(() => useClockMoments(T0 + 4_000, late));
    expect(vi.getTimerCount()).toBe(1);
    vi.advanceTimersByTime(4_000);
    expect(late.last10).not.toHaveBeenCalled();
    expect(late.timeUp).toHaveBeenCalledTimes(1);
    cleanup();

    const past = spies();
    renderHook(() => useClockMoments(T0 - 60_000, past));
    expect(vi.getTimerCount()).toBe(0);
    vi.advanceTimersByTime(120_000);
    expect(past.last10).not.toHaveBeenCalled();
    expect(past.timeUp).not.toHaveBeenCalled();
  });

  it("al montar, un cruce que pasó hace menos de 1500 ms tampoco se dispara: la página no lo vio", () => {
    // se recarga (o se reconecta) justo cuando el cronómetro llega a 0:00
    const justNow = spies();
    renderHook(() => useClockMoments(T0 - 500, justNow));
    expect(vi.getTimerCount()).toBe(0);
    vi.advanceTimersByTime(5_000);
    expect(justNow.timeUp).not.toHaveBeenCalled();
    expect(justNow.last10).not.toHaveBeenCalled();
    cleanup();

    // exactamente en la hora: tampoco se observó un cruce
    vi.setSystemTime(T0);
    const exact = spies();
    renderHook(() => useClockMoments(T0, exact));
    vi.advanceTimersByTime(5_000);
    expect(exact.timeUp).not.toHaveBeenCalled();
    cleanup();

    // «últimos 10 s» empezó hace 500 ms: no suena; el final, que aún no llega, sí
    vi.setSystemTime(T0);
    const mid = spies();
    renderHook(() => useClockMoments(T0 + 9_500, mid));
    expect(vi.getTimerCount()).toBe(1);
    vi.advanceTimersByTime(9_500);
    expect(mid.last10).not.toHaveBeenCalled();
    expect(mid.timeUp).toHaveBeenCalledTimes(1);
  });

  it("no dispara si el documento está oculto ni si el temporizador llega más de 1500 ms tarde", () => {
    // oculto en el momento del cruce (teléfono bloqueado)
    const hidden = spies();
    renderHook(() => useClockMoments(T0 + 30_000, hidden));
    hideDocument(true);
    vi.advanceTimersByTime(20_000);
    expect(hidden.last10).not.toHaveBeenCalled();
    // visible otra vez para el segundo cruce: ese sí
    hideDocument(false);
    vi.advanceTimersByTime(10_000);
    expect(hidden.timeUp).toHaveBeenCalledTimes(1);
    expect(hidden.last10).not.toHaveBeenCalled();
    cleanup();

    // el temporizador se entrega tarde (pestaña suspendida): 1501 ms después de su hora ya no cuenta
    vi.setSystemTime(T0);
    const late = spies();
    renderHook(() => useClockMoments(T0 + 30_000, late));
    vi.setSystemTime(T0 + 1_501);
    vi.advanceTimersByTime(20_000);
    expect(late.last10).not.toHaveBeenCalled();
    vi.advanceTimersByTime(10_000);
    expect(late.timeUp).not.toHaveBeenCalled();
    cleanup();

    // con 1500 ms de retraso todavía se observa
    vi.setSystemTime(T0);
    const onTime = spies();
    renderHook(() => useClockMoments(T0 + 30_000, onTime));
    vi.setSystemTime(T0 + 1_500);
    vi.advanceTimersByTime(20_000);
    expect(onTime.last10).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(10_000);
    expect(onTime.timeUp).toHaveBeenCalledTimes(1);
  });

  it("los callbacks se leen por ref: cambiar la función no reprograma; cambiar endsAtMs sí", () => {
    const first = spies();
    const second = spies();
    const setTimeoutSpy = vi.spyOn(globalThis, "setTimeout");
    const clearTimeoutSpy = vi.spyOn(globalThis, "clearTimeout");
    const { rerender, unmount } = renderHook(({ endsAtMs, on }) => useClockMoments(endsAtMs, on), {
      initialProps: { endsAtMs: T0 + 30_000 as number | null, on: first },
    });
    expect(setTimeoutSpy).toHaveBeenCalledTimes(2);

    // otra función con la misma hora: ni se cancela ni se reprograma, y se llama a la nueva
    rerender({ endsAtMs: T0 + 30_000, on: second });
    expect(setTimeoutSpy).toHaveBeenCalledTimes(2);
    expect(clearTimeoutSpy).not.toHaveBeenCalled();
    vi.advanceTimersByTime(20_000);
    expect(first.last10).not.toHaveBeenCalled();
    expect(second.last10).toHaveBeenCalledTimes(1);

    // otra hora: se cancelan los pendientes y se programan los dos de nuevo
    rerender({ endsAtMs: T0 + 60_000, on: second });
    expect(setTimeoutSpy).toHaveBeenCalledTimes(4);
    expect(vi.getTimerCount()).toBe(2);
    vi.advanceTimersByTime(10_000);
    expect(second.timeUp).not.toHaveBeenCalled();
    vi.advanceTimersByTime(20_000);
    expect(second.last10).toHaveBeenCalledTimes(2);
    vi.advanceTimersByTime(10_000);
    expect(second.timeUp).toHaveBeenCalledTimes(1);

    // sin reloj: se cancela lo pendiente
    rerender({ endsAtMs: T0 + 200_000, on: second });
    expect(vi.getTimerCount()).toBe(2);
    rerender({ endsAtMs: null, on: second });
    expect(vi.getTimerCount()).toBe(0);
    rerender({ endsAtMs: T0 + 300_000, on: second });
    unmount();
    expect(vi.getTimerCount()).toBe(0);
    setTimeoutSpy.mockRestore();
    clearTimeoutSpy.mockRestore();
  });

  it("dentro de StrictMode cada cruce se dispara una sola vez", () => {
    const on = spies();
    renderHook(() => useClockMoments(T0 + 30_000, on), { wrapper: StrictMode });
    expect(vi.getTimerCount()).toBe(2);
    vi.advanceTimersByTime(30_000);
    expect(on.last10).toHaveBeenCalledTimes(1);
    expect(on.timeUp).toHaveBeenCalledTimes(1);
  });
});
