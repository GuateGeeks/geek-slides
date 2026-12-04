// @vitest-environment jsdom
import { StrictMode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, renderHook } from "@testing-library/react";
import type { PublicState } from "@geek-slides/shared";

vi.mock("../../../src/lib/serverClock", () => ({
  serverNow: () => Date.now(),
  isServerClockSettled: () => true,
  isRealtimeConnected: () => true,
  startServerClock: () => undefined,
}));

/** Lo que el gancho le pide al director: se registra cada evento con su contexto y se deja pasar al de verdad. */
const seen = vi.hoisted(() => ({ calls: [] as { surface: string; event: { type: string } & Record<string, unknown>; ctx: { screen: string; controlsNearby: boolean } }[] }));
vi.mock("../../../src/lib/geeky/director", async (original) => {
  const actual = await original<typeof import("../../../src/lib/geeky/director")>();
  return {
    ...actual,
    directGeeky: (...args: Parameters<typeof actual.directGeeky>) => {
      seen.calls.push({ surface: args[0], event: args[1], ctx: { ...args[2] } });
      return actual.directGeeky(...args);
    },
  };
});

import { busyMs } from "../../../src/lib/geeky/cueQueue";
import { directGeeky } from "../../../src/lib/geeky/director";
import { GEEKY_LINES, type GeekyLineKey } from "../../../src/lib/geeky/lines";
import { useProjectorGeeky } from "../../../src/features/projector/useProjectorGeeky";

/*
 * Geeky del proyector (spec 9.8, «Cableado»): la página le da el estado público, la pantalla, la cuenta de
 * presencia y la de respuestas; el gancho lo convierte en eventos para el director. Las frases se comprueban
 * por pertenencia a su momento del banco, nunca por su texto.
 */

type Input = Parameters<typeof useProjectorGeeky>[0];
type Screen = Input["screen"];

const T0 = 1_700_000_000_000;
const linesOf = (key: GeekyLineKey): readonly string[] => GEEKY_LINES[key];
const events = () => seen.calls.map((call) => call.event.type);
const NO_RESPONSES = { count: 0, loaded: false };

function publicState(over: Partial<PublicState> = {}): PublicState {
  return {
    sessionId: "S1",
    status: "live",
    currentSlideId: "s1",
    horizontalIndex: 0,
    verticalIndex: 0,
    fragmentIndex: -1,
    activityId: null,
    activityPhase: "none",
    revision: 1,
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
    updatedAt: "x",
    ...over,
  };
}

const input = (over: Partial<Input> = {}): Input => ({ state: publicState(), screen: "live", connected: 0, responses: NO_RESPONSES, ...over });

function mount(initial: Input, strict = false) {
  const hook = renderHook((props: Input) => useProjectorGeeky(props), { initialProps: initial, ...(strict ? { wrapper: StrictMode } : {}) });
  return { hook, show: (next: Input) => hook.rerender(next), direction: () => hook.result.current.direction };
}

