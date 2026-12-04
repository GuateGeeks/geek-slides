// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, renderHook } from "@testing-library/react";

type Child = { hasChildren: () => boolean };
type Snap = { forEach: (cb: (child: Child) => boolean | void) => void };
type Listener = { path: string; next: (snap: Snap) => void; fail: (err: Error) => void; unsub: ReturnType<typeof vi.fn> };
const listeners = vi.hoisted(() => [] as Listener[]);
vi.mock("firebase/database", () => ({
  ref: (_db: unknown, path: string) => ({ path }),
  onValue: (r: { path: string }, next: Listener["next"], fail: Listener["fail"]) => {
    const unsub = vi.fn();
    listeners.push({ path: r.path, next, fail, unsub });
    return unsub;
  },
}));
vi.mock("../../../src/lib/firebase", () => ({ rtdb: {} }));

import { usePresenceCount } from "../../../src/features/presenter/usePresenceCount";

/** Instantánea de `presence`: por cada persona, cuántas conexiones tiene. */
const presence = (connections: number[]): Snap => ({
  forEach: (cb) => connections.forEach((n) => void cb({ hasChildren: () => n > 0 })),
});
const emit = (connections: number[], listener = listeners.at(-1)!) => act(() => listener.next(presence(connections)));
const advance = (ms: number) => act(() => void vi.advanceTimersByTime(ms));

let renders = 0;
/** Lo que el gancho devolvió en cada pintado, también en los que React descarta enseguida. */
let painted: { sid: string; count: number }[] = [];
function mount(sid = "S") {
  return renderHook(
    (p: { sid: string }) => {
      renders++;
      const count = usePresenceCount(p.sid);
      painted.push({ sid: p.sid, count });
      return count;
    },
    { initialProps: { sid } },
  );
}

beforeEach(() => {
  listeners.length = 0;
  renders = 0;
  painted = [];
  vi.useFakeTimers();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("usePresenceCount", () => {
  it("usePresenceCount cuenta los uid con al menos una conexión y confirma como mucho cada 500 ms; un error lo deja en 0", () => {
    const { result, unmount } = mount();
    expect(result.current).toBe(0);
    expect(listeners).toHaveLength(1);
    expect(listeners[0]!.path).toBe("liveSessions/S/presence");
    const base = renders;

    // Tres personas: una con dos pestañas cuenta una vez; una sin conexiones no cuenta.
    emit([1, 2, 0, 1]);
    expect(result.current).toBe(3);
    expect(renders).toBe(base + 1);

    // Una ráfaga de entradas (la sala escaneando el QR): un pintado por ventana, con la última cuenta.
    for (let people = 4; people <= 8; people++) {
      advance(50);
      emit(Array.from({ length: people }, () => 1));
    }
    advance(249);
    expect(result.current).toBe(3);
    expect(renders).toBe(base + 1);
    advance(1);
    expect(result.current).toBe(8);
    expect(renders).toBe(base + 2);

    // La ventana vuelve a contar desde ese pintado.
    advance(100);
    emit(Array.from({ length: 12 }, () => 1));
    advance(399);
    expect(result.current).toBe(8);
    advance(1);
    expect(result.current).toBe(12);
    expect(renders).toBe(base + 3);

    // La misma cuenta (alguien abre otra pestaña) no pinta; tras la ventana, un cambio sale en el acto.
    advance(2000);
    emit([...Array.from({ length: 11 }, () => 1), 2]);
    advance(2000);
    expect(renders).toBe(base + 3);
    emit([1, 1]);
    expect(result.current).toBe(2);
    expect(renders).toBe(base + 4);

    // Un error (permiso retirado) lo deja en 0 sin esperar, y lo pendiente no lo resucita.
    advance(100);
    emit([1, 1, 1]);
    act(() => listeners[0]!.fail(new Error("PERMISSION_DENIED")));
    expect(result.current).toBe(0);
    advance(2000);
    expect(result.current).toBe(0);

    unmount();
    expect(listeners[0]!.unsub).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("otra sesión empieza en 0 y escucha su ruta; desmontar con un pintado pendiente no deja temporizadores", () => {
    const { result, rerender, unmount } = mount("S1");
    emit([1, 1, 1]);
    expect(result.current).toBe(3);
    rerender({ sid: "S2" });
    expect(result.current).toBe(0);
    expect(listeners[0]!.unsub).toHaveBeenCalledTimes(1);
    expect(listeners[1]!.path).toBe("liveSessions/S2/presence");
    // Ni un solo pintado enseñó la cuenta de la sesión anterior.
    expect(painted.filter((p) => p.sid === "S2" && p.count !== 0)).toEqual([]);
    emit([1]);
    expect(result.current).toBe(1);
    advance(100);
    emit([1, 1]);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });
});
