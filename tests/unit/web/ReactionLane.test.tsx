// @vitest-environment jsdom
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render } from "@testing-library/react";
import { REDUCED_MOTION_QUERY, installAnimate, installMatchMedia } from "../helpers/domShims";
import { MAX_FLOATERS, REACTIONS, type ReactionIndex } from "../../../src/lib/live";

/*
 * Carril de reacciones del proyector (spec 10.3 y 8.2 «flotar»). El flujo de RTDB se simula: la prueba
 * captura `onReaction` e `isFull` y hace de sala.
 */
const stream = vi.hoisted(() => ({
  calls: [] as { sessionId: string; active: boolean }[],
  onReaction: null as ((e: 0 | 1 | 2 | 3 | 4) => void) | null,
  isFull: null as (() => boolean) | null,
}));
vi.mock("../../../src/features/projector/useReactionStream", () => ({
  useReactionStream: (sessionId: string, active: boolean, onReaction: (e: 0 | 1 | 2 | 3 | 4) => void, isFull: () => boolean) => {
    stream.calls.push({ sessionId, active });
    stream.onReaction = onReaction;
    stream.isFull = isFull;
  },
}));

import { ReactionLane } from "../../../src/features/projector/ReactionLane";

let restores: (() => void)[] = [];
const react = (e: ReactionIndex) => act(() => stream.onReaction!(e));
const lane = () => document.querySelector<HTMLElement>("[data-reaction-lane]")!;
const discs = () => [...document.querySelectorAll<HTMLElement>("[data-reaction]")];

beforeEach(() => {
  vi.useFakeTimers();
  stream.calls = [];
  stream.onReaction = null;
  stream.isFull = null;
});
afterEach(() => {
  cleanup();
  for (const restore of restores.splice(0)) restore();
  vi.useRealTimers();
});

