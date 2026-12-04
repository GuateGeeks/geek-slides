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

const buzz = vi.hoisted(() => vi.fn());
vi.mock("../../../src/lib/haptics", () => ({ buzz }));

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

import { GEEKY_LINES, type GeekyLineKey } from "../../../src/lib/geeky/lines";
import { usePhoneGeeky } from "../../../src/features/participant/usePhoneGeeky";

/*
 * Geeky del teléfono (spec 9.8, «Cableado»): la página le da el estado público, la conexión, el código de error
 * del oyente y lo que sabe de la persona (si respondió, su opción en el quiz, su equipo); el gancho decide el
 * hueco y convierte lo que pasa en eventos para el director. Las frases se comprueban por pertenencia a su
 * momento del banco, nunca por su texto.
 */

type Input = Parameters<typeof usePhoneGeeky>[0];

const T0 = 1_700_000_000_000;
const linesOf = (key: GeekyLineKey): readonly string[] => GEEKY_LINES[key];
const events = () => seen.calls.map((call) => call.event.type);
const lastCall = (type: string) => seen.calls.filter((call) => call.event.type === type).at(-1)!;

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

const quiz = (allowUpdate = false): NonNullable<PublicState["activity"]> => ({
  id: "a1",
  type: "quiz",
  prompt: "¿Cuál?",
  config: { options: [{ id: "o1", label: "Rojo" }, { id: "o2", label: "Azul" }], points: 100 },
  resultMode: "quiz",
  revealPolicy: "presenter-controlled",
  allowUpdate,
  timeLimitSeconds: null,
});
const withActivity = (over: Partial<PublicState> = {}, allowUpdate = false): PublicState =>
  publicState({ activityId: "a1", activityPhase: "open", activity: quiz(allowUpdate), ...over });
const lobbyState = (over: Partial<PublicState> = {}) => publicState({ status: "lobby", currentSlideId: null, ...over });

const input = (over: Partial<Input> = {}): Input => ({
  state: publicState(),
  connection: "live",
  errorCode: null,
  ownOptionId: null,
  answered: false,
  teamId: null,
  memberLoaded: true,
  ...over,
});

function mount(initial: Input, strict = false) {
  const hook = renderHook((props: Input) => usePhoneGeeky(props), { initialProps: initial, ...(strict ? { wrapper: StrictMode } : {}) });
  return {
    hook,
    show: (next: Input) => hook.rerender(next),
    direction: () => hook.result.current.direction,
    slot: () => hook.result.current.slot,
  };
}

