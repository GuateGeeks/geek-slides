// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import {
  REDUCED_MOTION_QUERY,
  SHORT_VIEWPORT_QUERY,
  installAnimate,
  installIntersectionObserver,
  installMatchMedia,
  installResizeObserver,
} from "./domShims";

const restorers: Array<() => void> = [];
afterEach(() => {
  while (restorers.length > 0) restorers.pop()?.();
});

it("installMatchMedia: valor inicial, cambio con evento y restauración", () => {
  // jsdom no trae matchMedia. Vitest deja en `window` un acceso que devuelve undefined, así que
  // `"matchMedia" in window` ya es true antes de instalar nada: «no existe» se comprueba por tipo.
  expect(typeof window.matchMedia).toBe("undefined");
  const antes = Object.getOwnPropertyDescriptor(window, "matchMedia");
  const media = installMatchMedia({ [REDUCED_MOTION_QUERY]: true });
  restorers.push(media.restore);

  const reduced = window.matchMedia(REDUCED_MOTION_QUERY);
  expect(reduced.matches).toBe(true);
  expect(reduced.media).toBe(REDUCED_MOTION_QUERY);
  // lo no listado vale false
  expect(window.matchMedia(SHORT_VIEWPORT_QUERY).matches).toBe(false);

  const onChange = vi.fn();
  const onLegacy = vi.fn();
  reduced.addEventListener("change", onChange);
  reduced.addListener(onLegacy);
  media.set(REDUCED_MOTION_QUERY, false);
  expect(onChange).toHaveBeenCalledTimes(1);
  expect(onChange.mock.calls[0]?.[0]).toMatchObject({ type: "change", matches: false, media: REDUCED_MOTION_QUERY });
  expect(onLegacy).toHaveBeenCalledTimes(1);
  expect(reduced.matches).toBe(false);
  // una consulta pedida después ve el valor vigente
  expect(window.matchMedia(REDUCED_MOTION_QUERY).matches).toBe(false);

  // fijar el mismo valor no avisa; otra consulta tampoco
  media.set(REDUCED_MOTION_QUERY, false);
  media.set(SHORT_VIEWPORT_QUERY, true);
  expect(onChange).toHaveBeenCalledTimes(1);
  expect(window.matchMedia(SHORT_VIEWPORT_QUERY).matches).toBe(true);

  reduced.removeEventListener("change", onChange);
  reduced.removeListener(onLegacy);
  media.set(REDUCED_MOTION_QUERY, true);
  expect(onChange).toHaveBeenCalledTimes(1);
  expect(onLegacy).toHaveBeenCalledTimes(1);

  media.restore();
  expect(typeof window.matchMedia).toBe("undefined");
  expect(Object.getOwnPropertyDescriptor(window, "matchMedia")).toEqual(antes);
  // restaurar dos veces no rompe nada
  expect(() => media.restore()).not.toThrow();
  expect(typeof window.matchMedia).toBe("undefined");
});

it("installMatchMedia: restaura la función que ya existía", () => {
  const previa = () => ({ matches: true }) as MediaQueryList;
  const antes = Object.getOwnPropertyDescriptor(window, "matchMedia");
  Object.defineProperty(window, "matchMedia", { configurable: true, writable: true, value: previa });
  restorers.push(() => {
    if (antes) Object.defineProperty(window, "matchMedia", antes);
    else Reflect.deleteProperty(window, "matchMedia");
  });

  const media = installMatchMedia();
  expect(window.matchMedia).not.toBe(previa);
  expect(window.matchMedia(REDUCED_MOTION_QUERY).matches).toBe(false);
  media.restore();
  expect(window.matchMedia).toBe(previa);
});

it("installIntersectionObserver: nada visible hasta setIntersecting(true)", () => {
  expect(typeof IntersectionObserver).toBe("undefined");
  const io = installIntersectionObserver();
  restorers.push(io.restore);

  const el = document.createElement("div");
  const otro = document.createElement("div");
  const callback = vi.fn();
  const observer = new IntersectionObserver(callback);
  observer.observe(el);
  expect(io.targets()).toEqual([el]);
  expect(callback).not.toHaveBeenCalled();

  io.setIntersecting(true);
  expect(callback).toHaveBeenCalledTimes(1);
  expect(callback.mock.calls[0]?.[0]).toEqual([expect.objectContaining({ target: el, isIntersecting: true })]);
  expect(callback.mock.calls[0]?.[1]).toBe(observer);

  // con `target` solo se avisa a quien lo observa
  const callbackOtro = vi.fn();
  const observerOtro = new IntersectionObserver(callbackOtro);
  observerOtro.observe(otro);
  expect(io.targets()).toEqual([el, otro]);
  io.setIntersecting(false, el);
  expect(callback).toHaveBeenCalledTimes(2);
  expect(callback.mock.calls[1]?.[0]).toEqual([expect.objectContaining({ target: el, isIntersecting: false })]);
  expect(callbackOtro).not.toHaveBeenCalled();

  observer.unobserve(el);
  expect(io.targets()).toEqual([otro]);
  observerOtro.disconnect();
  expect(io.targets()).toEqual([]);
  io.setIntersecting(true);
  expect(callback).toHaveBeenCalledTimes(2);
  expect(callbackOtro).not.toHaveBeenCalled();

  io.restore();
  expect(typeof IntersectionObserver).toBe("undefined");
  expect("IntersectionObserver" in window).toBe(false);
});

it("installResizeObserver e installAnimate registran y se restauran", () => {
  expect(typeof ResizeObserver).toBe("undefined");
  expect("animate" in Element.prototype).toBe(false);

  const resize = installResizeObserver();
  restorers.push(resize.restore);
  const animate = installAnimate();
  restorers.push(animate.restore);

  const a = document.createElement("div");
  const b = document.createElement("div");
  const callback = vi.fn();
  const observer = new ResizeObserver(callback);
  observer.observe(a);
  observer.observe(b);
  expect(callback).not.toHaveBeenCalled();
  resize.notify();
  expect(callback).toHaveBeenCalledTimes(1);
  expect(callback.mock.calls[0]?.[0]).toEqual([expect.objectContaining({ target: a }), expect.objectContaining({ target: b })]);
  expect(callback.mock.calls[0]?.[1]).toBe(observer);
  resize.notify(b);
  expect(callback).toHaveBeenCalledTimes(2);
  expect(callback.mock.calls[1]?.[0]).toEqual([expect.objectContaining({ target: b })]);
  observer.disconnect();
  resize.notify();
  expect(callback).toHaveBeenCalledTimes(2);

  const keyframes = [{ opacity: 0 }, { opacity: 1 }];
  const options = { duration: 240, fill: "forwards" as const };
  const animation = a.animate(keyframes, options);
  expect(animate.calls).toEqual([{ target: a, keyframes, options }]);
  expect(typeof animation.cancel).toBe("function");
  expect(() => animation.cancel()).not.toThrow();
  expect(animation.finished).toBeInstanceOf(Promise);

  resize.restore();
  animate.restore();
  expect(typeof ResizeObserver).toBe("undefined");
  expect("ResizeObserver" in window).toBe(false);
  expect("animate" in Element.prototype).toBe(false);
});
