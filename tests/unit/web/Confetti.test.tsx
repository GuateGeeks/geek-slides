// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render } from "@testing-library/react";
import { Confetti, confettiPieces } from "../../../src/components/Confetti";
import { installAnimate, installMatchMedia, REDUCED_MOTION_QUERY } from "../helpers/domShims";

const restores: Array<() => void> = [];

const layerOf = (root: ParentNode) => root.querySelector<HTMLElement>("[data-effect='confetti']");
const piecesOf = (root: ParentNode) => [...root.querySelectorAll<HTMLElement>("[data-effect='confetti'] [data-piece]")];

describe("Confetti", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    for (const restore of restores.splice(0)) restore();
  });

  it("confettiPieces es determinista por id, usa las cinco formas y los cinco tonos, y tamaños entre 10 y 26", () => {
    for (const count of [24, 48]) {
      for (const id of [0, 1, 7, 1_733_300_000_123, -3]) {
        const list = confettiPieces(id, count);
        expect(list).toHaveLength(count);
        expect(confettiPieces(id, count)).toEqual(list);
        expect(new Set(list.map((p) => p.shape))).toEqual(new Set(["dot", "ring", "triangle", "bar", "cross"]));
        expect(new Set(list.map((p) => p.tone))).toEqual(new Set(["primary", "accent", "sky", "success", "pink"]));
        for (const p of list) {
          expect(Number.isInteger(p.size)).toBe(true);
          expect(p.size).toBeGreaterThanOrEqual(10);
          expect(p.size).toBeLessThanOrEqual(26);
          // Posición final en % de la ventana, dentro de ella y lejos del borde inferior del que salen.
          expect(p.x).toBeGreaterThanOrEqual(0);
          expect(p.x).toBeLessThanOrEqual(100);
          expect(p.y).toBeGreaterThanOrEqual(0);
          expect(p.y).toBeLessThanOrEqual(75);
          expect(Number.isFinite(p.turn)).toBe(true);
        }
        // Salen de las dos esquinas, mitad y mitad, y cada lado cae hacia el centro sin cruzar toda la pantalla.
        expect(list.filter((p) => p.fromLeft)).toHaveLength(count / 2);
        expect(list.filter((p) => p.fromLeft).every((p) => p.x <= 60)).toBe(true);
        expect(list.filter((p) => !p.fromLeft).every((p) => p.x >= 40)).toBe(true);
      }
    }
    // Otro id, otra tirada; el id no tiene por qué ser pequeño ni entero.
    expect(confettiPieces(2, 24)).not.toEqual(confettiPieces(1, 24));
    expect(confettiPieces(Number.NaN, 24)).toEqual(confettiPieces(0, 24));
    expect(confettiPieces(1, 0)).toEqual([]);
  });

  it("las piezas caen sobre todo en los márgenes; las que caen en la columna central del texto van tenues", () => {
    // N4: a 26–68 px, las piezas que cruzaban el texto del slide lo tapaban. Ahora el texto queda entre 18 % y 78 %.
    for (const count of [24, 48]) {
      for (const id of [0, 1, 7, 42, 1_733_300_000_123, -3]) {
        const list = confettiPieces(id, count);
        for (const p of list) {
          expect(p.soft, `${id}/${count} x=${p.x}`).toBe(p.x > 18 && p.x < 78);
          if (!p.soft) expect(p.x <= 14 || p.x >= 82, `${id}/${count} x=${p.x}`).toBe(true);
        }
        // Los márgenes mandan: con 48 piezas, 30 van fuera de la columna del texto (15 por lado).
        if (count === 48) {
          expect(list.filter((p) => !p.soft)).toHaveLength(30);
          expect(list.filter((p) => !p.soft && p.fromLeft)).toHaveLength(15);
        } else {
          expect(list.filter((p) => !p.soft).length).toBeGreaterThanOrEqual(count / 2);
        }
        // Siguen saliendo de su esquina: las de la izquierda caen en la mitad izquierda y al revés.
        expect(list.filter((p) => p.fromLeft).every((p) => p.x <= 56)).toBe(true);
        expect(list.filter((p) => !p.fromLeft).every((p) => p.x >= 40)).toBe(true);
      }
    }
  });

  it("las piezas tenues llevan opacity-50 quietas y vuelan a 0.5; las demás, opacas", () => {
    const expected = confettiPieces(1_733_300_000_123, 48);
    expect(expected.some((p) => p.soft)).toBe(true);
    // Sin Web Animations API (y con movimiento reducido): la clase, sin estilo en línea.
    const bare = render(<Confetti effectId={1_733_300_000_123} pieces={48} onDone={() => undefined} />);
    piecesOf(bare.container).forEach((el, i) => {
      expect(el.className.split(" ").includes("opacity-50"), `pieza ${i}`).toBe(expected[i]!.soft);
      expect(el.style.opacity).toBe("");
    });
    bare.unmount();
    // En vuelo: la animación fija la opacidad de cada fotograma, así que la tenue vuela a 0.5 hasta desvanecerse.
    const animate = installAnimate();
    restores.push(animate.restore);
    const { container } = render(<Confetti effectId={1_733_300_000_123} pieces={48} onDone={() => undefined} />);
    const drawn = piecesOf(container);
    for (const call of animate.calls) {
      const i = drawn.indexOf(call.target as HTMLElement);
      const frames = call.keyframes as Record<string, unknown>[];
      const alpha = expected[i]!.soft ? 0.5 : 1;
      expect(frames.slice(0, -1).map((f) => f.opacity)).toEqual([alpha, alpha]);
      expect(frames.at(-1)?.opacity).toBe(0);
    }
  });

  it("la capa es fija, aria-hidden, sin eventos de puntero y lleva data-effect", () => {
    const { container } = render(<Confetti effectId={1} pieces={24} onDone={() => undefined} />);
    const layer = layerOf(container);
    expect(layer).not.toBeNull();
    expect(layer?.getAttribute("aria-hidden")).toBe("true");
    const cls = layer?.className.split(" ") ?? [];
    for (const c of ["fixed", "inset-0", "pointer-events-none"]) expect(cls).toContain(c);
    // Decorativa: ni texto, ni imágenes, ni nada que reciba foco.
    expect(layer?.textContent).toBe("");
    expect(layer?.querySelector("img, button, a, [tabindex], [role]")).toBeNull();
    expect(container.querySelectorAll("[data-effect]")).toHaveLength(1);
  });

  it("24 o 48 piezas; volver a pintar no cambia el marcado", () => {
    const small = render(<Confetti effectId={5} pieces={24} onDone={() => undefined} />);
    expect(piecesOf(small.container)).toHaveLength(24);
    const before = small.container.innerHTML;
    small.rerender(<Confetti effectId={5} pieces={24} onDone={() => undefined} />);
    expect(small.container.innerHTML).toBe(before);
    small.unmount();

    const big = render(<Confetti effectId={5} pieces={48} onDone={() => undefined} />);
    expect(piecesOf(big.container)).toHaveLength(48);
    // Cada pieza lleva su forma y su tono de token; nada de colores sueltos.
    const expected = confettiPieces(5, 48);
    piecesOf(big.container).forEach((el, i) => {
      expect(el.getAttribute("data-shape")).toBe(expected[i]?.shape);
      expect(el.className).toMatch(new RegExp(`(bg|border)-${expected[i]?.tone}( |$)`));
      expect(el.style.left).toBe(`${expected[i]?.x}%`);
      expect(el.style.top).toBe(`${expected[i]?.y}%`);
    });
  });

  it("el tamaño de cada pieza se multiplica por --confetti-scale (1 si nadie la fija; el proyector la sube)", () => {
    const { container } = render(<Confetti effectId={6} pieces={48} onDone={() => undefined} />);
    const expected = confettiPieces(6, 48);
    piecesOf(container).forEach((el, i) => {
      const piece = expected[i]!;
      const height = piece.shape === "bar" ? Math.round(piece.size * 0.4) : piece.size;
      expect(el.style.width).toBe(`calc(${piece.size}px * var(--confetti-scale, 1))`);
      expect(el.style.height).toBe(`calc(${height}px * var(--confetti-scale, 1))`);
    });
    // la escala no añade piezas: siguen siendo 48 como mucho (spec 14)
    expect(piecesOf(container)).toHaveLength(48);
  });

  it("se quita sola a los 1420 ms (epic + slow + 100) sin depender de animationend", () => {
    const onDone = vi.fn();
    const { container, rerender } = render(<Confetti effectId={9} pieces={24} onDone={() => onDone()} />);
    act(() => {
      vi.advanceTimersByTime(700);
    });
    // Un render del anfitrión (con otra función en línea) no reinicia la cuenta.
    rerender(<Confetti effectId={9} pieces={24} onDone={() => onDone()} />);
    act(() => {
      vi.advanceTimersByTime(719);
    });
    expect(onDone).not.toHaveBeenCalled();
    expect(layerOf(container)).not.toBeNull();
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(layerOf(container)).toBeNull();
    act(() => {
      vi.advanceTimersByTime(5_000);
    });
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("desmontada antes de tiempo no avisa, y otro effectId vuelve a lanzarla", () => {
    const onDone = vi.fn();
    const first = render(<Confetti effectId={1} pieces={24} onDone={onDone} />);
    first.unmount();
    act(() => {
      vi.advanceTimersByTime(5_000);
    });
    expect(onDone).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);

    const { container, rerender } = render(<Confetti effectId={1} pieces={24} onDone={onDone} />);
    act(() => {
      vi.advanceTimersByTime(1_420);
    });
    expect(layerOf(container)).toBeNull();
    rerender(<Confetti effectId={2} pieces={24} onDone={onDone} />);
    expect(piecesOf(container)).toHaveLength(24);
    act(() => {
      vi.advanceTimersByTime(1_420);
    });
    expect(onDone).toHaveBeenCalledTimes(2);
    expect(layerOf(container)).toBeNull();
  });

  it("con movimiento reducido las piezas nacen en su posición final y se quitan a los 900 ms, sin llamar a animate", () => {
    const media = installMatchMedia({ [REDUCED_MOTION_QUERY]: true });
    const animate = installAnimate();
    restores.push(media.restore, animate.restore);
    const onDone = vi.fn();
    const { container } = render(<Confetti effectId={3} pieces={48} onDone={onDone} />);
    expect(animate.calls).toHaveLength(0);
    const expected = confettiPieces(3, 48);
    const drawn = piecesOf(container);
    expect(drawn).toHaveLength(48);
    drawn.forEach((el, i) => {
      expect(el.style.left).toBe(`${expected[i]?.x}%`);
      expect(el.style.top).toBe(`${expected[i]?.y}%`);
      expect(el.style.opacity).toBe("");
      expect(el.className).not.toMatch(/animate-|transition/);
    });
    act(() => {
      vi.advanceTimersByTime(899);
    });
    expect(onDone).not.toHaveBeenCalled();
    expect(layerOf(container)).not.toBeNull();
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(layerOf(container)).toBeNull();
    expect(animate.calls).toHaveLength(0);
  });

  it("sin Element.animate no lanza; con él solo anima transform y opacity", () => {
    expect("animate" in Element.prototype).toBe(false);
    const bare = render(<Confetti effectId={4} pieces={24} onDone={() => undefined} />);
    expect(piecesOf(bare.container)).toHaveLength(24);
    bare.unmount();

    const animate = installAnimate();
    restores.push(animate.restore);
    const { container } = render(<Confetti effectId={4} pieces={48} onDone={() => undefined} />);
    expect(animate.calls).toHaveLength(48);
    expect(new Set(animate.calls.map((c) => c.target))).toEqual(new Set(piecesOf(container)));
    for (const call of animate.calls) {
      const frames = call.keyframes as Record<string, unknown>[];
      expect(Array.isArray(frames)).toBe(true);
      for (const frame of frames) {
        expect(Object.keys(frame).filter((k) => !["transform", "opacity", "offset", "easing"].includes(k))).toEqual([]);
      }
      // Sale de una esquina inferior (desplazada), llega a su sitio y termina invisible.
      expect(String(frames[0]?.transform)).toMatch(/translate\(-?[\d.]+vw, [\d.]+vh\)/);
      expect(frames.at(-1)?.opacity).toBe(0);
      const options = call.options as { duration: number; fill: string; iterations?: number };
      expect(options.duration).toBe(1_320);
      expect(options.fill).toBe("both");
      expect(options.iterations ?? 1).toBe(1);
    }
  });
});
