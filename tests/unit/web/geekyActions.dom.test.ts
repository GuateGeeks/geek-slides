// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { GeekyController, type GeekyActorLike } from "../../../src/components/geeky/controller";
import { geekyLiveOptions } from "../../../src/components/geeky/liveOptions";
import { isGeekyLiveLoaded, loadGeekyLive } from "../../../src/components/geeky/loadGeekyLive";

afterEach(() => {
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

/** Cuenta oyentes añadidos menos quitados en un destino, por tipo de evento. */
function trackListeners(target: EventTarget) {
  const balance = new Map<string, number>();
  const add = vi.spyOn(target, "addEventListener").mockImplementation(function (this: EventTarget, type: string) {
    balance.set(type, (balance.get(type) ?? 0) + 1);
  } as typeof target.addEventListener);
  const remove = vi.spyOn(target, "removeEventListener").mockImplementation(function (this: EventTarget, type: string) {
    balance.set(type, (balance.get(type) ?? 0) - 1);
  } as typeof target.removeEventListener);
  return {
    added: () => add.mock.calls.length,
    removed: () => remove.mock.calls.length,
    open: () => [...balance].filter(([, count]) => count !== 0),
  };
}

/** Firma de la pose pintada: transformaciones y opacidades (los trazos invisibles pueden conservar su `d`). */
function poseOf(host: Element): string {
  const transforms = [...host.querySelectorAll("[transform]")].map((el) => el.getAttribute("transform"));
  const opacities = [...host.querySelectorAll("[opacity]")].map((el) => el.getAttribute("opacity"));
  return JSON.stringify([transforms, opacities]);
}

describe("contrato con Geeky Live real (una vez, con las opciones del envoltorio)", () => {
  it("un svg aria-hidden en el anfitrión, montura en currentColor, sin #34314f, y anfitrión vacío tras destroy()", async () => {
    // el chunk se pide una sola vez y queda memorizado
    expect(isGeekyLiveLoaded()).toBe(false);
    const first = loadGeekyLive();
    expect(loadGeekyLive()).toBe(first);
    const { createGeekyLive } = await first;
    expect(isGeekyLiveLoaded()).toBe(true);
    expect(loadGeekyLive()).toBe(first);
    expect(typeof createGeekyLive).toBe("function");

    const host = document.createElement("span");
    document.body.appendChild(host);
    const onWindow = trackListeners(window);
    const onDocument = trackListeners(document);
    const onRoot = trackListeners(document.documentElement);

    const options = geekyLiveOptions("md");
    expect(options).toEqual({
      renderer: "svg",
      label: null,
      actionLabels: false,
      frameColor: "currentColor",
      shadow: false,
      zoom: 1,
      reducedMotion: true,
      autonomous: false,
      followPointer: false,
      reactions: false,
      dragMode: "none",
      interactive: false,
    });
    expect(geekyLiveOptions("sm").zoom).toBe(1.3);

    const actor = createGeekyLive(host, options);
    // el actor real cumple, también en tipos, el subconjunto que usa el controlador
    const like: GeekyActorLike = actor;
    try {
      // pinta la primera pose de forma síncrona
      expect(host.querySelectorAll("svg")).toHaveLength(1);
      const svg = host.querySelector("svg")!;
      expect(svg.getAttribute("aria-hidden")).toBe("true");
      expect(svg.hasAttribute("role")).toBe(false);
      expect(svg.hasAttribute("aria-label")).toBe(false);
      // `frameColor: "currentColor"` llega tal cual a fill/stroke (comportamiento no documentado: el tipo dice «hex»)
      expect(host.querySelectorAll('[fill="currentColor"]').length).toBeGreaterThan(0);
      expect(host.innerHTML).not.toMatch(/#34314f/i);
      // escenario de 64 unidades: el mismo encuadre que el SVG estático a zoom 1
      expect(svg.getAttribute("viewBox")).toBe("-32 -32 64 64");
      expect(host.querySelector("img")).toBeNull();

      // el controlador lo deja en reposo: en pausa, en modo reducido y en idle
      const controller = new GeekyController(like);
      expect(actor.getState()).toMatchObject({ action: "idle", paused: true, reducedMotion: true, particles: 0 });
      expect(actor.brain.blinkState.t).toBeLessThan(0);

      // con movimiento reducido una señal pinta la pose quieta sin reanudar el actor
      controller.setGates({ visible: true, reduced: true });
      const rest = poseOf(host);
      controller.perform({ action: "celebrate", at: Date.now(), ttlMs: 4000 });
      expect(actor.getState()).toMatchObject({ action: "celebrate", paused: true, reducedMotion: true });
      expect(poseOf(host)).not.toBe(rest);
      controller.perform({ action: "idle", at: Date.now(), ttlMs: 4000 });
      expect(actor.getState()).toMatchObject({ action: "idle", paused: true, reducedMotion: true, particles: 0 });
      expect(poseOf(host)).toBe(rest);

      // el ánimo se repinta en reposo
      controller.setMood("worried");
      expect(actor.getState().mood).toBe("worried");
      expect(poseOf(host)).not.toBe(rest);
      controller.setMood("neutral");
      expect(poseOf(host)).toBe(rest);

      // despertar y volver al reposo al cerrarse una puerta
      controller.setGates({ visible: true, reduced: false });
      controller.perform({ action: "gg-mentor", at: Date.now(), ttlMs: 4000 });
      expect(actor.getState()).toMatchObject({ action: "gg-mentor", paused: false, reducedMotion: false });
      expect(actor.brain.speed).toBe(1.2);
      controller.setGates({ visible: false, reduced: false });
      expect(actor.getState()).toMatchObject({ action: "idle", paused: true, reducedMotion: true, particles: 0 });
      expect(actor.brain.speed).toBe(1);
      expect(poseOf(host)).toBe(rest);

      // dispose destruye el actor: anfitrión vacío y ningún oyente pendiente
      controller.dispose();
      expect(host.childNodes).toHaveLength(0);
      expect(host.innerHTML).toBe("");
      expect(onWindow.added()).toBeGreaterThan(0);
      expect(onWindow.open()).toEqual([]);
      expect(onDocument.open()).toEqual([]);
      expect(onRoot.open()).toEqual([]);

      // tras destroy el actor lanza en play: el controlador ya está muerto y no lo toca
      expect(() => actor.play("nod")).toThrow();
      expect(() => controller.perform({ action: "nod", at: Date.now(), ttlMs: 4000 })).not.toThrow();
      expect(() => controller.dispose()).not.toThrow();
    } finally {
      actor.destroy();
    }
  });

  it("loadGeekyLive: un rechazo borra la memoria y el siguiente intento vuelve a pedir el chunk", async () => {
    vi.resetModules();
    let attempts = 0;
    vi.doMock("../../../src/components/geeky/geekyLive", () => {
      attempts += 1;
      if (attempts === 1) throw new Error("sin red");
      return { createGeekyLive: () => null };
    });
    try {
      const fresh = await import("../../../src/components/geeky/loadGeekyLive");
      const first = fresh.loadGeekyLive();
      // mientras está en vuelo, la misma promesa
      expect(fresh.loadGeekyLive()).toBe(first);
      await expect(first).rejects.toThrow();
      expect(fresh.isGeekyLiveLoaded()).toBe(false);

      const second = fresh.loadGeekyLive();
      expect(second).not.toBe(first);
      const module = await second;
      expect(typeof module.createGeekyLive).toBe("function");
      expect(fresh.isGeekyLiveLoaded()).toBe(true);
      expect(fresh.loadGeekyLive()).toBe(second);
      expect(attempts).toBe(2);
    } finally {
      vi.doUnmock("../../../src/components/geeky/geekyLive");
      vi.resetModules();
    }
  });
});
