// @vitest-environment jsdom
import { StrictMode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, renderHook } from "@testing-library/react";
import type { EffectState, PublicState } from "@geek-slides/shared";

/** Hora «de verdad» del servidor; el reloj del dispositivo va por su cuenta (`vi.setSystemTime`). */
const clock = vi.hoisted(() => ({ serverMs: 0, started: 0 }));
vi.mock("../../../src/lib/serverClock", () => ({
  startServerClock: () => {
    clock.started += 1;
  },
  serverNow: () => clock.serverMs,
  isServerClockSettled: () => true,
  isRealtimeConnected: () => true,
}));

import { useRoomEffect } from "../../../src/lib/useRoomEffect";

const SERVER = Date.UTC(2026, 11, 4, 15, 0, 0);
const effect = (id: number, atMs = clock.serverMs): EffectState => ({ id, kind: "confetti", atMs });

function publicState(over: Partial<PublicState> = {}): PublicState {
  return {
    sessionId: "S1",
    status: "live",
    currentSlideId: "slide-01",
    horizontalIndex: 0,
    verticalIndex: 0,
    fragmentIndex: -1,
    activityId: null,
    activityPhase: "none",
    revision: 3,
    resultsVisible: false,
    liveResults: false,
    slide: null,
    timer: null,
    activityEndsAtMs: null,
    activity: null,
    results: null,
    teams: null,
    scoreboard: null,
    reactionsEnabled: true,
    cheer: null,
    effect: null,
    updatedAt: "2026-12-04T15:00:00.000Z",
    ...over,
  };
}

function mount(initial: PublicState | null, strict = false) {
  const onFire = vi.fn<(effect: EffectState) => void>();
  const hook = renderHook(({ state }: { state: PublicState | null }) => useRoomEffect(state, onFire), {
    initialProps: { state: initial },
    ...(strict ? { wrapper: StrictMode } : {}),
  });
  return { onFire, show: (state: PublicState | null) => hook.rerender({ state }), unmount: hook.unmount };
}

