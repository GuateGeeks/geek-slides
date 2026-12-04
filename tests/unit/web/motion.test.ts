// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { REDUCED_MOTION_QUERY, installAnimate, installMatchMedia } from "../helpers/domShims";
import { canAnimate, motionMs, prefersReducedMotion } from "../../../src/lib/motion";

const restores: Array<() => void> = [];

afterEach(() => {
  for (const restore of restores.splice(0)) restore();
  document.documentElement.removeAttribute("style");
  vi.resetModules();
});

describe("guardas de movimiento", () => {
  it("sin matchMedia el movimiento está permitido", () => {
    expect(typeof window.matchMedia).toBe("undefined");
    expect(prefersReducedMotion()).toBe(false);
  });

  it("con la preferencia activa devuelve true", () => {
    const media = installMatchMedia({ [REDUCED_MOTION_QUERY]: true });
    restores.push(media.restore);
    expect(prefersReducedMotion()).toBe(true);
    media.set(REDUCED_MOTION_QUERY, false);
    expect(prefersReducedMotion()).toBe(false);
  });

  it("motionMs usa 100/150/240/420/900 si el tema no está cargado y lee --duration-* si lo está", async () => {
    expect([motionMs("instant"), motionMs("fast"), motionMs("base"), motionMs("slow"), motionMs("epic")]).toEqual([
      100, 150, 240, 420, 900,
    ]);

    vi.resetModules();
    document.documentElement.style.setProperty("--duration-base", "300ms");
    document.documentElement.style.setProperty("--duration-epic", "1.2s");
    document.documentElement.style.setProperty("--duration-fast", "rápido");
    const fresh = await import("../../../src/lib/motion");
    expect(fresh.motionMs("base")).toBe(300);
    expect(fresh.motionMs("epic")).toBe(1200);
    // un valor que no es una duración cae al respaldo, igual que uno ausente
    expect(fresh.motionMs("fast")).toBe(150);
    expect(fresh.motionMs("slow")).toBe(420);

    // se lee una sola vez: un cambio posterior del tema no mueve lo ya leído
    document.documentElement.style.setProperty("--duration-base", "999ms");
    expect(fresh.motionMs("base")).toBe(300);
  });

  it("canAnimate es falso en jsdom y verdadero con Element.animate", () => {
    const el = document.createElement("div");
    expect(canAnimate(el)).toBe(false);
    const animate = installAnimate();
    restores.push(animate.restore);
    expect(canAnimate(el)).toBe(true);
  });
});
