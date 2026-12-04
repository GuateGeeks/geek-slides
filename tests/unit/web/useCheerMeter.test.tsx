// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, renderHook } from "@testing-library/react";
import type { CheerState } from "@geek-slides/shared";

type Child = { key: string | null; val: () => unknown };
type Kind = "added" | "changed" | "value";
type Listener = { kind: Kind; path: string; next: (snap: Child) => void; options: unknown; unsub: ReturnType<typeof vi.fn> };
const clock = vi.hoisted(() => ({ settled: true, offsetMs: 0 }));
const listeners = vi.hoisted(() => [] as Listener[]);
vi.mock("firebase/database", () => {
  const listen =
    (kind: Kind) =>
    (r: { path: string }, next: Listener["next"], _cancel?: unknown, options?: unknown) => {
      const unsub = vi.fn();
      listeners.push({ kind, path: r.path, next, options, unsub });
      return unsub;
    };
  return {
    ref: (_db: unknown, path: string) => ({ path }),
    onChildAdded: listen("added"),
    onChildChanged: listen("changed"),
    onValue: listen("value"),
  };
});
vi.mock("../../../src/lib/firebase", () => ({ rtdb: {} }));
vi.mock("../../../src/lib/serverClock", () => ({
  startServerClock: () => undefined,
  serverNow: () => Date.now() + clock.offsetMs,
  isServerClockSettled: () => clock.settled,
  isRealtimeConnected: () => true,
}));

import { useCheerMeter } from "../../../src/features/projector/useCheerMeter";

const T0 = Date.UTC(2026, 11, 4, 15, 0, 0);
const now = () => Date.now() + clock.offsetMs;
const cheerIn = (ms: number, id = 7): CheerState => ({ id, endsAtMs: now() + ms, totalSec: 10 });
const advance = (ms: number) => act(() => void vi.advanceTimersByTime(ms));
const live = () => listeners.filter((l) => l.unsub.mock.calls.length === 0);
const one = (kind: Kind) => {
  const listener = live().find((l) => l.kind === kind);
  if (!listener) throw new Error(`sin oyente ${kind}`);
  return listener;
};
const deliver = (kind: "added" | "changed", uid: string | null, value: unknown) => one(kind).next({ key: uid, val: () => value });
/** El `value` de una sola vez: lo ya guardado terminó de llegar. */
const prime = () => one("value").next({ key: "claps", val: () => null });
let seq = 0;
/** Un aplauso válido de la ronda `c`, sellado ahora (cada uno con un `at` distinto). */
const clap = (uid: string, n: unknown = 8, c: unknown = 7) => deliver("changed", uid, { c, n, at: now() + (seq++ % 100) });

type Props = { sid: string; cheer: CheerState | null; audience: number };
let renders = 0;
function mount(sid: string, cheer: CheerState | null, audience: number) {
  return renderHook(
    (p: Props) => {
      renders++;
      return useCheerMeter(p.sid, p.cheer, p.audience);
    },
    { initialProps: { sid, cheer, audience } },
  );
}

