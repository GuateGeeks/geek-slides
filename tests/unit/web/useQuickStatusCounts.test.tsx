// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, renderHook } from "@testing-library/react";

type Snap = { val: () => unknown };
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

import { useQuickStatusCounts } from "../../../src/features/presenter/useQuickStatusCounts";

const ZEROS = { pregunta: 0, perdido: 0, listo: 0 };
let stamp = 1_700_000_000_000;
const node = (s: string, h = 0, v = 0) => ({ s, h, v, at: stamp++ });
const emit = (value: unknown, listener = listeners.at(-1)!) => act(() => listener.next({ val: () => value }));
const advance = (ms: number) => act(() => void vi.advanceTimersByTime(ms));

type Props = { sid: string; h: number; v: number; active: boolean };
let renders = 0;
/** Lo que el gancho devolvió en cada pintado, también en los que React descarta enseguida. */
let painted: { props: Props; totals: { pregunta: number; perdido: number; listo: number } }[] = [];
function mount(initial: Partial<Props> = {}) {
  return renderHook(
    (p: Props) => {
      renders++;
      const totals = useQuickStatusCounts(p.sid, p.h, p.v, p.active);
      painted.push({ props: p, totals });
      return totals;
    },
    { initialProps: { sid: "S", h: 0, v: 0, active: true, ...initial } },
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

describe("useQuickStatusCounts", () => {
  it("useQuickStatusCounts: inactivo no se suscribe y devuelve ceros", () => {
    const { result, rerender, unmount } = mount({ active: false });
    expect(result.current).toEqual(ZEROS);
    expect(listeners).toHaveLength(0);
    expect(vi.getTimerCount()).toBe(0);

    rerender({ sid: "S", h: 0, v: 0, active: true });
    expect(listeners).toHaveLength(1);
    expect(listeners[0]!.path).toBe("liveSessions/S/status");
    expect(result.current).toEqual(ZEROS);
    emit({ a: node("perdido"), b: node("listo") });
    expect(result.current).toEqual({ pregunta: 0, perdido: 1, listo: 1 });

    // Al apagarse (la sesión termina) suelta el oyente y vuelve a ceros, sin temporizadores colgando.
    rerender({ sid: "S", h: 0, v: 0, active: false });
    expect(listeners[0]!.unsub).toHaveBeenCalledTimes(1);
    expect(result.current).toEqual(ZEROS);
    expect(vi.getTimerCount()).toBe(0);

    // Al volver a encenderse no enseña lo de antes mientras llega la primera instantánea.
    rerender({ sid: "S", h: 0, v: 0, active: true });
    expect(listeners).toHaveLength(2);
    expect(result.current).toEqual(ZEROS);
    unmount();
    expect(listeners[1]!.unsub).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("confirma al estado como mucho cada 500 ms y solo si cambió algún número", () => {
    const { result } = mount();
    const base = renders;
    // La primera instantánea sale en el acto.
    emit({ a: node("perdido") });
    expect(result.current).toEqual({ pregunta: 0, perdido: 1, listo: 0 });
    expect(renders).toBe(base + 1);

    // Tres más dentro de los 500 ms: un solo pintado, al cerrarse la ventana, con la última.
    advance(100);
    emit({ a: node("perdido"), b: node("perdido") });
    advance(100);
    emit({ a: node("perdido"), b: node("perdido"), c: node("listo") });
    advance(100);
    emit({ a: node("perdido"), b: node("pregunta"), c: node("listo") });
    advance(199);
    expect(result.current).toEqual({ pregunta: 0, perdido: 1, listo: 0 });
    expect(renders).toBe(base + 1);
    advance(1);
    expect(result.current).toEqual({ pregunta: 1, perdido: 1, listo: 1 });
    expect(renders).toBe(base + 2);

    // La ventana vuelve a contar desde ese pintado.
    advance(100);
    emit({ a: node("listo"), b: node("pregunta"), c: node("listo") });
    advance(399);
    expect(renders).toBe(base + 2);
    advance(1);
    expect(result.current).toEqual({ pregunta: 1, perdido: 0, listo: 2 });
    expect(renders).toBe(base + 3);

    // Pasada la ventana sin novedades, la siguiente vuelve a salir en el acto.
    advance(2000);
    expect(renders).toBe(base + 3);
    emit({ a: node("listo"), b: node("listo"), c: node("listo") });
    expect(result.current).toEqual({ pregunta: 0, perdido: 0, listo: 3 });
    expect(renders).toBe(base + 4);

    // Mismos números (otros sellos, otras personas, alguien en «ninguno»): no se pinta, ni ahora ni después.
    advance(2000);
    const same = result.current;
    emit({ x: node("listo"), y: node("listo"), z: node("listo"), w: node("ninguno") });
    advance(2000);
    emit({ x: node("listo"), y: node("listo"), z: node("listo"), w: "roto" });
    advance(2000);
    expect(renders).toBe(base + 4);
    expect(result.current).toBe(same);

    // Un cambio que se deshace dentro de la ventana tampoco pinta.
    emit({ x: node("listo"), y: node("listo") });
    expect(renders).toBe(base + 5);
    advance(100);
    emit({ x: node("listo") });
    advance(100);
    emit({ x: node("listo"), y: node("listo") });
    advance(2000);
    expect(renders).toBe(base + 5);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("al cambiar (h, v) recalcula con la última instantánea sin volver a suscribirse", () => {
    const { result, rerender } = mount({ h: 2, v: 0 });
    emit({
      a: node("perdido", 2, 0),
      b: node("perdido", 2, 0),
      c: node("listo", 3, 0),
      d: node("pregunta", 2, 1),
    });
    expect(result.current).toEqual({ pregunta: 0, perdido: 2, listo: 0 });

    // Cambio de slide: en el mismo pintado, sin instantánea nueva.
    rerender({ sid: "S", h: 3, v: 0, active: true });
    expect(result.current).toEqual({ pregunta: 0, perdido: 0, listo: 1 });
    rerender({ sid: "S", h: 2, v: 1, active: true });
    expect(result.current).toEqual({ pregunta: 1, perdido: 0, listo: 0 });
    // Un slide donde nadie marcó nada: ceros.
    rerender({ sid: "S", h: 4, v: 0, active: true });
    expect(result.current).toEqual(ZEROS);
    // Volver a uno ya visitado: sus estados vuelven a contar.
    rerender({ sid: "S", h: 2, v: 0, active: true });
    expect(result.current).toEqual({ pregunta: 0, perdido: 2, listo: 0 });
    expect(listeners).toHaveLength(1);
    expect(listeners[0]!.unsub).not.toHaveBeenCalled();

    // «Limpiar»: el nodo desaparece y todo cae a cero.
    vi.advanceTimersByTime(1000);
    emit(null);
    expect(result.current).toEqual(ZEROS);
    rerender({ sid: "S", h: 3, v: 0, active: true });
    expect(result.current).toEqual(ZEROS);
  });

  it("otra sesión vuelve a suscribir y no enseña los conteos de la anterior; un error deja ceros", () => {
    const { result, rerender } = mount();
    emit({ a: node("perdido") });
    expect(result.current.perdido).toBe(1);
    rerender({ sid: "S2", h: 0, v: 0, active: true });
    expect(result.current).toEqual(ZEROS);
    expect(listeners[0]!.unsub).toHaveBeenCalledTimes(1);
    expect(listeners[1]!.path).toBe("liveSessions/S2/status");
    emit({ a: node("listo"), b: node("listo") });
    expect(result.current).toEqual({ pregunta: 0, perdido: 0, listo: 2 });
    // Ni un solo pintado mezcló los conteos de una sesión con otra, ni enseñó algo estando apagado.
    rerender({ sid: "S2", h: 0, v: 0, active: false });
    rerender({ sid: "S2", h: 0, v: 0, active: true });
    expect(painted.filter((p) => p.props.sid === "S2" && p.totals.perdido > 0)).toEqual([]);
    expect(painted.filter((p) => !p.props.active && p.totals.listo > 0)).toEqual([]);
    expect(result.current).toEqual(ZEROS);
    emit({ a: node("listo"), b: node("listo") });
    // Dentro de la ventana, un error no espera: ceros ya.
    advance(100);
    act(() => listeners.at(-1)!.fail(new Error("PERMISSION_DENIED")));
    expect(result.current).toEqual(ZEROS);
  });

  it("lo que devuelve son tres números: nada de la instantánea cruda", () => {
    const { result } = mount();
    emit({ "uid-secreto-1": node("perdido"), "uid-secreto-2": node("pregunta") });
    expect(Object.keys(result.current).sort()).toEqual(["listo", "perdido", "pregunta"]);
    expect(JSON.stringify(result.current)).toBe('{"pregunta":1,"perdido":1,"listo":0}');
  });
});
