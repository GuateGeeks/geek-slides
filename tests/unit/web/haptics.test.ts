// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { REDUCED_MOTION_QUERY, installMatchMedia } from "../helpers/domShims";
import { buzz } from "../../../src/lib/haptics";

const restores: Array<() => void> = [];

/** Pone (o quita, con `undefined`) `navigator.vibrate` y deja anotado cómo devolverlo a su sitio. */
function setVibrate(value: unknown): void {
  const previous = Object.getOwnPropertyDescriptor(navigator, "vibrate");
  if (value === undefined) Reflect.deleteProperty(navigator, "vibrate");
  else Object.defineProperty(navigator, "vibrate", { configurable: true, writable: true, value });
  restores.push(() => {
    if (previous) Object.defineProperty(navigator, "vibrate", previous);
    else Reflect.deleteProperty(navigator, "vibrate");
  });
}

afterEach(() => {
  for (const restore of restores.splice(0).reverse()) restore();
});

describe("buzz", () => {
  it("buzz('sent') vibra 20 ms y buzz('timeUp') [40, 60, 40]", () => {
    const vibrate = vi.fn(() => true);
    setVibrate(vibrate);
    buzz("sent");
    buzz("timeUp");
    expect(vibrate.mock.calls).toEqual([[20], [[40, 60, 40]]]);
  });

  it("buzz no hace nada con movimiento reducido, sin navigator.vibrate ni si vibrate lanza", () => {
    // sin navigator.vibrate (Safari en iOS, jsdom)
    setVibrate(undefined);
    expect("vibrate" in navigator).toBe(false);
    expect(() => buzz("sent")).not.toThrow();
    expect(() => buzz("timeUp")).not.toThrow();

    // vibrate que lanza
    const broken = vi.fn(() => {
      throw new Error("no permitido");
    });
    setVibrate(broken);
    expect(() => buzz("sent")).not.toThrow();
    expect(broken).toHaveBeenCalledTimes(1);

    // movimiento reducido: ni se intenta
    const vibrate = vi.fn(() => true);
    setVibrate(vibrate);
    const media = installMatchMedia({ [REDUCED_MOTION_QUERY]: true });
    restores.push(media.restore);
    buzz("sent");
    buzz("timeUp");
    expect(vibrate).not.toHaveBeenCalled();
  });
});
