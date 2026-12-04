// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, renderHook } from "@testing-library/react";

type Child = { key: string | null; val: () => unknown };
type Listener = { kind: "added" | "changed"; path: string; next: (snap: Child) => void; unsub: ReturnType<typeof vi.fn> };
const clock = vi.hoisted(() => ({ offsetMs: 0 }));
const listeners = vi.hoisted(() => [] as Listener[]);
vi.mock("firebase/database", () => {
  const listen = (kind: Listener["kind"]) => (r: { path: string }, next: Listener["next"]) => {
    const unsub = vi.fn();
    listeners.push({ kind, path: r.path, next, unsub });
    return unsub;
  };
  return {
    ref: (_db: unknown, path: string) => ({ path }),
    onChildAdded: listen("added"),
    onChildChanged: listen("changed"),
  };
});
vi.mock("../../../src/lib/firebase", () => ({ rtdb: {} }));
vi.mock("../../../src/lib/serverClock", () => ({
  startServerClock: () => undefined,
  serverNow: () => Date.now() + clock.offsetMs,
  isServerClockSettled: () => true,
  isRealtimeConnected: () => true,
}));

import { useReactionStream } from "../../../src/features/projector/useReactionStream";
import type { ReactionIndex } from "../../../src/lib/live";

const T0 = Date.UTC(2026, 11, 4, 15, 0, 0);
const onReaction = vi.fn<(e: ReactionIndex) => void>();
let full = false;
const isFull = () => full;

const live = () => listeners.filter((l) => l.unsub.mock.calls.length === 0);
/** Entrega un hijo por el oyente vivo de ese tipo, como hace el SDK: sin `act` (el gancho no toca estado). */
function deliver(kind: Listener["kind"], uid: string, value: unknown) {
  const listener = live().find((l) => l.kind === kind);
  if (!listener) throw new Error(`sin oyente ${kind}`);
  listener.next({ key: uid, val: () => value });
}
/** Una reacción válida y reciente del `uid`, sellada con la hora de servidor de ahora. */
const react = (uid: string, e: unknown = 0, kind: Listener["kind"] = "changed") =>
  deliver(kind, uid, { e, at: Date.now() + clock.offsetMs });
const seen = () => onReaction.mock.calls.map(([e]) => e);

function mount(active = true, sessionId = "S") {
  return renderHook(({ a, sid, cb }: { a: boolean; sid: string; cb: (e: ReactionIndex) => void }) => useReactionStream(sid, a, cb, isFull), {
    initialProps: { a: active, sid: sessionId, cb: onReaction as (e: ReactionIndex) => void },
  });
}

/** Lleva los dos relojes (el de pared y el monótono) a `ms` después de T0. */
function goTo(ms: number) {
  const delta = T0 + ms - Date.now();
  if (delta < 0) throw new Error("el tiempo no retrocede");
  vi.advanceTimersByTime(delta);
}

function setVisibility(state: "visible" | "hidden") {
  Object.defineProperty(document, "visibilityState", { configurable: true, get: () => state });
}

beforeEach(() => {
  clock.offsetMs = 0;
  listeners.length = 0;
  onReaction.mockReset();
  full = false;
  vi.useFakeTimers();
  vi.setSystemTime(T0);
});
afterEach(() => {
  cleanup();
  Reflect.deleteProperty(document, "visibilityState");
  vi.useRealTimers();
});

