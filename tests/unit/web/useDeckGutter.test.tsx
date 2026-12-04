// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render } from "@testing-library/react";
import { installResizeObserver } from "../helpers/domShims";
import { useDeckGutter } from "../../../src/features/projector/useDeckGutter";

/*
 * Margen derecho del slide escalado dentro del contenedor del deck (spec 9.10). jsdom no hace layout: los
 * rectángulos se simulan, y los fotogramas se guardan en una cola para ejecutarlos a mano.
 */

let restores: (() => void)[] = [];
let frames = new Map<number, FrameRequestCallback>();
let nextFrame = 1;
let cancelled: number[] = [];

/** Ejecuta los fotogramas pendientes (los que se pidan mientras tanto quedan para la siguiente vuelta). */
function flushFrames() {
  const pending = [...frames.values()];
  frames = new Map();
  act(() => {
    for (const frame of pending) frame(performance.now());
  });
}

/** Deja pasar las microtareas: ahí entrega jsdom los avisos de `MutationObserver`. */
async function settle() {
  await act(async () => {
    await Promise.resolve();
  });
}

function rect(right: number): DOMRect {
  return { x: 0, y: 0, left: 0, top: 0, right, bottom: 700, width: right, height: 700, toJSON: () => ({}) } as DOMRect;
}

let shown: number[] = [];
function Probe({ deck }: { deck: boolean }) {
  const { ref, gutterPx } = useDeckGutter();
  shown.push(gutterPx);
  return (
    <div>
      <output>{gutterPx}</output>
      {deck ? <div ref={ref} data-deck="" /> : null}
    </div>
  );
}

const deckOf = (container: HTMLElement) => container.querySelector<HTMLElement>("[data-deck]")!;
const valueOf = (container: HTMLElement) => Number(container.querySelector("output")!.textContent);

/** Añade `.reveal > .slides` al contenedor, con el borde derecho indicado. */
function addSlides(deck: HTMLElement, right: number): HTMLElement {
  const reveal = document.createElement("div");
  reveal.className = "reveal";
  const slides = document.createElement("div");
  slides.className = "slides";
  slides.getBoundingClientRect = () => rect(right);
  reveal.appendChild(slides);
  deck.appendChild(reveal);
  return slides;
}

beforeEach(() => {
  frames = new Map();
  nextFrame = 1;
  cancelled = [];
  shown = [];
  vi.spyOn(window, "requestAnimationFrame").mockImplementation((callback) => {
    const id = nextFrame++;
    frames.set(id, callback);
    return id;
  });
  vi.spyOn(window, "cancelAnimationFrame").mockImplementation((id) => {
    cancelled.push(id);
    frames.delete(id);
  });
});
afterEach(() => {
  cleanup();
  for (const restore of restores.splice(0)) restore();
  vi.restoreAllMocks();
});