beforeEach(() => {
  clock.settled = true;
  clock.offsetMs = 0;
  listeners.length = 0;
  seq = 0;
  renders = 0;
  sessionStorage.clear();
  vi.useFakeTimers();
  vi.setSystemTime(T0);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("useCheerMeter", () => {
  it("useCheerMeter: sin cheer devuelve null; con cheer se suscribe a claps", () => {
    const { result, rerender, unmount } = mount("A", null, 4);
    expect(result.current).toBeNull();
    expect(listeners).toHaveLength(0);
    expect(vi.getTimerCount()).toBe(0);

    rerender({ sid: "A", cheer: cheerIn(10_000), audience: 4 });
    expect(result.current).toEqual({ level: 0, peak: 0, running: true });
    expect(listeners.map((l) => [l.kind, l.path]).sort()).toEqual([
      ["added", "liveSessions/A/claps"],
      ["changed", "liveSessions/A/claps"],
      ["value", "liveSessions/A/claps"],
    ]);
    expect(one("value").options).toEqual({ onlyOnce: true });

    // «Quitar medidor»: sin cheer se suelta todo.
    rerender({ sid: "A", cheer: null, audience: 4 });
    expect(result.current).toBeNull();
    expect(live()).toHaveLength(0);
    expect(vi.getTimerCount()).toBe(0);

    // Otra ronda (otro id) vuelve a suscribir con el pico en cero.
    rerender({ sid: "A", cheer: cheerIn(10_000, 8), audience: 4 });
    expect(live()).toHaveLength(3);
    expect(result.current).toEqual({ level: 0, peak: 0, running: true });
    unmount();
    expect(live()).toHaveLength(0);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("los hijos entregados antes del primer value no cuentan (solo se anota su at)", () => {
    const { result } = mount("B", cheerIn(10_000), 4);
    const at = now();
    deliver("added", "u1", { c: 7, n: 8, at });
    deliver("added", "u2", { c: 7, n: 8, at: at + 1 });
    advance(100);
    expect(result.current).toEqual({ level: 0, peak: 0, running: true });
    prime();
    advance(100);
    expect(result.current).toEqual({ level: 0, peak: 0, running: true });
    // El mismo nodo otra vez (mismo `at`) sigue sin contar: su sello quedó anotado.
    deliver("changed", "u1", { c: 7, n: 8, at });
    advance(100);
    expect(result.current?.level).toBe(0);
    // Uno nuevo de esa persona sí.
    deliver("changed", "u1", { c: 7, n: 8, at: now() });
    advance(100);
    expect(result.current).toEqual({ level: 20, peak: 20, running: true });
    // Y el primer aplauso de alguien que no estaba al suscribirse llega como `child_added` y cuenta.
    deliver("added", "u3", { c: 7, n: 8, at: now() });
    advance(100);
    expect(result.current).toEqual({ level: 40, peak: 40, running: true });
  });

  it("una muestra cuenta si c === cheer.id, n es entero 1..8, su at es nuevo y |serverNow() - at| <= 1500", () => {
    clock.offsetMs = 45_000; // el dispositivo va 45 s atrasado: los sellos se miden con el reloj de servidor
    const { result } = mount("C", cheerIn(10_000), 4);
    prime();
    const t = now();
    const bad: unknown[] = [
      null,
      "aplauso",
      8,
      { c: 6, n: 8, at: t + 1 },
      { c: "7", n: 8, at: t + 2 },
      { n: 8, at: t + 3 },
      { c: 7, n: 0, at: t + 4 },
      { c: 7, n: 9, at: t + 5 },
      { c: 7, n: 1.5, at: t + 6 },
      { c: 7, n: "3", at: t + 7 },
      { c: 7, n: -2, at: t + 8 },
      { c: 7, at: t + 9 },
      { c: 7, n: 8 },
      { c: 7, n: 8, at: String(t) },
      { c: 7, n: 8, at: Number.NaN },
      { c: 7, n: 8, at: t - 1501 },
      { c: 7, n: 8, at: t + 1501 },
      { c: 7, n: 8, at: Date.now() }, // sellado con el reloj del dispositivo
    ];
    bad.forEach((value, i) => deliver(i % 2 === 0 ? "added" : "changed", `malo${i}`, value));
    deliver("changed", null, { c: 7, n: 8, at: t });
    advance(100);
    expect(result.current).toEqual({ level: 0, peak: 0, running: true });

    // Una buena: 8 de los 40 que llenan una sala de 4.
    deliver("changed", "u1", { c: 7, n: 8, at: now() - 1500 });
    advance(100);
    expect(result.current).toEqual({ level: 20, peak: 20, running: true });
    // Repetida con el mismo `at`: no cuenta dos veces.
    const repeated = { c: 7, n: 2, at: now() };
    deliver("changed", "u1", repeated);
    deliver("changed", "u1", { ...repeated });
    advance(100);
    expect(result.current).toEqual({ level: 25, peak: 25, running: true });
    // Un sello ya visto en una muestra inválida tampoco vale después.
    const seenAt = now();
    deliver("changed", "u2", { c: 6, n: 8, at: seenAt });
    deliver("changed", "u2", { c: 7, n: 8, at: seenAt });
    advance(100);
    expect(result.current?.level).toBe(25);
    // n = 1 y n = 8 son los bordes válidos.
    deliver("changed", "u3", { c: 7, n: 1, at: now() });
    deliver("changed", "u4", { c: 7, n: 8, at: now() + 1500 });
    advance(100);
    expect(result.current?.level).toBe(Math.round((100 * (10 + 1 + 8)) / 40));
    // La ventana desliza: 2 s después sin aplausos el nivel vuelve a 0 y el pico se queda.
    advance(2000);
    expect(result.current).toEqual({ level: 0, peak: 48, running: true });
  });

  it("cambiar endsAtMs (stopCheer) no vuelve a suscribir y deja el pico igual", () => {
    const cheer = cheerIn(10_000);
    const { result, rerender } = mount("D", cheer, 4);
    prime();
    clap("u1");
    advance(100);
    expect(result.current).toEqual({ level: 20, peak: 20, running: true });

    // Otro `endsAtMs` con la ronda aún en curso: las muestras siguen ahí.
    rerender({ sid: "D", cheer: { ...cheer, endsAtMs: now() + 5000 }, audience: 4 });
    advance(100);
    expect(result.current).toEqual({ level: 20, peak: 20, running: true });
    expect(listeners).toHaveLength(3);
    expect(live()).toHaveLength(3);

    // stopCheer: `endsAtMs` pasa a ser ahora.
    rerender({ sid: "D", cheer: { ...cheer, endsAtMs: now() }, audience: 4 });
    advance(100);
    expect(result.current).toEqual({ level: 0, peak: 20, running: false });
    expect(listeners).toHaveLength(3);
    expect(live()).toHaveLength(3);
    advance(1000);
    expect(result.current).toEqual({ level: 0, peak: 20, running: false });
    expect(live()).toHaveLength(0);
  });

  it("audiencia 0 al montar y 40 después → usa 40; no hay pico antes de conocer la audiencia ni antes de 1000 ms, ni con el reloj sin asentar", () => {
    // Audiencia que llega después de montar.
    const first = mount("E1", cheerIn(10_000), 0);
    first.rerender({ sid: "E1", cheer: cheerIn(10_000), audience: 40 });
    expect(listeners).toHaveLength(3);
    prime();
    clap("u1");
    advance(100);
    expect(first.result.current).toEqual({ level: 2, peak: 2, running: true }); // 8 de 400, no 8 de 40
    // La sala solo crece durante una ronda: si la presencia baja, el divisor no.
    first.rerender({ sid: "E1", cheer: cheerIn(10_000), audience: 10 });
    advance(500);
    clap("u2");
    advance(100);
    expect(first.result.current?.level).toBe(4);
    first.unmount();

    // Audiencia desconocida: se ve el nivel, pero no hay pico hasta los 1000 ms.
    const second = mount("E2", cheerIn(10_000), 0);
    prime();
    clap("u1");
    advance(100);
    expect(second.result.current).toEqual({ level: 20, peak: 0, running: true });
    advance(800);
    expect(second.result.current).toEqual({ level: 20, peak: 0, running: true });
    advance(100);
    expect(second.result.current).toEqual({ level: 20, peak: 20, running: true });
    second.unmount();

    // Quien aplaude también es sala: con la presencia en 0, 6 personas aplaudiendo dividen entre 6.
    const third = mount("E3", cheerIn(10_000), 0);
    prime();
    for (const uid of ["a", "b", "c", "d", "e", "f"]) clap(uid, 5);
    advance(100);
    expect(third.result.current?.level).toBe(50);
    third.unmount();

    // Reloj sin asentar: ni pico ni «en curso», aunque la audiencia se conozca y pase el tiempo.
    clock.settled = false;
    const fourth = mount("E4", cheerIn(10_000), 4);
    expect(fourth.result.current).toEqual({ level: 0, peak: 0, running: false });
    prime();
    clap("u1");
    advance(100);
    expect(fourth.result.current).toEqual({ level: 20, peak: 0, running: false });
    advance(1500);
    expect(fourth.result.current).toEqual({ level: 20, peak: 0, running: false });
    clock.settled = true;
    advance(100);
    expect(fourth.result.current).toEqual({ level: 20, peak: 20, running: true });
  });

  it("al terminar devuelve { level: 0, peak, running: false } y se desuscribe 1000 ms después de endsAtMs", () => {
    const { result } = mount("F", cheerIn(3000), 4);
    prime();
    advance(2000);
    clap("u1");
    advance(900);
    expect(result.current).toEqual({ level: 20, peak: 20, running: true });
    advance(100); // endsAtMs
    expect(result.current).toEqual({ level: 0, peak: 20, running: false });
    expect(live()).toHaveLength(3);
    // Lo que venía en camino aún puede subir el pico durante la gracia; el nivel mostrado sigue en 0.
    advance(400);
    clap("u2");
    clap("u3");
    advance(100);
    expect(result.current).toEqual({ level: 0, peak: 60, running: false });
    advance(400);
    expect(live()).toHaveLength(3);
    advance(100); // endsAtMs + 1000
    expect(live()).toHaveLength(0);
    expect(listeners.every((l) => l.unsub.mock.calls.length === 1)).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
    expect(result.current).toEqual({ level: 0, peak: 60, running: false });
    // Ya nada lo mueve ni lo repinta.
    const before = renders;
    advance(60_000);
    expect(renders).toBe(before);
    expect(result.current).toEqual({ level: 0, peak: 60, running: false });
  });

  it("el pico se guarda en sessionStorage gs.cheerPeak.S.7 y se restaura al montar", () => {
    const cheer = cheerIn(10_000);
    const first = mount("S", cheer, 4);
    prime();
    expect(sessionStorage.getItem("gs.cheerPeak.S.7")).toBeNull();
    clap("u1");
    advance(100);
    expect(first.result.current?.peak).toBe(20);
    expect(sessionStorage.getItem("gs.cheerPeak.S.7")).toBe("20");
    expect(sessionStorage.length).toBe(1);
    first.unmount();
    const again = mount("S", cheer, 4);
    expect(again.result.current).toEqual({ level: 0, peak: 20, running: true });
    again.unmount();

    // Tras una recarga solo queda lo guardado: sale ya en el primer pintado, por sesión y por ronda.
    sessionStorage.setItem("gs.cheerPeak.R.7", "64");
    sessionStorage.setItem("gs.cheerPeak.R.8", "no es un número");
    sessionStorage.setItem("gs.cheerPeak.R.9", "250");
    sessionStorage.setItem("gs.cheerPeak.R.10", "-3");
    const restored = mount("R", cheerIn(10_000, 7), 4);
    expect(restored.result.current).toEqual({ level: 0, peak: 64, running: true });
    // Un nivel menor no lo baja ni lo reescribe; uno mayor sí.
    prime();
    clap("u1");
    advance(100);
    expect(restored.result.current).toEqual({ level: 20, peak: 64, running: true });
    expect(sessionStorage.getItem("gs.cheerPeak.R.7")).toBe("64");
    for (const uid of ["u2", "u3", "u4"]) clap(uid);
    advance(100);
    expect(restored.result.current).toEqual({ level: 80, peak: 80, running: true });
    expect(sessionStorage.getItem("gs.cheerPeak.R.7")).toBe("80");
    restored.unmount();
    for (const id of [8, 9, 10, 11]) {
      const other = mount("R", cheerIn(10_000, id), 4);
      expect(other.result.current?.peak).toBe(0);
      other.unmount();
    }

    // Recarga con la ronda ya cerrada: el pico guardado, sin suscribirse ni dejar temporizadores.
    listeners.length = 0;
    sessionStorage.setItem("gs.cheerPeak.R.12", "37");
    const closed = mount("R", cheerIn(-1000, 12), 4);
    expect(closed.result.current).toEqual({ level: 0, peak: 37, running: false });
    expect(listeners).toHaveLength(0);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("si sessionStorage lanza al leer o escribir, el medidor funciona y conserva el pico en memoria", () => {
    const getItem = vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new DOMException("denegado", "SecurityError");
    });
    const setItem = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("lleno", "QuotaExceededError");
    });
    const cheer = cheerIn(10_000);
    const first = mount("G", cheer, 4);
    expect(first.result.current).toEqual({ level: 0, peak: 0, running: true });
    prime();
    clap("u1");
    advance(100);
    expect(first.result.current).toEqual({ level: 20, peak: 20, running: true });
    expect(getItem).toHaveBeenCalled();
    expect(setItem).toHaveBeenCalled();
    advance(2500);
    expect(first.result.current).toEqual({ level: 0, peak: 20, running: true });
    // Aunque el componente se desmonte y vuelva (sin recarga), el pico sigue.
    first.unmount();
    const again = mount("G", cheer, 4);
    expect(again.result.current?.peak).toBe(20);
    again.unmount();

    // Sin `sessionStorage` en absoluto, igual.
    vi.restoreAllMocks();
    vi.stubGlobal("sessionStorage", undefined);
    const bare = mount("H", cheerIn(10_000), 4);
    prime();
    clap("u1");
    expect(() => advance(100)).not.toThrow();
    expect(bare.result.current).toEqual({ level: 20, peak: 20, running: true });
  });

  it("repinta solo cuando cambia algún valor, y como mucho a 10 Hz", () => {
    const { result } = mount("I", cheerIn(10_000), 4);
    prime();
    const idle = renders;
    advance(1000);
    expect(renders).toBe(idle); // diez tics sin nada nuevo
    clap("u1");
    clap("u2");
    advance(99);
    expect(renders).toBe(idle); // las muestras no pintan por sí solas
    advance(1);
    expect(renders).toBe(idle + 1);
    expect(result.current?.level).toBe(40);
    advance(1000);
    expect(renders).toBe(idle + 1);
  });
});
