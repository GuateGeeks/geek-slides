// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render } from "@testing-library/react";
import type { Slide } from "@geek-slides/shared";

const calls: string[] = [];
let opts: Record<string, unknown> = {};
let resolveInit: () => void = () => undefined;
const on = vi.fn();
vi.mock("reveal.js/reveal.css", () => ({}));
vi.mock("../../../src/features/projector/projector.css", () => ({}));
vi.mock("reveal.js", () => ({
  default: class {
    constructor(_el: unknown, o: Record<string, unknown>) {
      opts = o;
    }
    initialize() {
      calls.push("init");
      return new Promise<void>((r) => (resolveInit = r));
    }
    configure() { calls.push("configure"); }
    slide(h: number, v: number) { calls.push(`slide ${h},${v}`); }
    destroy() { calls.push("destroy"); }
    on = on;
  },
}));

import { RevealDeck } from "../../../src/features/projector/RevealDeck";

const mk = (id: string, h: number, v: number, notes?: string): Slide =>
  ({ id, h, v, title: id, content: { type: "markdown", body: `# ${id}` }, notes, interaction: null }) as Slide;

afterEach(() => { cleanup(); calls.length = 0; on.mockClear(); });

describe("RevealDeck", () => {
  it("bloquea navegación local, aplica posición tras initialize y destruye", async () => {
    const slides = [mk("a", 0, 0, "NOTA SECRETA"), mk("b", 1, 0), mk("c", 1, 1)];
    const { container, unmount } = render(<RevealDeck slides={slides} h={1} v={1} />);
    expect(opts).toMatchObject({ keyboard: false, controls: false, touch: false, hash: false, history: false, postMessage: false, respondToHashChanges: false });
    expect(calls.some((c) => c.startsWith("slide"))).toBe(false);
    resolveInit();
    await vi.waitFor(() => expect(calls).toContain("slide 1,1"));
    expect(calls.indexOf("configure")).toBeLessThan(calls.indexOf("slide 1,1"));
    expect(container.querySelectorAll(".slides > section")).toHaveLength(2);
    expect(container.textContent).not.toContain("NOTA SECRETA");
    expect(opts).toMatchObject({ autoSlide: 0, shuffle: false, view: null, scrollActivationWidth: 0, postMessageEvents: false });
    unmount();
    expect(calls).toContain("destroy");
    expect(on).not.toHaveBeenCalled();
  });
  it("RevealDeck aplica data-layout y kicker", () => {
    const slides = [
      { ...mk("portada", 0, 0), layout: "title", kicker: "GuateGeeks", content: { type: "markdown", body: "Taller de 3 horas" } },
      { ...mk("parte", 1, 0), layout: "section", kicker: "Parte 2", content: { type: "markdown", body: "" } },
      { ...mk("idea", 2, 0), layout: "statement", content: { type: "markdown", body: "La IA no piensa por ti" } },
      { ...mk("texto", 3, 0), content: { type: "markdown", body: "Un párrafo" } },
      mk("encabezado", 4, 0),
    ] as Slide[];
    const { container } = render(<RevealDeck slides={slides} h={0} v={0} />);
    const sec = (id: string) => container.querySelector<HTMLElement>(`section[data-slide-id="${id}"]`)!;
    expect(sec("portada").dataset.layout).toBe("title");
    expect(sec("parte").dataset.layout).toBe("section");
    expect(sec("idea").dataset.layout).toBe("statement");
    // Sin layout: «content».
    expect(sec("texto").dataset.layout).toBe("content");
    // Kicker encima del título, como texto.
    const portada = sec("portada");
    expect(portada.querySelector(".slide-kicker")?.textContent).toBe("GuateGeeks");
    expect(portada.querySelector("h2")?.textContent).toBe("portada");
    expect(portada.querySelector(".slide-kicker")!.compareDocumentPosition(portada.querySelector("h2")!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(sec("parte").querySelector(".slide-kicker")?.textContent).toBe("Parte 2");
    expect(sec("parte").querySelector("h2")?.textContent).toBe("parte");
    expect(sec("texto").querySelector(".slide-kicker")).toBeNull();
    // Título desde slide.title salvo que el Markdown empiece con «# ».
    expect(sec("texto").querySelector("h2")?.textContent).toBe("texto");
    expect(sec("encabezado").querySelector("h2")).toBeNull();
    expect(sec("encabezado").querySelectorAll("h1")).toHaveLength(1);
  });
  it("un slide de contenido corto (la pregunta de una actividad) lleva data-short; uno con lista o texto largo, no", () => {
    const body = (id: string, h: number, text: string, layout?: string) => ({ ...mk(id, h, 0), ...(layout ? { layout } : {}), content: { type: "markdown", body: text } });
    const slides = [
      body("pregunta", 0, "# ¿Dónde tendrá mayor impacto la IA?"),
      body("indicacion", 1, "Responde en tu teléfono."),
      body("vacio", 2, ""),
      body("lista", 3, "- Uno\n- Dos"),
      body("numerada", 4, "1. Uno\n2. Dos"),
      body("dos", 5, "Un párrafo.\n\nOtro párrafo."),
      body("largo", 6, "x".repeat(91)),
      body("portada", 7, "Corto", "title"),
    ] as Slide[];
    const { container } = render(<RevealDeck slides={slides} h={0} v={0} />);
    const short = (id: string) => container.querySelector(`section[data-slide-id="${id}"]`)!.hasAttribute("data-short");
    expect(["pregunta", "indicacion", "vacio"].map(short)).toEqual([true, true, true]);
    expect(["lista", "numerada", "dos", "largo", "portada"].map(short)).toEqual([false, false, false, false, false]);
  });
  it("el kicker se pinta como texto, nunca como HTML", () => {
    const s = { ...mk("x", 0, 0), layout: "title", kicker: "<img src=x onerror=alert(1)>" } as Slide;
    const { container } = render(<RevealDeck slides={[s]} h={0} v={0} />);
    expect(container.querySelector("img")).toBeNull();
    expect(container.querySelector(".slide-kicker")?.textContent).toBe("<img src=x onerror=alert(1)>");
  });
  it("limpia la query antes de initialize", () => {
    window.history.replaceState(null, "", "/present/S1?postMessage=true&autoSlide=3000");
    let searchAtInit = "?";
    const orig = calls.push.bind(calls);
    calls.push = (...a: string[]) => {
      if (a[0] === "init") searchAtInit = window.location.search;
      return orig(...a);
    };
    render(<RevealDeck slides={[mk("a", 0, 0)]} h={0} v={0} />);
    calls.push = orig;
    expect(searchAtInit).toBe("");
    expect(window.location.pathname).toBe("/present/S1");
  });
});