describe("useDeckGutter", () => {
  it("mide borde derecho del contenedor − borde derecho de .reveal .slides", async () => {
    restores.push(installResizeObserver().restore);
    const { container } = render(<Probe deck />);
    const deck = deckOf(container);
    deck.getBoundingClientRect = () => rect(1280);
    addSlides(deck, 1050);
    await settle();
    flushFrames();
    expect(valueOf(container)).toBe(230);
  });

  it("0 si no hay .slides o no existe ResizeObserver", async () => {
    // Sin ResizeObserver (jsdom): no se mide nada ni se pide ningún fotograma, aunque el slide esté ahí.
    expect(typeof ResizeObserver).toBe("undefined");
    const first = render(<Probe deck />);
    const bare = deckOf(first.container);
    bare.getBoundingClientRect = () => rect(1280);
    addSlides(bare, 1050);
    await settle();
    flushFrames();
    expect(valueOf(first.container)).toBe(0);
    expect(window.requestAnimationFrame).not.toHaveBeenCalled();
    first.unmount();

    // Con ResizeObserver pero sin `.slides` (Reveal aún no montó).
    restores.push(installResizeObserver().restore);
    const second = render(<Probe deck />);
    deckOf(second.container).getBoundingClientRect = () => rect(1280);
    await settle();
    flushFrames();
    expect(valueOf(second.container)).toBe(0);
    second.unmount();

    // Un slide más ancho que el contenedor (o un rectángulo sin medida) no da margen negativo.
    const third = render(<Probe deck />);
    const narrow = deckOf(third.container);
    narrow.getBoundingClientRect = () => rect(900);
    addSlides(narrow, 1050);
    await settle();
    flushFrames();
    expect(valueOf(third.container)).toBe(0);
    third.unmount();

    // Sin contenedor (el deck no existe en los primeros renders) tampoco hay nada que medir.
    const fourth = render(<Probe deck={false} />);
    await settle();
    flushFrames();
    expect(valueOf(fourth.container)).toBe(0);
  });

  it("vuelve a medir, en un solo requestAnimationFrame, al cambiar el tamaño, al aparecer .slides y al cambiar su atributo style", async () => {
    const resize = installResizeObserver();
    restores.push(resize.restore);
    const { container } = render(<Probe deck />);
    const deck = deckOf(container);
    let deckRight = 1280;
    deck.getBoundingClientRect = () => rect(deckRight);
    await settle();
    flushFrames();
    expect(valueOf(container)).toBe(0);

    // Aparece `.slides` (Reveal montó el deck).
    const slides = addSlides(deck, 1050);
    await settle();
    expect(frames.size).toBe(1);
    flushFrames();
    expect(valueOf(container)).toBe(230);

    // Reveal escribe ancho, alto, posición y escala en el `style` de `.slides` en cada layout.
    slides.getBoundingClientRect = () => rect(1100);
    slides.setAttribute("style", "width: 960px; height: 700px; zoom: 1.2");
    await settle();
    expect(frames.size).toBe(1);
    flushFrames();
    expect(valueOf(container)).toBe(180);

    // Otro atributo de `.slides` no cuenta.
    slides.setAttribute("data-otro", "1");
    await settle();
    expect(frames.size).toBe(0);

    // Cambia el tamaño del contenedor (se abre un panel lateral).
    deckRight = 1200;
    act(() => resize.notify(deck));
    expect(frames.size).toBe(1);
    flushFrames();
    expect(valueOf(container)).toBe(100);

    // Tres avisos seguidos antes del fotograma: una sola medida.
    const before = vi.mocked(window.requestAnimationFrame).mock.calls.length;
    deckRight = 1280;
    act(() => {
      resize.notify(deck);
      resize.notify(deck);
    });
    slides.setAttribute("style", "width: 960px");
    await settle();
    expect(vi.mocked(window.requestAnimationFrame).mock.calls.length).toBe(before + 1);
    expect(frames.size).toBe(1);
    const renders = shown.length;
    flushFrames();
    expect(valueOf(container)).toBe(180);
    expect(shown.length).toBe(renders + 1);

    // Reveal desmonta el deck (cambia la versión): sin `.slides` el margen vuelve a 0.
    deck.querySelector(".reveal")!.remove();
    await settle();
    flushFrames();
    expect(valueOf(container)).toBe(0);
  });

  it("la limpieza desconecta los observadores y cancela el fotograma pendiente", async () => {
    const resize = installResizeObserver();
    restores.push(resize.restore);
    const disconnect = vi.spyOn(MutationObserver.prototype, "disconnect");
    const { container, rerender, unmount } = render(<Probe deck />);
    const deck = deckOf(container);
    deck.getBoundingClientRect = () => rect(1280);
    const slides = addSlides(deck, 1050);
    await settle();
    flushFrames();
    expect(valueOf(container)).toBe(230);

    // Queda un fotograma pendiente y el contenedor se va.
    act(() => resize.notify(deck));
    expect(frames.size).toBe(1);
    const pending = [...frames.keys()][0]!;
    disconnect.mockClear();
    rerender(<Probe deck={false} />);
    expect(cancelled).toContain(pending);
    expect(frames.size).toBe(0);
    // el del subárbol y el del atributo `style`
    expect(disconnect.mock.calls.length).toBeGreaterThanOrEqual(2);
    // sin contenedor, el margen vuelve a 0
    expect(valueOf(container)).toBe(0);

    // Ya nada vuelve a medir: ni el tamaño, ni el `style`, ni un hijo nuevo.
    const calls = vi.mocked(window.requestAnimationFrame).mock.calls.length;
    act(() => resize.notify(deck));
    slides.setAttribute("style", "width: 1px");
    deck.appendChild(document.createElement("i"));
    await settle();
    expect(vi.mocked(window.requestAnimationFrame).mock.calls.length).toBe(calls);
    expect(frames.size).toBe(0);
    unmount();
  });
});