/** Deja terminar la señal actual (y su respiro) para que la siguiente no tenga que esperar turno. */
const rest = (ms = 6000) => act(() => vi.advanceTimersByTime(ms));

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(T0);
  seen.calls = [];
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("useProjectorGeeky", () => {
  it("emite la señal de entrada de cada pantalla (connecting, lobbyEntered, sessionEnded, sessionGone, error)", () => {
    const cases: { screen: Screen; state: PublicState | null; event: string; action: string; mood: string }[] = [
      { screen: "connecting", state: null, event: "connecting", action: "tech-network", mood: "curious" },
      { screen: "lobby", state: publicState({ status: "lobby", currentSlideId: null }), event: "lobbyEntered", action: "greet", mood: "happy" },
      { screen: "ended", state: publicState({ status: "ended" }), event: "sessionEnded", action: "waving", mood: "love" },
      { screen: "gone", state: null, event: "sessionGone", action: "shrug", mood: "neutral" },
      { screen: "error", state: null, event: "error", action: "failed", mood: "worried" },
    ];
    for (const c of cases) {
      seen.calls = [];
      const { direction, hook } = mount(input({ state: c.state, screen: c.screen }));
      expect(events(), c.screen).toEqual([c.event]);
      expect(seen.calls[0]!.surface).toBe("projector");
      expect(seen.calls[0]!.ctx.screen).toBe(c.screen);
      expect(direction().action, c.screen).toBe(c.action);
      expect(direction().mood, c.screen).toBe(c.mood);
      expect(direction().announce).toBe(false);
      hook.unmount();
    }

    // En vivo no hay señal de entrada: Geeky espera a la sala en reposo neutro.
    seen.calls = [];
    const live = mount(input());
    expect(events()).toEqual([]);
    expect(live.direction()).toEqual({ action: "idle", playKey: 0, mood: "neutral", say: null, announce: false });
    live.hook.unmount();

    // La frase de la sala de espera pertenece a su momento. En el proyector el reposo de la sala es `neutral`, no
    // `happy`: con los párpados de `happy` Geeky se veía aburrido junto al código (V-proyector-4). El del final, `love`.
    const lobby = mount(input({ state: publicState({ status: "lobby", currentSlideId: null }), screen: "lobby" }));
    expect(linesOf("projectorLobby")).toContain(lobby.direction().say);
    rest();
    expect(lobby.direction()).toMatchObject({ action: "idle", mood: "neutral" });
    lobby.hook.unmount();
    const ended = mount(input({ state: publicState({ status: "ended" }), screen: "ended" }));
    rest();
    expect(ended.direction()).toMatchObject({ action: "idle", mood: "love", say: null });
    ended.hook.unmount();

    // Cambiar de pantalla emite la entrada de la nueva y retira la de la anterior; StrictMode no la duplica.
    seen.calls = [];
    const mountedAt = Date.now();
    const page = mount(input({ state: null, screen: "connecting" }), true);
    expect(page.direction().action).toBe("tech-network");
    act(() => vi.advanceTimersByTime(600));
    page.show(input({ state: publicState({ status: "lobby", currentSlideId: null }), screen: "lobby" }));
    expect(page.direction().action).toBe("greet");
    expect(page.direction().cueAt).toBe(mountedAt + 600);
    expect(events().filter((type) => type === "lobbyEntered")).toHaveLength(1);
    // de la sala de espera al primer slide: `sessionStarted` sale del estado, no de la pantalla
    seen.calls = [];
    page.show(input({ state: publicState({ revision: 2 }), screen: "live" }));
    expect(events()).toEqual(["slideChanged", "sessionStarted"]);
    expect(page.direction().action).toBe("jumping");
  });

  it("arrival solo cuando sube el conteo; el primer valor es la línea base", () => {
    const lobbyState = publicState({ status: "lobby", currentSlideId: null });
    const lobby = (connected: number): Input => input({ state: lobbyState, screen: "lobby", connected });
    const { show, direction } = mount(lobby(12));
    // cargar con 12 personas ya conectadas no es una llegada
    expect(events()).toEqual(["lobbyEntered"]);
    rest();
    expect(direction().action).toBe("idle");

    show(lobby(12));
    show(lobby(11));
    expect(events()).toEqual(["lobbyEntered"]);
    show(lobby(12));
    expect(events()).toEqual(["lobbyEntered", "arrival"]);
    expect(direction()).toMatchObject({ action: "waving", mood: "happy" });
    expect(linesOf("projectorArrival")).toContain(direction().say);

    // 40 llegadas en dos segundos: una sola señal (enfriamiento de 10 s en la cola)
    const startedAt = direction().cueAt;
    for (let n = 13; n <= 52; n++) {
      act(() => vi.advanceTimersByTime(50));
      show(lobby(n));
    }
    expect(direction().cueAt).toBe(startedAt);
    rest(12_000);
    expect(direction().action).toBe("idle");
    show(lobby(53));
    expect(direction().action).toBe("waving");

    // Fuera de la sala de espera la presencia no saluda, y al volver se toma otra línea base.
    rest(12_000);
    seen.calls = [];
    show(input({ state: publicState({ revision: 2 }), screen: "live", connected: 53 }));
    show(input({ state: publicState({ revision: 2 }), screen: "live", connected: 60 }));
    expect(events()).not.toContain("arrival");
  });

  it("sala de espera: vuelve a ofrecer una frase de projectorLobby cada 15 s, 8 veces como mucho desde la última entrada o llegada (V-proyector-4)", () => {
    const lobbyState = publicState({ status: "lobby", currentSlideId: null });
    const lobby = (connected: number): Input => input({ state: lobbyState, screen: "lobby", connected });
    const offers = () => events().filter((type) => type === "lobbyEntered").length;
    const { show, direction } = mount(lobby(0));
    expect(offers()).toBe(1);
    const first = direction().say;
    act(() => vi.advanceTimersByTime(14_999));
    expect(offers()).toBe(1);
    act(() => vi.advanceTimersByTime(1));
    expect(offers()).toBe(2);
    // saluda otra vez con otra frase del mismo momento (el turno del banco avanza)
    expect(direction().action).toBe("greet");
    expect(linesOf("projectorLobby")).toContain(direction().say);
    expect(direction().say).not.toBe(first);
    // y se detiene: 8 ofertas tras la entrada, ninguna más aunque la sala siga abierta
    for (let i = 0; i < 20; i++) act(() => vi.advanceTimersByTime(15_000));
    expect(offers()).toBe(1 + 8);
    // una llegada reinicia la cuenta: la siguiente oferta llega 15 s después de la llegada
    show(lobby(1));
    show(lobby(2));
    expect(events()).toContain("arrival");
    act(() => vi.advanceTimersByTime(14_999));
    expect(offers()).toBe(9);
    act(() => vi.advanceTimersByTime(1));
    expect(offers()).toBe(10);
    // fuera de la sala de espera no hay ofertas
    show(input({ state: publicState({ revision: 2 }), screen: "live" }));
    for (let i = 0; i < 10; i++) act(() => vi.advanceTimersByTime(15_000));
    expect(offers()).toBe(10);
  });

  it("sala de espera: el globo queda fijo en reposo (balloonHold) hasta la frase siguiente; la ronda de frases es finita y la última se queda; fuera de la sala, no", () => {
    const lobbyState = publicState({ status: "lobby", currentSlideId: null });
    const { show, direction } = mount(input({ state: lobbyState, screen: "lobby", connected: 0 }));
    expect(direction().balloonHold).toBe(true);
    expect(linesOf("projectorLobby")).toContain(direction().say);
    // entre dos ofertas Geeky reposa y la frase sigue en el globo
    act(() => vi.advanceTimersByTime(14_000));
    expect(direction().action).toBe("idle");
    expect(direction().balloonHold).toBe(true);
    expect(linesOf("projectorLobby")).toContain(direction().say);
    // tras las 8 ofertas no hay más señales, y la última frase se queda
    for (let i = 0; i < 12; i++) act(() => vi.advanceTimersByTime(15_000));
    const last = direction().say;
    const calls = seen.calls.length;
    act(() => vi.advanceTimersByTime(10 * 60_000));
    expect(seen.calls.length).toBe(calls);
    expect(direction().action).toBe("idle");
    expect(direction().say).toBe(last);
    expect(linesOf("projectorLobby")).toContain(last);
    expect(direction().balloonHold).toBe(true);
    expect(vi.getTimerCount()).toBe(0);

    // en las demás pantallas el globo vive balloonMs, como siempre
    for (const screen of ["live", "ended", "connecting", "gone", "error", "forbidden"] as const) {
      show(input({ state: publicState({ revision: 2, status: screen === "ended" ? "ended" : "live" }), screen }));
      expect(direction().balloonHold, screen).toBeUndefined();
    }
  });

  it("responsesArriving cuando crece count tras loaded, con base por actividad", () => {
    const open = (activityId: string, revision: number) => publicState({ currentSlideId: activityId, activityId, activityPhase: "open", revision });
    const a1 = open("a1", 1);
    const { show, direction } = mount(input({ state: a1, responses: { count: 0, loaded: false } }));
    // antes del primer snapshot no hay base: lo que llegue con él no es «llegan respuestas»
    show(input({ state: a1, responses: { count: 7, loaded: true } }));
    expect(events()).toEqual([]);
    show(input({ state: a1, responses: { count: 7, loaded: true } }));
    show(input({ state: a1, responses: { count: 6, loaded: true } }));
    expect(events()).toEqual([]);
    show(input({ state: a1, responses: { count: 8, loaded: true } }));
    expect(events()).toEqual(["responsesArriving"]);
    expect(direction()).toMatchObject({ action: "nod", mood: "happy", say: null });

    // otra actividad: el recuento empieza de nuevo (aunque llegue más alto que el de la anterior)
    seen.calls = [];
    const a2 = open("a2", 2);
    show(input({ state: a2, responses: { count: 0, loaded: false } }));
    show(input({ state: a2, responses: { count: 20, loaded: true } }));
    expect(events().filter((type) => type === "responsesArriving")).toEqual([]);
    show(input({ state: a2, responses: { count: 21, loaded: true } }));
    expect(events().filter((type) => type === "responsesArriving")).toHaveLength(1);
    // el evento solo lleva su tipo: ni el conteo ni nada de las respuestas
    expect(seen.calls.find((call) => call.event.type === "responsesArriving")!.event).toEqual({ type: "responsesArriving" });

    // sin actividad no hay nada que contar
    seen.calls = [];
    show(input({ state: publicState({ revision: 3 }), responses: { count: 0, loaded: false } }));
    show(input({ state: publicState({ revision: 3 }), responses: { count: 5, loaded: true } }));
    expect(events().filter((type) => type === "responsesArriving")).toEqual([]);
  });

  it("screen forbidden: ánimo base curious y ninguna señal", () => {
    const { direction, show } = mount(input({ state: null, screen: "forbidden" }));
    expect(events()).toEqual([]);
    expect(direction()).toEqual({ action: "idle", playKey: 0, mood: "curious", say: null, announce: false });
    expect(vi.getTimerCount()).toBe(0);
    // venir de «Conectando…» retira su señal y no pone otra
    show(input({ state: null, screen: "connecting" }));
    expect(direction().action).toBe("tech-network");
    show(input({ state: null, screen: "forbidden" }));
    expect(direction()).toMatchObject({ action: "idle", mood: "curious" });
  });

  it("controlsNearby siempre false; deriva cheerRound de useCheerRunning", () => {
    const { show, direction } = mount(input({ state: publicState({ revision: 1 }) }));
    const cheer = { id: 2, endsAtMs: T0 + 10_000, totalSec: 10 };
    show(input({ state: publicState({ revision: 2, cheer }) }));
    expect(events()).toEqual(["cheerStarted"]);
    expect(direction()).toMatchObject({ action: "listen", mood: "happy" });
    expect(linesOf("projectorCheer")).toContain(direction().say);

    // la ronda termina sola al llegar `endsAtMs` (reloj de servidor), sin que cambie el estado
    act(() => vi.advanceTimersByTime(10_000));
    expect(events()).toEqual(["cheerStarted", "cheerEnded"]);
    expect(direction()).toMatchObject({ action: "celebrate", mood: "joy" });

    // «Terminar ahora»: `stopCheer` deja la marca con `endsAtMs` = ahora
    rest();
    seen.calls = [];
    const second = { id: 5, endsAtMs: Date.now() + 20_000, totalSec: 20 };
    show(input({ state: publicState({ revision: 5, cheer: second }) }));
    act(() => vi.advanceTimersByTime(3000));
    show(input({ state: publicState({ revision: 6, cheer: { ...second, endsAtMs: Date.now() } }) }));
    expect(events()).toEqual(["cheerStarted", "cheerEnded"]);

    // «Quitar medidor» o navegar con la ronda en curso: la ronda se fue, no «terminó»
    rest();
    seen.calls = [];
    const third = { id: 8, endsAtMs: Date.now() + 20_000, totalSec: 20 };
    show(input({ state: publicState({ revision: 8, cheer: third }) }));
    show(input({ state: publicState({ revision: 9, cheer: null }) }));
    expect(events()).toEqual(["cheerStarted"]);

    // en ninguna llamada al director hay controles cerca, y la superficie es siempre el proyector
    seen.calls = [];
    show(input({ state: publicState({ status: "ended", revision: 10 }), screen: "ended" }));
    show(input({ state: null, screen: "error" }));
    expect(seen.calls.length).toBeGreaterThan(0);
    for (const call of seen.calls) {
      expect(call.ctx.controlsNearby).toBe(false);
      expect(call.surface).toBe("projector");
    }
  });

  it("un final de ronda que no se observó (pestaña oculta) no hace celebrar a Geeky", () => {
    const { show } = mount(input({ state: publicState({ revision: 1 }) }));
    show(input({ state: publicState({ revision: 2, cheer: { id: 2, endsAtMs: T0 + 10_000, totalSec: 10 } }) }));
    Object.defineProperty(document, "hidden", { configurable: true, get: () => true });
    try {
      act(() => vi.advanceTimersByTime(10_000));
      expect(events()).toEqual(["cheerStarted"]);
    } finally {
      Reflect.deleteProperty(document, "hidden");
    }
  });

  it("timerLast10 y timeUp salen de useClockMoments con la hora que eligió pickClock", () => {
    // La cuenta atrás de la actividad (20 s) gana al cronómetro (60 s), como en la ficha del reloj.
    const state = publicState({ activityId: "a1", activityPhase: "open", timer: { endsAtMs: T0 + 60_000, totalSec: 60 }, activityEndsAtMs: T0 + 20_000 });
    const { direction, show } = mount(input({ state }));
    act(() => vi.advanceTimersByTime(9_999));
    expect(events()).toEqual([]);
    act(() => vi.advanceTimersByTime(1));
    expect(events()).toEqual(["timerLast10"]);
    expect(direction()).toMatchObject({ action: "get-attention", mood: "focused", say: null });
    act(() => vi.advanceTimersByTime(10_000));
    expect(events()).toEqual(["timerLast10", "timeUp"]);
    expect(direction()).toMatchObject({ action: "surprised", mood: "neutral" });
    expect(linesOf("projectorTimeUp")).toContain(direction().say);

    // Vencida la actividad manda el cronómetro del presentador: sus momentos llegan a los 50 y 60 s.
    seen.calls = [];
    act(() => vi.advanceTimersByTime(29_999));
    expect(events()).toEqual([]);
    act(() => vi.advanceTimersByTime(1));
    expect(events()).toEqual(["timerLast10"]);
    act(() => vi.advanceTimersByTime(10_000));
    expect(events()).toEqual(["timerLast10", "timeUp"]);

    // Sin reloj no hay temporizadores de reloj; el cronómetro «Empezamos en» de la sala de espera tampoco tiene
    // momentos (M28): sus frases son de un ejercicio, no del inicio de la charla.
    seen.calls = [];
    rest();
    show(input({ state: publicState({ revision: 2 }) }));
    expect(vi.getTimerCount()).toBe(0);
    const now = Date.now();
    show(input({ state: publicState({ status: "lobby", currentSlideId: null, revision: 3, timer: { endsAtMs: now + 15_000, totalSec: 15 } }), screen: "lobby" }));
    act(() => vi.advanceTimersByTime(15_000));
    expect(events().filter((type) => type === "timerLast10" || type === "timeUp")).toEqual([]);
    // pantallas sin reloj a la vista: ni «Gracias» ni un fallo programan nada
    seen.calls = [];
    rest(20_000);
    show(input({ state: publicState({ status: "ended", revision: 4, timer: { endsAtMs: Date.now() + 15_000, totalSec: 15 } }), screen: "ended" }));
    rest(30_000);
    expect(events().filter((type) => type === "timerLast10" || type === "timeUp")).toEqual([]);
  });

  it("devuelve un emit estable (la misma función entre renders) que entra a la misma cola", () => {
    const { hook, show } = mount(input());
    const emit = hook.result.current.emit;
    show(input({ state: publicState({ revision: 2, currentSlideId: "s2" }) }));
    show(input({ state: publicState({ status: "ended", revision: 3 }), screen: "ended" }));
    expect(hook.result.current.emit).toBe(emit);

    // «Celebrar» nace fuera del gancho (onFire de useRoomEffect) y entra a la misma cola: interrumpe lo que suena…
    const live = mount(input({ state: publicState({ revision: 1 }) }));
    live.show(input({ state: publicState({ revision: 2, teams: [{ id: "t1", name: "Jaguares", mission: "m" }] }) }));
    expect(live.direction().action).toBe("tech-connect");
    act(() => live.hook.result.current.emit({ type: "celebrate" }));
    expect(live.direction().action).toBe("celebrate");
    expect(live.direction().mood).toBe("joy");
    // …y cuando termina, Geeky vuelve al reposo de esa misma cola.
    act(() => vi.advanceTimersByTime(busyMs(directGeeky("projector", { type: "celebrate" }, { screen: "live", controlsNearby: false })!)));
    expect(live.direction().action).toBe("idle");
  });

  it("las señales de la sala salen del estado: slide con geeky, tabla de puntos y recarga sin eventos", () => {
    // La primera instantánea no es un evento: recargar a mitad de sesión no anuncia nada.
    const loaded = publicState({
      revision: 7,
      teams: [{ id: "t1", name: "Jaguares", mission: "m" }],
      slide: { title: "T", layout: "content", kicker: null, phone: null, geeky: { action: "idea", say: "Hola" } },
      scoreboard: null,
    });
    const { show, direction } = mount(input({ state: null, screen: "connecting" }), true);
    show(input({ state: loaded }));
    expect(events().filter((type) => type !== "connecting")).toEqual([]);
    expect(direction().action).toBe("idle");

    // Cambia el slide a uno con `geeky`: su acción y su `say`, tal cual.
    show(input({ state: publicState({ ...loaded, revision: 8, currentSlideId: "s2", slide: { title: "T2", layout: "content", kicker: null, phone: null, geeky: { action: "point", say: "Mira aquí" } } }) }));
    expect(direction()).toMatchObject({ action: "point", params: { angle: 160 }, say: "Mira aquí", ttlMs: 6000 });
    // Pasar a otro slide retira la señal y la frase del anterior.
    show(input({ state: publicState({ ...loaded, revision: 9, currentSlideId: "s3", slide: { title: "T3", layout: "content", kicker: null, phone: null, geeky: null } }) }));
    expect(direction()).toMatchObject({ action: "idle", say: null });
  });
});