describe("useReactionStream", () => {
  it("useReactionStream: no se suscribe con active falso y se desuscribe al apagarse", () => {
    const { rerender, unmount } = mount(false);
    expect(listeners).toHaveLength(0);

    rerender({ a: true, sid: "S", cb: onReaction });
    expect(listeners.map((l) => [l.kind, l.path]).sort()).toEqual([
      ["added", "liveSessions/S/reactions"],
      ["changed", "liveSessions/S/reactions"],
    ]);
    react("u1", 2, "added");
    react("u2", 4, "changed");
    expect(seen()).toEqual([2, 4]);

    // Otra función entre pintados no vuelve a suscribir, y se llama a la última.
    const other = vi.fn<(e: ReactionIndex) => void>();
    rerender({ a: true, sid: "S", cb: other });
    expect(listeners).toHaveLength(2);
    react("u3", 1);
    expect(other).toHaveBeenCalledWith(1);
    expect(onReaction).toHaveBeenCalledTimes(2);

    rerender({ a: false, sid: "S", cb: onReaction });
    expect(listeners.every((l) => l.unsub.mock.calls.length === 1)).toBe(true);
    expect(live()).toHaveLength(0);

    // Encender otra vez vuelve a escuchar; otra sesión cambia de ruta; desmontar suelta todo.
    rerender({ a: true, sid: "S", cb: onReaction });
    expect(live()).toHaveLength(2);
    rerender({ a: true, sid: "S2", cb: onReaction });
    expect(live().map((l) => l.path)).toEqual(["liveSessions/S2/reactions", "liveSessions/S2/reactions"]);
    unmount();
    expect(live()).toHaveLength(0);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("descarta e fuera de 0..4 o no entero, at no numérico y |serverNow() - at| > 5000", () => {
    clock.offsetMs = -90_000; // el reloj del dispositivo va minuto y medio adelantado: manda el de servidor
    mount();
    const now = Date.now() + clock.offsetMs;
    const bad: unknown[] = [
      null,
      "hola",
      7,
      [],
      { at: now },
      { e: 5, at: now },
      { e: -1, at: now },
      { e: 1.5, at: now },
      { e: "1", at: now },
      { e: Number.NaN, at: now },
      { e: 1 },
      { e: 1, at: String(now) },
      { e: 1, at: null },
      { e: 1, at: Number.NaN },
      { e: 1, at: now - 5001 },
      { e: 1, at: now + 5001 },
      { e: 1, at: Date.now() }, // sellada con el reloj del dispositivo: 90 s de diferencia
    ];
    bad.forEach((value, i) => deliver(i % 2 === 0 ? "added" : "changed", `malo${i}`, value));
    expect(onReaction).not.toHaveBeenCalled();
    // Un hijo sin clave tampoco.
    live()[0]!.next({ key: null, val: () => ({ e: 1, at: now }) });
    expect(onReaction).not.toHaveBeenCalled();

    // En el borde de la antigüedad sí pasa, hacia atrás y hacia delante, y los cinco índices valen.
    deliver("added", "viejo", { e: 0, at: now - 5000 });
    deliver("changed", "adelantado", { e: 4, at: now + 5000 });
    deliver("changed", "a", { e: 1, at: now });
    deliver("changed", "b", { e: 2, at: now });
    deliver("changed", "c", { e: 3, at: now });
    expect(seen()).toEqual([0, 4, 1, 2, 3]);
  });

  it("descarta todo con la pestaña oculta y cuando isFull() es verdadero", () => {
    mount();
    setVisibility("hidden");
    react("u1", 1);
    react("u2", 2, "added");
    expect(onReaction).not.toHaveBeenCalled();
    setVisibility("visible");
    // Lo descartado no gastó el turno de esa persona: su siguiente reacción sale en el acto.
    vi.advanceTimersByTime(100);
    react("u1", 3);
    expect(seen()).toEqual([3]);

    full = true;
    react("u3", 0);
    react("u4", 4, "added");
    expect(seen()).toEqual([3]);
    full = false;
    vi.advanceTimersByTime(100);
    react("u3", 2);
    expect(seen()).toEqual([3, 2]);
  });

  it("por uid: como mucho una cada 600 ms y ráfaga de 5 que recupera una cada 2000 ms", () => {
    mount();
    const tryAt = (ms: number) => {
      goTo(ms);
      const before = onReaction.mock.calls.length;
      react("u1", 1);
      return onReaction.mock.calls.length > before;
    };
    // Una cada 600 ms.
    expect(tryAt(0)).toBe(true);
    expect(tryAt(1)).toBe(false);
    expect(tryAt(599)).toBe(false);
    expect(tryAt(600)).toBe(true);
    // La ráfaga: cinco fichas más lo recuperado mientras se gastan (una cada 2000 ms).
    expect(tryAt(1200)).toBe(true);
    expect(tryAt(1800)).toBe(true);
    expect(tryAt(2400)).toBe(true);
    expect(tryAt(3000)).toBe(true); // 5 fichas + 1,5 recuperadas en 3 s: quedan 0,5
    expect(tryAt(3600)).toBe(false); // 0,8 fichas
    expect(tryAt(3999)).toBe(false);
    expect(tryAt(4000)).toBe(true); // justo una ficha
    expect(tryAt(5999)).toBe(false);
    expect(tryAt(6000)).toBe(true);
    // Machacando cada 100 ms durante un minuto: 30 por minuto, ni una más.
    onReaction.mockClear();
    for (let ms = 6100; ms <= 66_000; ms += 100) tryAt(ms);
    expect(onReaction).toHaveBeenCalledTimes(30);
    // Otra persona no paga por esta.
    goTo(66_001);
    react("u2", 2);
    expect(seen().at(-1)).toBe(2);
    // Tras descansar 10 s vuelve a tener la ráfaga completa, no más.
    onReaction.mockClear();
    for (let ms = 76_001; ms <= 76_001 + 20 * 600; ms += 600) tryAt(ms);
    // 5 fichas + 6 recuperadas en esos 12 s
    expect(onReaction).toHaveBeenCalledTimes(11);
  });

  it("global: como mucho 12 por segundo", () => {
    mount();
    for (let i = 0; i < 20; i++) react(`u${i}`, (i % 5) as ReactionIndex);
    expect(onReaction).toHaveBeenCalledTimes(12);
    goTo(999);
    react("x1");
    expect(onReaction).toHaveBeenCalledTimes(12);
    goTo(1000);
    for (let i = 0; i < 20; i++) react(`v${i}`);
    expect(onReaction).toHaveBeenCalledTimes(24);
    // Repartidas: nunca más de 12 en ningún segundo.
    onReaction.mockClear();
    const at: number[] = [];
    onReaction.mockImplementation(() => void at.push(Date.now()));
    for (let ms = 5000; ms < 8000; ms += 25) {
      goTo(ms);
      react(`w${ms}`);
    }
    for (const start of at) expect(at.filter((t) => t >= start && t < start + 1000).length).toBeLessThanOrEqual(12);
    expect(at.length).toBe(36);
  });

  it("onReaction recibe solo el índice (el uid no sale del gancho)", () => {
    const { result } = mount();
    react("uid-secreto-1", 3, "added");
    goTo(700);
    react("uid-secreto-1", 4, "changed");
    react("uid-secreto-2", 0, "changed");
    expect(onReaction).toHaveBeenCalledTimes(3);
    expect(onReaction.mock.calls.every((c) => c.length === 1)).toBe(true);
    expect(onReaction.mock.calls.every(([e]) => typeof e === "number")).toBe(true);
    expect(JSON.stringify(onReaction.mock.calls)).not.toContain("uid-secreto");
    expect(result.current).toBeUndefined();
  });
});