/** Deja terminar la señal actual (y su respiro) para que la siguiente no tenga que esperar turno. */
const rest = (ms = 6000) => act(() => vi.advanceTimersByTime(ms));

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(T0);
  seen.calls = [];
  buzz.mockClear();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("usePhoneGeeky", () => {
  it("slot por pantalla: gone, error, connecting, ended → hero; lobby → lobby; live → cheer si corre el aplausómetro, status si hay actividad, si no slide; FORBIDDEN → null", () => {
    const cheer = { id: 3, endsAtMs: T0 + 10_000, totalSec: 10 };
    const cases: { name: string; props: Input; slot: string | null }[] = [
      { name: "gone", props: input({ state: null, errorCode: "SESSION_ENDED" }), slot: "hero" },
      // la sesión se borró con el estado ya leído: sigue siendo «ya no existe»
      { name: "gone con estado", props: input({ errorCode: "SESSION_ENDED" }), slot: "hero" },
      { name: "error", props: input({ state: null, connection: "offline", errorCode: "UNAVAILABLE" }), slot: "hero" },
      { name: "connecting", props: input({ state: null, connection: "connecting" }), slot: "hero" },
      { name: "connecting sin red", props: input({ state: null, connection: "offline" }), slot: "hero" },
      { name: "ended", props: input({ state: publicState({ status: "ended" }) }), slot: "hero" },
      { name: "lobby", props: input({ state: lobbyState() }), slot: "lobby" },
      { name: "live", props: input(), slot: "slide" },
      { name: "live con actividad abierta", props: input({ state: withActivity() }), slot: "status" },
      { name: "live con actividad cerrada", props: input({ state: withActivity({ activityPhase: "closed" }) }), slot: "status" },
      { name: "live con aplausómetro", props: input({ state: publicState({ cheer }) }), slot: "cheer" },
      // el aplauso manda sobre la actividad cerrada que haya en el slide
      { name: "live con aplausómetro y actividad", props: input({ state: withActivity({ activityPhase: "closed", cheer }) }), slot: "cheer" },
      { name: "aplausómetro ya vencido", props: input({ state: publicState({ cheer: { ...cheer, endsAtMs: T0 - 1 } }) }), slot: "slide" },
      { name: "forbidden", props: input({ state: null, connection: "offline", errorCode: "FORBIDDEN" }), slot: null },
    ];
    for (const c of cases) {
      const { slot, hook } = mount(c.props);
      expect(slot(), c.name).toBe(c.slot);
      hook.unmount();
    }

    // Un aplausómetro en la sala de espera o al terminar no cambia de hueco: el botón solo existe en vivo.
    const waiting = mount(input({ state: lobbyState({ cheer }) }));
    expect(waiting.slot()).toBe("lobby");
    waiting.hook.unmount();

    // La ronda termina sola: el hueco vuelve al del slide sin que cambie el estado.
    const live = mount(input({ state: publicState({ cheer }) }));
    expect(live.slot()).toBe("cheer");
    act(() => vi.advanceTimersByTime(10_000));
    expect(live.slot()).toBe("slide");
    live.hook.unmount();

    // La cuenta equivocada no da señal ni ánimo: la página redirige.
    seen.calls = [];
    const forbidden = mount(input({ state: null, connection: "offline", errorCode: "FORBIDDEN" }));
    expect(events()).toEqual([]);
    rest(3000);
    expect(events()).toEqual([]);
    forbidden.hook.unmount();
  });

  it("emite la señal de entrada al cambiar de pantalla y los eventos de deriveRoomEvents al cambiar el estado", () => {
    const cases: { name: string; props: Input; event: string; screen: string; action: string; mood: string; line: GeekyLineKey }[] = [
      { name: "connecting", props: input({ state: null, connection: "connecting" }), event: "connecting", screen: "connecting", action: "running", mood: "curious", line: "connecting" },
      { name: "lobby", props: input({ state: lobbyState() }), event: "lobbyEntered", screen: "lobby", action: "waving", mood: "happy", line: "lobby" },
      { name: "ended", props: input({ state: publicState({ status: "ended" }) }), event: "sessionEnded", screen: "ended", action: "waving", mood: "love", line: "sessionEnded" },
      { name: "gone", props: input({ state: null, errorCode: "SESSION_ENDED" }), event: "sessionGone", screen: "gone", action: "shrug", mood: "neutral", line: "sessionGone" },
      { name: "error", props: input({ state: null, connection: "offline", errorCode: "UNAVAILABLE" }), event: "error", screen: "error", action: "failed", mood: "worried", line: "error" },
    ];
    for (const c of cases) {
      seen.calls = [];
      const { direction, hook } = mount(c.props);
      expect(events(), c.name).toEqual([c.event]);
      expect(seen.calls[0]!.surface).toBe("phone");
      expect(seen.calls[0]!.ctx.screen).toBe(c.screen);
      expect(direction().action, c.name).toBe(c.action);
      expect(direction().mood, c.name).toBe(c.mood);
      expect(linesOf(c.line), c.name).toContain(direction().say);
      expect(direction().announce).toBe(false);
      hook.unmount();
    }

    // En vivo no hay señal de entrada, y cargar a mitad de sesión no anuncia nada: reposo neutro.
    seen.calls = [];
    const live = mount(input({ state: publicState({ teams: [{ id: "t1", name: "Jade", mission: "m" }] }), teamId: "t1" }));
    expect(events()).toEqual([]);
    expect(live.direction()).toEqual({ action: "idle", playKey: 0, mood: "neutral", say: null, announce: false });
    live.hook.unmount();

    // Ánimo de reposo: sala de espera `curious` (el grupo de Geeky cambió `baseMood` en la ola de arreglos: el párpado
    // inferior de `happy`, quieto a tamaño de teléfono, se leía como cansancio), final `love`, sin conexión `worried`,
    // actividad abierta sin responder `curious`.
    const lobby = mount(input({ state: lobbyState() }));
    rest();
    expect(lobby.direction()).toMatchObject({ action: "idle", mood: "curious" });
    lobby.hook.unmount();
    const ended = mount(input({ state: publicState({ status: "ended" }) }));
    rest();
    expect(ended.direction()).toMatchObject({ action: "idle", mood: "love" });
    ended.hook.unmount();
    const offline = mount(input({ state: null, connection: "offline" }));
    expect(offline.direction()).toMatchObject({ action: "idle", mood: "worried" });
    offline.hook.unmount();
    const answering = mount(input({ state: withActivity() }));
    expect(answering.direction()).toMatchObject({ action: "idle", mood: "curious" });
    answering.show(input({ state: withActivity(), answered: true }));
    expect(answering.direction()).toMatchObject({ action: "idle", mood: "neutral" });
    answering.hook.unmount();

    // Cambiar de pantalla emite la entrada de la nueva y retira la de la anterior.
    seen.calls = [];
    const mountedAt = Date.now();
    const page = mount(input({ state: null, connection: "connecting" }));
    expect(page.direction().action).toBe("running");
    act(() => vi.advanceTimersByTime(600));
    page.show(input({ state: lobbyState() }));
    expect(events()).toEqual(["connecting", "lobbyEntered"]);
    expect(page.direction().action).toBe("waving");
    expect(page.direction().cueAt).toBe(mountedAt + 600);
    expect(linesOf("lobby")).toContain(page.direction().say);

    // De la sala de espera al primer slide: `sessionStarted` sale del estado, no de la pantalla.
    seen.calls = [];
    page.show(input({ state: publicState({ revision: 2 }) }));
    expect(events()).toEqual(["slideChanged", "sessionStarted"]);
    expect(lastCall("slideChanged").event).toMatchObject({ slideId: "s1", hint: true, geeky: null });
    expect(lastCall("slideChanged").ctx.screen).toBe("live");
    expect(page.direction()).toMatchObject({ action: "jumping", mood: "joy" });
    expect(linesOf("sessionStarted")).toContain(page.direction().say);

    // Otro slide sin nada que hacer en el teléfono: Geeky señala hacia arriba (la pista se enfría 12 s).
    rest(13_000);
    seen.calls = [];
    page.show(input({ state: publicState({ revision: 3, currentSlideId: "s2" }) }));
    expect(events()).toEqual(["slideChanged"]);
    expect(page.direction()).toMatchObject({ action: "point", params: { angle: 90 }, mood: "curious" });
    expect(linesOf("slideHint")).toContain(page.direction().say);

    // Un slide con actividad retira la pista; cerrar la actividad y publicar un quiz con la respuesta propia da veredicto.
    seen.calls = [];
    page.show(input({ state: withActivity({ revision: 4, currentSlideId: "s3" }) }));
    expect(events()).toEqual(["slideChanged"]);
    expect(lastCall("slideChanged").event).toMatchObject({ hint: false });
    expect(page.direction()).toMatchObject({ action: "idle", say: null });
    seen.calls = [];
    page.show(
      input({
        state: withActivity({
          revision: 5,
          currentSlideId: "s3",
          activityPhase: "closed",
          resultsVisible: true,
          results: { type: "quiz", respondents: 2, counts: { o1: 1, o2: 1 }, correctOptionId: "o1", correctCount: 1 },
        }),
        ownOptionId: "o1",
        answered: true,
      }),
    );
    expect(events()).toEqual(["activityClosed", "resultsPublished", "quizVerdict"]);
    expect(lastCall("quizVerdict").event).toEqual({ type: "quizVerdict", correct: true });
    expect(page.direction()).toMatchObject({ action: "celebrate", mood: "joy" });
    expect(linesOf("quizCorrect")).toContain(page.direction().say);

    // Equipo propio asignado con el miembro ya leído antes y después.
    rest();
    seen.calls = [];
    page.show(input({ state: publicState({ revision: 6, currentSlideId: "s3", teams: [{ id: "t1", name: "Jade", mission: "m" }] }), teamId: "t1" }));
    expect(events()).toEqual(["teamsFormed", "ownTeamAssigned"]);
    expect(page.direction()).toMatchObject({ action: "waving", mood: "happy" });
    expect(linesOf("ownTeamAssigned")).toContain(page.direction().say);

    // Fin de la sesión: el `diff` y la entrada de la pantalla final llevan la misma clave y suenan una vez.
    rest();
    seen.calls = [];
    page.show(input({ state: publicState({ revision: 7, status: "ended" }) }));
    expect(new Set(events())).toEqual(new Set(["sessionEnded"]));
    const endedAt = page.direction().cueAt;
    expect(page.direction()).toMatchObject({ action: "waving", mood: "love" });
    rest(1000);
    expect(page.direction().cueAt).toBe(endedAt);
    rest();
    expect(page.direction()).toMatchObject({ action: "idle", mood: "love" });
    // en ninguna llamada al director la superficie es otra que el teléfono, y ningún evento lleva datos de personas
    for (const call of seen.calls) expect(call.surface).toBe("phone");
  });

  it("controlsNearby con actividad abierta editable o aplausómetro en curso", () => {
    const nearby = () => seen.calls.at(-1)!.ctx.controlsNearby;
    const probe = (hook: ReturnType<typeof mount>["hook"]) => act(() => hook.result.current.emit({ type: "celebrate" }));

    // slide sin actividad: no hay controles junto a Geeky
    const slide = mount(input());
    probe(slide.hook);
    expect(nearby()).toBe(false);
    expect(slide.direction().action).toBe("celebrate");
    slide.hook.unmount();

    // actividad abierta sin responder: la entrada está viva
    const answering = mount(input({ state: withActivity() }));
    probe(answering.hook);
    expect(nearby()).toBe(true);
    expect(answering.direction().action).toBe("giggle");
    answering.hook.unmount();

    // abierta, ya respondida y sin cambios permitidos: la entrada está apagada
    const once = mount(input({ state: withActivity(), answered: true }));
    probe(once.hook);
    expect(nearby()).toBe(false);
    once.hook.unmount();

    // abierta, ya respondida y editable: se puede volver a enviar
    const editable = mount(input({ state: withActivity({}, true), answered: true }));
    probe(editable.hook);
    expect(nearby()).toBe(true);
    editable.hook.unmount();

    // cerrada: no queda ningún control
    const closed = mount(input({ state: withActivity({ activityPhase: "closed" }, true), answered: true }));
    probe(closed.hook);
    expect(nearby()).toBe(false);
    closed.hook.unmount();

    // aplausómetro en curso: el botón gigante está al lado
    const cheer = { id: 3, endsAtMs: T0 + 10_000, totalSec: 10 };
    const clapping = mount(input({ state: publicState({ cheer }) }));
    probe(clapping.hook);
    expect(nearby()).toBe(true);
    expect(clapping.direction().action).toBe("giggle");
    // al terminar la ronda deja de haberlos
    act(() => vi.advanceTimersByTime(10_000));
    rest();
    probe(clapping.hook);
    expect(nearby()).toBe(false);
    clapping.hook.unmount();

    // fuera de la vista en vivo nunca hay controles junto a Geeky
    const lobby = mount(input({ state: lobbyState({ cheer: { ...cheer, endsAtMs: Date.now() + 10_000 } }) }));
    probe(lobby.hook);
    expect(nearby()).toBe(false);
  });

  it("connectionLost solo tras 1500 ms seguidos sin conexión; connecting no cuenta", () => {
    const state = publicState();
    const { show, direction } = mount(input({ state }));
    show(input({ state, connection: "offline" }));
    act(() => vi.advanceTimersByTime(1499));
    expect(events()).not.toContain("connectionLost");
    // el ánimo de reposo ya es de preocupación
    expect(direction()).toMatchObject({ action: "idle", mood: "worried" });
    act(() => vi.advanceTimersByTime(1));
    expect(events().filter((type) => type === "connectionLost")).toHaveLength(1);
    expect(direction()).toMatchObject({ action: "searching", mood: "worried" });
    expect(linesOf("connectionLost")).toContain(direction().say);

    // vuelve la conexión: se cancela la búsqueda y Geeky asiente
    show(input({ state, connection: "live" }));
    expect(events()).toContain("connectionRestored");
    expect(direction()).toMatchObject({ action: "nod", mood: "happy" });
    expect(linesOf("connectionRestored")).toContain(direction().say);

    // un corte que dura menos de 1500 ms no llega a ser «perdida»
    rest(12_000);
    seen.calls = [];
    show(input({ state, connection: "offline" }));
    act(() => vi.advanceTimersByTime(1000));
    show(input({ state, connection: "live" }));
    rest(5000);
    expect(events()).not.toContain("connectionLost");

    // los 1500 ms son seguidos: dos cortes de 1 s separados no suman
    rest(12_000);
    seen.calls = [];
    show(input({ state, connection: "offline" }));
    act(() => vi.advanceTimersByTime(1000));
    show(input({ state, connection: "connecting" }));
    act(() => vi.advanceTimersByTime(200));
    show(input({ state, connection: "offline" }));
    act(() => vi.advanceTimersByTime(1000));
    expect(events()).not.toContain("connectionLost");
    act(() => vi.advanceTimersByTime(500));
    expect(events().filter((type) => type === "connectionLost")).toHaveLength(1);

    // «connecting» no es «perdida», por mucho que dure
    rest(12_000);
    seen.calls = [];
    const fresh = mount(input({ state: null, connection: "connecting" }));
    rest(10_000);
    expect(events()).toEqual(["connecting"]);
    fresh.hook.unmount();

    // sin conexión y sin estado todavía: también se avisa, y la señal de «conectando» no suena
    seen.calls = [];
    const cold = mount(input({ state: null, connection: "offline" }));
    expect(events()).toEqual([]);
    act(() => vi.advanceTimersByTime(1500));
    expect(events()).toEqual(["connectionLost"]);
    expect(cold.direction().action).toBe("searching");
    cold.hook.unmount();

    // desmontar antes de los 1500 ms no deja el aviso programado
    seen.calls = [];
    const gone = mount(input({ state, connection: "offline" }));
    gone.hook.unmount();
    act(() => vi.advanceTimersByTime(5000));
    expect(events()).not.toContain("connectionLost");
  });

  it("timeUp vibra una vez (buzz('timeUp')) y timerLast10 lleva relevant", () => {
    // Slide sin actividad con el cronómetro del presentador: los últimos 10 s importan.
    const { show, direction, hook } = mount(input({ state: publicState({ timer: { endsAtMs: T0 + 20_000, totalSec: 20 } }) }));
    act(() => vi.advanceTimersByTime(9_999));
    expect(events()).toEqual([]);
    act(() => vi.advanceTimersByTime(1));
    expect(events()).toEqual(["timerLast10"]);
    expect(lastCall("timerLast10").event).toEqual({ type: "timerLast10", relevant: true });
    expect(direction()).toMatchObject({ action: "get-attention", mood: "focused" });
    expect(linesOf("timerLast10")).toContain(direction().say);
    expect(buzz).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(10_000));
    expect(events()).toEqual(["timerLast10", "timeUp"]);
    expect(direction()).toMatchObject({ action: "surprised", mood: "neutral" });
    expect(linesOf("timeUp")).toContain(direction().say);
    expect(buzz.mock.calls).toEqual([["timeUp"]]);
    // volver a pintar con el mismo reloj ya vencido no vibra otra vez
    show(input({ state: publicState({ revision: 2, timer: { endsAtMs: T0 + 20_000, totalSec: 20 } }) }));
    rest(5000);
    expect(buzz).toHaveBeenCalledTimes(1);
    hook.unmount();

    // Actividad abierta sin responder: Geeky no está en pantalla y el aviso no es relevante.
    const relevantWith = (props: Input) => {
      seen.calls = [];
      const page = mount(props);
      act(() => vi.advanceTimersByTime(5_000));
      const call = lastCall("timerLast10");
      page.hook.unmount();
      return call.event.relevant;
    };
    const ends = () => ({ activityEndsAtMs: Date.now() + 15_000 });
    expect(relevantWith(input({ state: withActivity(ends()) }))).toBe(false);
    // respondida y sin cambios posibles: tampoco
    expect(relevantWith(input({ state: withActivity(ends()), answered: true }))).toBe(false);
    // respondida y editable: sí (aún puede ajustarla)
    expect(relevantWith(input({ state: withActivity(ends(), true), answered: true }))).toBe(true);
    // actividad cerrada: no hay actividad abierta, vale como slide
    expect(relevantWith(input({ state: withActivity({ activityPhase: "closed", timer: { endsAtMs: Date.now() + 15_000, totalSec: 15 } }) }))).toBe(true);

    // La cuenta atrás de la actividad gana al cronómetro, como en la cabecera (pickClock).
    seen.calls = [];
    buzz.mockClear();
    const now = Date.now();
    const both = mount(input({ state: withActivity({ timer: { endsAtMs: now + 60_000, totalSec: 60 }, activityEndsAtMs: now + 12_000 }) }));
    act(() => vi.advanceTimersByTime(12_000));
    expect(events()).toEqual(["timerLast10", "timeUp"]);
    expect(buzz).toHaveBeenCalledTimes(1);
    both.hook.unmount();
    // En la sala de espera, el «Empezamos en» no es un ejercicio: ni frases de últimos segundos ni vibración en
    // cero (spec 9.8 «relevant» habla de un slide; las filas de la sala en 9.10 son solo lobby y poke).
    seen.calls = [];
    buzz.mockClear();
    const lobby = mount(input({ state: lobbyState({ timer: { endsAtMs: Date.now() + 15_000, totalSec: 15 } }) }));
    act(() => vi.advanceTimersByTime(15_000));
    expect(events()).toEqual(["lobbyEntered"]);
    expect(buzz).not.toHaveBeenCalled();
    lobby.hook.unmount();

    // Sin reloj no queda ningún temporizador; con la sesión terminada el reloj ya no cuenta.
    seen.calls = [];
    buzz.mockClear();
    const plain = mount(input());
    expect(vi.getTimerCount()).toBe(0);
    plain.hook.unmount();
    const ended = mount(input({ state: publicState({ status: "ended", timer: { endsAtMs: Date.now() + 15_000, totalSec: 15 } }) }));
    rest(30_000);
    expect(events().filter((type) => type === "timerLast10" || type === "timeUp")).toEqual([]);
    expect(buzz).not.toHaveBeenCalled();
    ended.hook.unmount();
  });

  it("la segunda pasada de StrictMode no vuelve a emitir", () => {
    // Entrada: una sola por pantalla, aunque los efectos corran dos veces.
    const page = mount(input({ state: lobbyState() }), true);
    expect(events()).toEqual(["lobbyEntered"]);
    const startedAt = page.direction().cueAt;

    // Eventos del estado: una vez cada uno.
    act(() => vi.advanceTimersByTime(600));
    seen.calls = [];
    page.show(input({ state: publicState({ revision: 2 }) }));
    expect(events()).toEqual(["slideChanged", "sessionStarted"]);
    expect(page.direction().cueAt).not.toBe(startedAt);

    // Volver a pintar con lo mismo no emite nada.
    seen.calls = [];
    page.show(input({ state: publicState({ revision: 2 }) }));
    page.show(input({ state: publicState({ revision: 2 }) }));
    expect(events()).toEqual([]);

    // Sin conexión: un solo aviso a los 1500 ms.
    page.show(input({ state: publicState({ revision: 2 }), connection: "offline" }));
    act(() => vi.advanceTimersByTime(3000));
    expect(events()).toEqual(["connectionLost"]);

    // El error del oyente: uno.
    rest(12_000);
    seen.calls = [];
    page.show(input({ state: publicState({ revision: 2 }), connection: "offline", errorCode: "UNAVAILABLE" }));
    expect(events()).toEqual(["error"]);
    page.hook.unmount();

    // Montar ya en una pantalla con error: una sola señal.
    seen.calls = [];
    const failed = mount(input({ state: null, connection: "offline", errorCode: "UNAVAILABLE" }), true);
    expect(events()).toEqual(["error"]);
    rest(3000);
    expect(events()).toEqual(["error"]);
    failed.hook.unmount();
  });

  it("un error del oyente con el estado ya leído emite error sin cambiar de slot (reacciona el Geeky del hueco actual)", () => {
    const state = withActivity({ activityPhase: "closed" });
    const { show, direction, slot, hook } = mount(input({ state, answered: true }));
    expect(slot()).toBe("status");
    expect(events()).toEqual([]);

    show(input({ state, answered: true, connection: "offline", errorCode: "UNAVAILABLE" }));
    expect(slot()).toBe("status");
    expect(events()).toEqual(["error"]);
    expect(lastCall("error").ctx.screen).toBe("live");
    expect(direction()).toMatchObject({ action: "failed", mood: "worried" });
    expect(linesOf("error")).toContain(direction().say);
    // un solo mensaje por problema: el aviso ya dice qué pasó, y no se suma el de «sin conexión»
    rest(8000);
    expect(events()).toEqual(["error"]);

    // «Reintentar» limpia el error; si vuelve a fallar, Geeky vuelve a reaccionar
    show(input({ state, answered: true, connection: "connecting" }));
    expect(slot()).toBe("status");
    show(input({ state, answered: true, connection: "offline", errorCode: "UNAVAILABLE" }));
    expect(events()).toEqual(["error", "error"]);
    expect(direction().action).toBe("failed");

    // lo mismo en la sala de espera y con el slide a la vista: el hueco no cambia
    hook.unmount();
    seen.calls = [];
    const lobby = mount(input({ state: lobbyState() }));
    lobby.show(input({ state: lobbyState(), connection: "offline", errorCode: "UNAVAILABLE" }));
    expect(lobby.slot()).toBe("lobby");
    expect(events()).toEqual(["lobbyEntered", "error"]);
    expect(lobby.direction().action).toBe("failed");
  });

  it("devuelve un emit estable que entra a la misma cola, y el final de una ronda no observada no hace reír a Geeky", () => {
    const { hook, show, direction } = mount(input());
    const emit = hook.result.current.emit;
    show(input({ state: publicState({ revision: 2, currentSlideId: "s2" }) }));
    expect(hook.result.current.emit).toBe(emit);
    rest();
    act(() => emit({ type: "responseAccepted", editable: false }));
    expect(direction()).toMatchObject({ action: "nod", mood: "happy" });
    expect(linesOf("responseAccepted")).toContain(direction().say);

    // empieza y termina una ronda con la pestaña a la vista: `listen`, luego `giggle`
    rest();
    seen.calls = [];
    show(input({ state: publicState({ revision: 3, currentSlideId: "s2", cheer: { id: 3, endsAtMs: Date.now() + 10_000, totalSec: 10 } }) }));
    expect(events()).toEqual(["cheerStarted"]);
    expect(direction()).toMatchObject({ action: "listen", mood: "happy" });
    expect(linesOf("cheer")).toContain(direction().say);
    act(() => vi.advanceTimersByTime(10_000));
    expect(events()).toEqual(["cheerStarted", "cheerEnded"]);
    expect(direction().action).toBe("giggle");

    // con la pestaña oculta el final no se observa
    rest();
    seen.calls = [];
    show(input({ state: publicState({ revision: 4, currentSlideId: "s2", cheer: { id: 4, endsAtMs: Date.now() + 10_000, totalSec: 10 } }) }));
    Object.defineProperty(document, "hidden", { configurable: true, get: () => true });
    try {
      act(() => vi.advanceTimersByTime(10_000));
      expect(events()).toEqual(["cheerStarted"]);
    } finally {
      Reflect.deleteProperty(document, "hidden");
    }
  });

  it("sala de espera: el globo queda fijo en reposo (balloonHold) con la frase de entrada y después con la de cada toque; en las demás pantallas, no", () => {
    const { hook, show, direction } = mount(input({ state: lobbyState() }));
    expect(direction().balloonHold).toBe(true);
    expect(linesOf("lobby")).toContain(direction().say);
    // la señal termina y Geeky reposa: la frase de la sala sigue siendo la del globo
    rest(60_000);
    expect(direction().action).toBe("idle");
    expect(direction().balloonHold).toBe(true);
    expect(linesOf("lobby")).toContain(direction().say);
    // un toque la sustituye, y esa también se queda
    act(() => hook.result.current.emit({ type: "poked", count: 1, total: 1 }));
    rest(60_000);
    expect(direction().balloonHold).toBe(true);
    expect(linesOf("poke")).toContain(direction().say);

    // en vivo, al terminar y en las pantallas de héroe el globo vuelve a su vida de siempre
    const others: Input[] = [
      input(),
      input({ state: withActivity() }),
      input({ state: publicState({ status: "ended" }) }),
      input({ state: null, connection: "connecting" }),
      input({ state: null, errorCode: "SESSION_ENDED" }),
    ];
    for (const props of others) {
      show(props);
      expect(direction().balloonHold, props.state?.status ?? props.errorCode ?? props.connection).toBeUndefined();
    }
  });
});
