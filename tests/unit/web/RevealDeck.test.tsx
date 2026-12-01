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
