// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { installMatchMedia, REDUCED_MOTION_QUERY } from "../helpers/domShims";

type SplashModule = typeof import("../../../src/app/splash");

/** Módulo recién cargado: `installSplashGuards` recuerda en el módulo que ya instaló los oyentes. */
async function load(): Promise<SplashModule> {
  vi.resetModules();
  return import("../../../src/app/splash");
}

function addSplash(): HTMLElement {
  const splash = document.createElement("div");
  splash.id = "splash";
  splash.innerHTML = '<div class="splash-geeky" aria-hidden="true"></div><p id="splash-help">Esto está tardando.</p>';
  document.body.append(splash);
  return splash;
}

const present = () => document.getElementById("splash") !== null;

let restoreMedia: (() => void) | null = null;

beforeEach(() => {
  document.body.innerHTML = '<div id="root"></div>';
});

afterEach(() => {
  restoreMedia?.();
  restoreMedia = null;
  vi.useRealTimers();
  vi.restoreAllMocks();
  document.body.innerHTML = "";
});

describe("dismissSplash", () => {
  it("sin #splash no hace nada y no lanza", async () => {
    const { dismissSplash } = await load();
    const before = document.body.innerHTML;
    expect(() => dismissSplash()).not.toThrow();
    expect(() => dismissSplash({ instant: true })).not.toThrow();
    expect(() => dismissSplash({ instant: false })).not.toThrow();
    expect(document.body.innerHTML).toBe(before);
  });

  it("instant lo quita en la misma tarea", async () => {
    const { dismissSplash } = await load();
    const splash = addSplash();
    dismissSplash({ instant: true });
    expect(present()).toBe(false);
    expect(splash.isConnected).toBe(false);
    expect(splash.hasAttribute("data-leaving")).toBe(false);
    // el resto de la página no se toca
    expect(document.getElementById("root")).toBeTruthy();
  });

  it("con movimiento reducido lo quita en la misma tarea aunque no sea instant", async () => {
    restoreMedia = installMatchMedia({ [REDUCED_MOTION_QUERY]: true }).restore;
    const { dismissSplash } = await load();
    addSplash();
    dismissSplash();
    expect(present()).toBe(false);
    addSplash();
    dismissSplash({ instant: false });
    expect(present()).toBe(false);
  });

  it("con movimiento: pone data-leaving y lo quita en transitionend o a los 400 ms (motionMs('base') + 160)", async () => {
    vi.useFakeTimers();
    const { dismissSplash } = await load();

    // (a) por temporizador: sigue en el DOM, saliendo, hasta los 400 ms
    const first = addSplash();
    dismissSplash();
    expect(present()).toBe(true);
    expect(first.hasAttribute("data-leaving")).toBe(true);
    vi.advanceTimersByTime(399);
    expect(present()).toBe(true);
    vi.advanceTimersByTime(1);
    expect(present()).toBe(false);

    // (b) por transitionend: se va en cuanto termina el fundido, y el temporizador ya no hace nada
    const second = addSplash();
    dismissSplash({ instant: false });
    expect(second.getAttribute("data-leaving")).toBe("");
    // una transición que burbujea desde un hijo no es la del splash
    second.firstElementChild?.dispatchEvent(new Event("transitionend", { bubbles: true }));
    expect(present()).toBe(true);
    second.dispatchEvent(new Event("transitionend"));
    expect(present()).toBe(false);
    expect(vi.getTimerCount()).toBe(0);

    // un splash nuevo (otra carga) no hereda nada del anterior
    const third = addSplash();
    vi.advanceTimersByTime(1000);
    expect(third.isConnected).toBe(true);
    expect(third.hasAttribute("data-leaving")).toBe(false);
  });

  it("llamarla dos veces no falla", async () => {
    vi.useFakeTimers();
    const { dismissSplash } = await load();

    // dos veces seguidas, al instante
    addSplash();
    dismissSplash({ instant: true });
    expect(() => dismissSplash({ instant: true })).not.toThrow();
    expect(present()).toBe(false);

    // dos veces mientras se funde: un solo temporizador, y se quita una vez
    const splash = addSplash();
    dismissSplash();
    expect(() => dismissSplash()).not.toThrow();
    expect(vi.getTimerCount()).toBe(1);
    expect(splash.hasAttribute("data-leaving")).toBe(true);
    vi.advanceTimersByTime(400);
    expect(present()).toBe(false);
    expect(() => dismissSplash()).not.toThrow();

    // instant en mitad del fundido (un error de arranque) lo quita ya y no deja nada pendiente
    addSplash();
    dismissSplash();
    expect(present()).toBe(true);
    dismissSplash({ instant: true });
    expect(present()).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
    expect(() => vi.advanceTimersByTime(1000)).not.toThrow();
  });
});

describe("installSplashGuards", () => {
  it("installSplashGuards: un evento error o unhandledrejection en window quita #splash en la misma tarea; llamarla dos veces no duplica los oyentes", async () => {
    const { installSplashGuards } = await load();
    const add = vi.spyOn(window, "addEventListener");

    installSplashGuards();
    installSplashGuards();
    const types = add.mock.calls.map(([type]) => type);
    expect(types.filter((type) => type === "error")).toHaveLength(1);
    expect(types.filter((type) => type === "unhandledrejection")).toHaveLength(1);
    expect(types).toHaveLength(2);

    // sin splash, un error no rompe nada
    expect(() => window.dispatchEvent(new Event("error"))).not.toThrow();

    addSplash();
    window.dispatchEvent(new Event("error"));
    expect(present()).toBe(false);

    addSplash();
    window.dispatchEvent(new Event("unhandledrejection"));
    expect(present()).toBe(false);

    // es instantáneo aunque el movimiento esté permitido: no deja el splash fundiéndose sobre una app rota
    const splash = addSplash();
    window.dispatchEvent(new Event("error"));
    expect(splash.isConnected).toBe(false);
    expect(splash.hasAttribute("data-leaving")).toBe(false);
  });
});

describe("salida (b) antes que el resto de la app", () => {
  it("si #splash ya está en la página al cargarse el módulo, instala los guardias por sí solo", async () => {
    const add = vi.spyOn(window, "addEventListener");
    const splash = addSplash();
    const { installSplashGuards } = await load();
    const types = add.mock.calls.map(([type]) => type);
    expect(types.filter((type) => type === "error")).toHaveLength(1);
    expect(types.filter((type) => type === "unhandledrejection")).toHaveLength(1);
    // la llamada explícita de main.tsx ya no añade nada
    installSplashGuards();
    expect(add.mock.calls).toHaveLength(types.length);
    // un módulo que lanza al cargar llega a window como «error»: el splash se va al instante
    window.dispatchEvent(new Event("error"));
    expect(splash.isConnected).toBe(false);
  });

  it("sin #splash al cargarse (jsdom, otra página) no instala nada por su cuenta", async () => {
    const add = vi.spyOn(window, "addEventListener");
    await load();
    expect(add.mock.calls.map(([type]) => type).filter((type) => type === "error" || type === "unhandledrejection")).toEqual([]);
  });

  it("main.tsx carga ./app/splash antes que ./app/App y que cualquier otro módulo", () => {
    const main = readFileSync("src/main.tsx", "utf8");
    const imports = [...main.matchAll(/^import\s+(?:[^"';]*\s+from\s+)?["']([^"']+)["'];?$/gm)].map((m) => m[1]);
    expect(imports[0]).toBe("./app/splash");
    expect(imports).toContain("./app/App");
  });
});