describe("ReactionLane", () => {
  it("el carril es aria-hidden, no recibe eventos de puntero y lleva data-reaction-lane", () => {
    render(<ReactionLane sessionId="S1" active />);
    expect(lane().getAttribute("aria-hidden")).toBe("true");
    expect(lane().className).toContain("pointer-events-none");
    // ocupa la franja reservada a la izquierda del área en vivo
    expect(lane().className).toContain("w-(--reaction-lane)");
    expect(discs()).toHaveLength(0);
    // ni rol ni región viva: las reacciones no se anuncian
    expect(lane().getAttribute("role")).toBeNull();
    expect(document.querySelector("[aria-live]")).toBeNull();
  });

  it("una reacción pinta un disco data-reaction con el emoji de REACTIONS en la fuente de emoji", () => {
    render(<ReactionLane sessionId="S1" active />);
    react(3);
    expect(discs()).toHaveLength(1);
    const disc = discs()[0]!;
    expect(disc.getAttribute("data-reaction")).toBe("3");
    expect(disc.textContent).toBe(REACTIONS[3].emoji);
    expect(disc.className).toContain("font-(family-name:--font-emoji)");
    expect(lane().contains(disc)).toBe(true);
    // disco surface-2 con aro inverse; nunca una imagen
    expect(disc.className).toContain("rounded-full");
    expect(disc.className).toContain("bg-surface-2");
    expect(disc.className).toContain("border-inverse");
    expect(document.querySelector("img")).toBeNull();

    react(0);
    react(4);
    expect(discs().map((d) => d.getAttribute("data-reaction"))).toEqual(["3", "0", "4"]);
    expect(discs().map((d) => d.textContent)).toEqual([REACTIONS[3].emoji, REACTIONS[0].emoji, REACTIONS[4].emoji]);
  });

  it("el disco guarda un margen con el borde físico de la pantalla, también en x = 0 (V-proyector-9)", () => {
    render(<ReactionLane sessionId="S1" active />);
    react(1);
    const classes = discs()[0]!.className.split(/\s+/);
    // la posición parte de un relleno del carril y nunca de su borde: x = 0 queda a --lane-pad del borde
    expect(classes).toContain("[--lane-pad:0.75em]");
    const left = classes.find((c) => c.startsWith("left-["));
    expect(left).toBe("left-[calc(var(--lane-pad)_+_max(0px,100%_-_var(--disc)_-_2*var(--lane-pad))*var(--disc-x))]");
  });

  it("el disco se quita a los 1420 ms por temporizador; con movimiento reducido queda quieto 900 ms y se quita", () => {
    const animate = installAnimate();
    restores.push(animate.restore);
    const first = render(<ReactionLane sessionId="S1" active />);
    react(1);
    // con movimiento: Web Animations API sobre el disco, solo transform, translate, scale y opacity
    expect(animate.calls.length).toBeGreaterThan(0);
    expect(animate.calls.every((call) => call.target === discs()[0])).toBe(true);
    const animated = new Set(animate.calls.flatMap((call) => (call.keyframes as Record<string, unknown>[]).flatMap((frame) => Object.keys(frame))));
    for (const property of animated) expect(["transform", "translate", "scale", "opacity", "offset", "easing"]).toContain(property);
    // ninguna animación dura más que el temporizador que quita el disco, ni se repite
    for (const call of animate.calls) {
      const options = call.options as { duration: number; delay?: number; iterations?: number };
      expect(options.duration + (options.delay ?? 0)).toBeLessThanOrEqual(1320);
      expect(options.iterations ?? 1).toBe(1);
    }
    act(() => vi.advanceTimersByTime(1419));
    expect(discs()).toHaveLength(1);
    act(() => vi.advanceTimersByTime(1));
    expect(discs()).toHaveLength(0);
    expect(vi.getTimerCount()).toBe(0);
    first.unmount();

    // Movimiento reducido: no se anima nada; el disco aparece quieto y se quita a los 900 ms.
    restores.push(installMatchMedia({ [REDUCED_MOTION_QUERY]: true }).restore);
    const calls = animate.calls.length;
    render(<ReactionLane sessionId="S1" active />);
    react(2);
    expect(animate.calls.length).toBe(calls);
    expect(discs()).toHaveLength(1);
    act(() => vi.advanceTimersByTime(899));
    expect(discs()).toHaveLength(1);
    act(() => vi.advanceTimersByTime(1));
    expect(discs()).toHaveLength(0);
  });

  it("sin Web Animations API (jsdom) el disco queda quieto y el temporizador lo quita igual; desmontar no deja temporizadores", () => {
    const { unmount } = render(<ReactionLane sessionId="S1" active />);
    react(0);
    act(() => vi.advanceTimersByTime(700));
    react(1);
    act(() => vi.advanceTimersByTime(720));
    // el primero cumplió sus 1420 ms; el segundo sigue
    expect(discs().map((d) => d.getAttribute("data-reaction"))).toEqual(["1"]);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("isFull() es verdadero con 24 discos y el número 25 no se pinta", () => {
    expect(MAX_FLOATERS).toBe(24);
    render(<ReactionLane sessionId="S1" active />);
    expect(stream.isFull!()).toBe(false);
    // Todas en la misma tarea, antes de que React pinte: la cuenta no depende del render.
    act(() => {
      for (let i = 0; i < 23; i++) stream.onReaction!((i % 5) as ReactionIndex);
      expect(stream.isFull!()).toBe(false);
      stream.onReaction!(4);
      expect(stream.isFull!()).toBe(true);
    });
    expect(discs()).toHaveLength(24);
    expect(stream.isFull!()).toBe(true);
    // Aunque el flujo no preguntara, el carril no pinta la número 25.
    react(0);
    expect(discs()).toHaveLength(24);
    // Al irse los discos vuelve a haber sitio.
    act(() => vi.advanceTimersByTime(1420));
    expect(discs()).toHaveLength(0);
    expect(stream.isFull!()).toBe(false);
    react(2);
    expect(discs()).toHaveLength(1);
  });

  it("pasa active a useReactionStream y, al apagarse, los discos en pantalla terminan su tiempo", () => {
    const { rerender } = render(<ReactionLane sessionId="S1" active />);
    expect(stream.calls.at(-1)).toEqual({ sessionId: "S1", active: true });
    react(0);
    act(() => vi.advanceTimersByTime(400));
    react(3);
    expect(discs()).toHaveLength(2);

    rerender(<ReactionLane sessionId="S1" active={false} />);
    expect(stream.calls.at(-1)).toEqual({ sessionId: "S1", active: false });
    // apagar las reacciones no borra lo que ya flota
    expect(discs()).toHaveLength(2);
    act(() => vi.advanceTimersByTime(1019));
    expect(discs()).toHaveLength(2);
    act(() => vi.advanceTimersByTime(1));
    expect(discs().map((d) => d.getAttribute("data-reaction"))).toEqual(["3"]);
    act(() => vi.advanceTimersByTime(400));
    expect(discs()).toHaveLength(0);
    // el carril sigue en el DOM, vacío
    expect(lane()).toBeTruthy();
  });

  it("cada disco nace dentro del carril: tamaño entre los dos topes y altura en el 80 % inferior", () => {
    const random = vi.spyOn(Math, "random");
    render(<ReactionLane sessionId="S1" active />);
    for (const value of [0, 0.5, 0.999]) {
      random.mockReturnValue(value);
      react(0);
    }
    random.mockRestore();
    for (const disc of discs()) {
      const scale = Number(disc.style.getPropertyValue("--disc-scale"));
      const x = Number(disc.style.getPropertyValue("--disc-x"));
      const y = Number(disc.style.getPropertyValue("--disc-y"));
      // de clamp(3rem, 3.2vw, 4rem) a clamp(4.5rem, 4.8vw, 6rem): el segundo es 1.5 veces el primero
      expect(scale).toBeGreaterThanOrEqual(1);
      expect(scale).toBeLessThanOrEqual(1.5);
      for (const fraction of [x, y]) {
        expect(fraction).toBeGreaterThanOrEqual(0);
        expect(fraction).toBeLessThanOrEqual(1);
      }
    }
    expect(Number(discs()[0]!.style.getPropertyValue("--disc-scale"))).toBe(1);
  });
});