beforeEach(() => {
  clock.serverMs = SERVER;
  clock.started = 0;
  vi.useFakeTimers();
  vi.setSystemTime(SERVER);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("useRoomEffect", () => {
  it("useRoomEffect: cargar con un efecto reciente no dispara; uno nuevo con la página abierta dispara una vez, también en StrictMode", () => {
    for (const strict of [false, true]) {
      // Recargar justo después de celebrar: la primera instantánea ya trae el efecto.
      const { onFire, show, unmount } = mount(publicState({ revision: 12, effect: effect(12) }), strict);
      expect(onFire).not.toHaveBeenCalled();

      const nuevo = effect(15);
      show(publicState({ revision: 15, effect: nuevo }));
      expect(onFire).toHaveBeenCalledTimes(1);
      expect(onFire).toHaveBeenLastCalledWith(nuevo);
      unmount();
    }
  });

  it("la primera instantánea tampoco dispara si la página arrancó sin estado (cargando)", () => {
    for (const strict of [false, true]) {
      const { onFire, show, unmount } = mount(null, strict);
      show(null);
      expect(onFire).not.toHaveBeenCalled();
      show(publicState({ revision: 12, effect: effect(12) }));
      expect(onFire).not.toHaveBeenCalled();
      show(publicState({ revision: 13, effect: effect(13) }));
      expect(onFire).toHaveBeenCalledTimes(1);
      unmount();
    }
  });

  it("el primer «Celebrar» de la sesión dispara si la página ya estaba abierta sin efecto", () => {
    for (const strict of [false, true]) {
      const { onFire, show, unmount } = mount(publicState({ revision: 4 }), strict);
      show(publicState({ revision: 5 }));
      expect(onFire).not.toHaveBeenCalled();
      const primero = effect(6);
      show(publicState({ revision: 6, effect: primero }));
      expect(onFire).toHaveBeenCalledTimes(1);
      expect(onFire).toHaveBeenLastCalledWith(primero);
      unmount();
    }
  });

  it("un estado público anterior a la Entrega 4 (sin el campo effect) no dispara ni rompe", () => {
    const viejo: Record<string, unknown> = { ...publicState({ revision: 4 }) };
    delete viejo.effect;
    const { onFire, show } = mount(viejo as unknown as PublicState);
    show({ ...(viejo as unknown as PublicState), revision: 5 });
    expect(onFire).not.toHaveBeenCalled();
    show(publicState({ revision: 6, effect: effect(6) }));
    expect(onFire).toHaveBeenCalledTimes(1);
  });

  it("otro comando que reescribe el mismo effect no repite", () => {
    const { onFire, show } = mount(publicState({ revision: 10 }));
    const celebrado = effect(11);
    show(publicState({ revision: 11, effect: celebrado }));
    expect(onFire).toHaveBeenCalledTimes(1);
    // `formTeams`, una moderación o `navigate` reconstruyen el estado: objeto nuevo, mismo efecto.
    show(publicState({ revision: 12, effect: { ...celebrado } }));
    show(publicState({ revision: 13, effect: { ...celebrado }, currentSlideId: "slide-02", horizontalIndex: 1 }));
    show(publicState({ revision: 14, effect: { ...celebrado }, status: "ended" }));
    expect(onFire).toHaveBeenCalledTimes(1);
    // Tampoco al pasar por «cargando» y volver con el mismo.
    show(null);
    show(publicState({ revision: 14, effect: { ...celebrado } }));
    expect(onFire).toHaveBeenCalledTimes(1);
  });

  it("cada «Celebrar» nuevo dispara una vez, y cambiar la función onFire no repite el anterior", () => {
    const fired: string[] = [];
    const hook = renderHook(
      ({ state, tag }: { state: PublicState; tag: string }) =>
        useRoomEffect(state, (e) => {
          fired.push(`${tag}:${e.id}`);
        }),
      { initialProps: { state: publicState({ revision: 10 }), tag: "a" } },
    );
    hook.rerender({ state: publicState({ revision: 11, effect: effect(11) }), tag: "a" });
    hook.rerender({ state: publicState({ revision: 11, effect: effect(11) }), tag: "b" });
    hook.rerender({ state: publicState({ revision: 12, effect: effect(12) }), tag: "b" });
    hook.rerender({ state: publicState({ revision: 13, effect: effect(13) }), tag: "c" });
    expect(fired).toEqual(["a:11", "b:12", "c:13"]);
  });

  it("un efecto de hace 3 minutos no dispara; con el reloj del dispositivo 10 min mal sí, porque compara con serverNow()", () => {
    // Teléfono tres minutos sin conexión: al volver llega el efecto, ya viejo.
    const tarde = mount(publicState({ revision: 10 }));
    clock.serverMs = SERVER + 3 * 60_000;
    vi.setSystemTime(SERVER + 3 * 60_000);
    tarde.show(publicState({ revision: 11, effect: effect(11, SERVER + 1_000) }));
    expect(tarde.onFire).not.toHaveBeenCalled();
    // Verlo viejo lo da por visto: una reescritura posterior no lo resucita.
    tarde.show(publicState({ revision: 12, effect: effect(11, SERVER + 1_000) }));
    expect(tarde.onFire).not.toHaveBeenCalled();
    // Y el siguiente, reciente, sí suena.
    tarde.show(publicState({ revision: 13, effect: effect(13) }));
    expect(tarde.onFire).toHaveBeenCalledTimes(1);
    tarde.unmount();

    // Reloj del dispositivo 10 minutos mal, en los dos sentidos: `atMs` y `serverNow()` son hora del servidor.
    for (const desvio of [10 * 60_000, -10 * 60_000]) {
      clock.serverMs = SERVER;
      vi.setSystemTime(SERVER + desvio);
      const { onFire, show, unmount } = mount(publicState({ revision: 10 }));
      show(publicState({ revision: 11, effect: effect(11, SERVER - 400) }));
      expect(onFire).toHaveBeenCalledTimes(1);
      unmount();
    }
  });

  it("justo en el borde: 5000 ms de antigüedad suena y 5001 no", () => {
    const enBorde = mount(publicState({ revision: 10 }));
    enBorde.show(publicState({ revision: 11, effect: effect(11, SERVER - 5000) }));
    expect(enBorde.onFire).toHaveBeenCalledTimes(1);
    enBorde.unmount();

    const pasado = mount(publicState({ revision: 10 }));
    pasado.show(publicState({ revision: 11, effect: effect(11, SERVER - 5001) }));
    expect(pasado.onFire).not.toHaveBeenCalled();
  });

  it("cambiar de sessionId reinicia lo visto y su primera instantánea vuelve a no disparar", () => {
    const { onFire, show } = mount(publicState({ sessionId: "S1", revision: 49 }));
    show(publicState({ sessionId: "S1", revision: 50, effect: effect(50) }));
    expect(onFire).toHaveBeenCalledTimes(1);

    // Otra sesión: su primera instantánea no dispara aunque el efecto sea reciente.
    show(publicState({ sessionId: "S2", revision: 3, effect: effect(3) }));
    expect(onFire).toHaveBeenCalledTimes(1);
    // Los ids son revisiones y vuelven a empezar: 4 es nuevo aquí aunque en S1 se vio el 50.
    const enS2 = effect(4);
    show(publicState({ sessionId: "S2", revision: 4, effect: enS2 }));
    expect(onFire).toHaveBeenCalledTimes(2);
    expect(onFire).toHaveBeenLastCalledWith(enS2);

    // Pasando por «cargando» entre una sesión y otra, igual; y con un id mayor que todo lo visto, también.
    show(null);
    show(publicState({ sessionId: "S3", revision: 80, effect: effect(80) }));
    expect(onFire).toHaveBeenCalledTimes(2);
    show(publicState({ sessionId: "S3", revision: 81, effect: effect(81) }));
    expect(onFire).toHaveBeenCalledTimes(3);
  });

  it("arranca el reloj de servidor al montar, antes de la primera instantánea", () => {
    const { show } = mount(null);
    expect(clock.started).toBeGreaterThan(0);
    const llamadas = clock.started;
    show(publicState({ revision: 4 }));
    show(publicState({ revision: 5, effect: effect(5) }));
    expect(clock.started).toBe(llamadas);
  });

  it("no usa temporizadores", () => {
    const { show, unmount } = mount(publicState({ revision: 10 }));
    show(publicState({ revision: 11, effect: effect(11) }));
    expect(vi.getTimerCount()).toBe(0);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });
});
