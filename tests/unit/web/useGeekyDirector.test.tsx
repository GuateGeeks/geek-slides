// @vitest-environment jsdom
import { StrictMode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, renderHook } from "@testing-library/react";
import type { GeekyMood } from "../../../src/components/geeky/catalog";
import { Geeky, type GeekyProps } from "../../../src/components/geeky/Geeky";
import { busyMs } from "../../../src/lib/geeky/cueQueue";
import { directGeeky, type DirectorContext, type Surface } from "../../../src/lib/geeky/director";
import { GEEKY_LINES, type GeekyLineKey } from "../../../src/lib/geeky/lines";
import { useGeekyDirector, type GeekyDirection } from "../../../src/lib/geeky/useGeekyDirector";

/*
 * Gancho del director (spec 9.8): eventos de la sala → lo que `<Geeky>` debe mostrar. La frase se comprueba
 * por pertenencia a `GEEKY_LINES[momento]`, nunca por su texto literal (regla 7 del plan).
 */

const T0 = 1_700_000_000_000;
const linesOf = (key: GeekyLineKey): readonly string[] => GEEKY_LINES[key];

type Props = { surface: Surface; mood: GeekyMood; scope: string | null; ctx: DirectorContext };
const LOBBY: Props = { surface: "phone", mood: "happy", scope: "lobby", ctx: { screen: "lobby", controlsNearby: false } };
const LIVE: Props = { surface: "phone", mood: "neutral", scope: "slide:s1", ctx: { screen: "live", controlsNearby: false } };

function setup(initialProps: Props = LOBBY, strict = false) {
  return renderHook((props: Props) => useGeekyDirector(props.surface, props.mood, props.scope, props.ctx), {
    initialProps,
    ...(strict ? { wrapper: StrictMode } : {}),
  });
}

/** Duración nominal de la señal que el director da a un evento. */
const busyOf = (surface: Surface, event: Parameters<typeof directGeeky>[1], ctx: DirectorContext) => busyMs(directGeeky(surface, event, ctx)!);

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(T0);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("useGeekyDirector", () => {
  it("en reposo devuelve { action: 'idle', playKey: seq, mood: base, say: null, announce: false }", () => {
    const { result, rerender } = setup();
    expect(result.current.direction).toEqual({ action: "idle", playKey: 0, mood: "happy", say: null, announce: false });
    expect(Object.keys(result.current.direction).sort()).toEqual(["action", "announce", "mood", "playKey", "say"]);
    // el ánimo de reposo es el que llega por parámetro
    rerender({ ...LOBBY, mood: "worried" });
    expect(result.current.direction).toEqual({ action: "idle", playKey: 0, mood: "worried", say: null, announce: false });
    // en reposo no hay ningún temporizador pendiente
    expect(vi.getTimerCount()).toBe(0);
  });

  it("emit de un evento con señal devuelve su acción, cueAt, ttlMs y una frase que pertenece a GEEKY_LINES[momento]", () => {
    const { result } = setup();
    act(() => result.current.emit({ type: "lobbyEntered" }));
    const { direction } = result.current;
    expect(direction).toMatchObject({ action: "waving", playKey: 1, cueAt: T0, ttlMs: 15000, mood: "happy", announce: false });
    expect(linesOf("lobby")).toContain(direction.say);
    // sin encadenada ni parámetros, esas llaves no viajan
    expect(Object.keys(direction).sort()).toEqual(["action", "announce", "cueAt", "mood", "playKey", "say", "sayAt", "ttlMs"]);

    // una señal de más prioridad la sustituye, con su ánimo y su frase
    act(() => {
      vi.advanceTimersByTime(500);
      result.current.emit({ type: "connectionLost" });
    });
    expect(result.current.direction).toMatchObject({ action: "searching", playKey: 2, cueAt: T0 + 500, ttlMs: 4000, mood: "worried" });
    expect(linesOf("connectionLost")).toContain(result.current.direction.say);
  });

  it("los parámetros de la señal viajan con ella y un evento sin fila no cambia nada", () => {
    const { result } = setup(LIVE);
    act(() => result.current.emit({ type: "arrival" }, { type: "teamsFormed" }));
    expect(result.current.direction).toEqual({ action: "idle", playKey: 0, mood: "neutral", say: null, announce: false });
    act(() => result.current.emit({ type: "slideChanged", slideId: "s1", hint: true, geeky: null }));
    expect(result.current.direction).toMatchObject({ action: "point", params: { angle: 90 }, playKey: 1, mood: "curious" });
    expect(linesOf("slideHint")).toContain(result.current.direction.say);
  });

  it("varios eventos en la misma llamada: gana la prioridad y la de igual prioridad espera su turno", () => {
    const { result } = setup(LIVE);
    act(() => result.current.emit({ type: "activityClosed" }, { type: "resultsPublished", activityId: "q1", quizRatio: 0.8 }, { type: "quizVerdict", correct: true }));
    expect(result.current.direction).toMatchObject({ action: "celebrate", mood: "joy", cueAt: T0 });
    expect(linesOf("quizCorrect")).toContain(result.current.direction.say);
    // al terminar el veredicto suena la que esperaba, con la hora del evento original
    act(() => vi.advanceTimersByTime(busyOf("phone", { type: "quizVerdict", correct: true }, LIVE.ctx)));
    expect(result.current.direction).toMatchObject({ action: "review", mood: "curious", cueAt: T0, ttlMs: 4000 });
    expect(linesOf("resultsPublished")).toContain(result.current.direction.say);
  });

  it("al terminar el tiempo de la señal vuelve a idle con el mismo playKey y la frase sigue", () => {
    const { result } = setup();
    act(() => result.current.emit({ type: "lobbyEntered" }));
    const playing = result.current.direction;
    const busy = busyOf("phone", { type: "lobbyEntered" }, LOBBY.ctx);
    act(() => vi.advanceTimersByTime(busy - 1));
    expect(result.current.direction).toEqual(playing);
    act(() => vi.advanceTimersByTime(1));
    expect(result.current.direction).toEqual({ action: "idle", playKey: playing.playKey, mood: "happy", say: playing.say, sayAt: T0, announce: false });
    expect(linesOf("lobby")).toContain(result.current.direction.say);
    // ya no queda ningún temporizador
    expect(vi.getTimerCount()).toBe(0);
  });

  it("al cambiar el scope se retira la señal de otro ámbito: playKey cambia y say es null", () => {
    const CONNECTING: Props = { surface: "phone", mood: "neutral", scope: "connecting", ctx: { screen: "connecting", controlsNearby: false } };
    const { result, rerender } = setup(CONNECTING);
    act(() => result.current.emit({ type: "connecting" }));
    expect(result.current.direction).toMatchObject({ action: "running", playKey: 1 });
    expect(linesOf("connecting")).toContain(result.current.direction.say);

    rerender(LOBBY);
    expect(result.current.direction).toEqual({ action: "idle", playKey: 2, mood: "happy", say: null, announce: false });
    expect(vi.getTimerCount()).toBe(0);

    // la señal de entrada de la pantalla nueva empieza ya, sin esperar a la que se retiró
    act(() => result.current.emit({ type: "lobbyEntered" }));
    expect(result.current.direction).toMatchObject({ action: "waving", playKey: 3, cueAt: T0 });
    expect(linesOf("lobby")).toContain(result.current.direction.say);

    // una frase que ya quedó sola (su acción terminó) también se va al cambiar de pantalla
    act(() => vi.advanceTimersByTime(busyOf("phone", { type: "lobbyEntered" }, LOBBY.ctx)));
    expect(result.current.direction).toMatchObject({ action: "idle", playKey: 3 });
    expect(result.current.direction.say).not.toBeNull();
    rerender(LIVE);
    expect(result.current.direction).toEqual({ action: "idle", playKey: 3, mood: "neutral", say: null, announce: false });
  });

  it("sayAt es cuándo empezó la señal de la frase: viaja con ella, sigue igual en reposo y sin frase no viaja", () => {
    const { result } = setup();
    act(() => result.current.emit({ type: "lobbyEntered" }));
    expect(result.current.direction.sayAt).toBe(T0);
    // una que espera y empieza más tarde lleva su propio inicio
    act(() => vi.advanceTimersByTime(300));
    act(() => result.current.emit({ type: "poked", count: 1, total: 1 }));
    expect(result.current.direction).toMatchObject({ action: "waving", sayAt: T0 });
    act(() => vi.advanceTimersByTime(busyOf("phone", { type: "lobbyEntered" }, LOBBY.ctx) - 300));
    expect(linesOf("poke")).toContain(result.current.direction.say);
    const pokeAt = T0 + busyOf("phone", { type: "lobbyEntered" }, LOBBY.ctx);
    expect(result.current.direction.sayAt).toBe(pokeAt);
    // en reposo la frase y su inicio se quedan
    act(() => vi.advanceTimersByTime(10_000));
    expect(result.current.direction).toMatchObject({ action: "idle", sayAt: pokeAt });
    // una señal muda borra la frase y con ella sayAt
    act(() => result.current.emit({ type: "cheerEnded" }));
    expect(result.current.direction.say).toBeNull();
    expect("sayAt" in result.current.direction).toBe(false);
  });

  it("una frase sin ámbito no se repite al montarse Geeky en otro hueco tras cambiar de slide", () => {
    // El Aplausómetro empieza, Geeky dice su frase y la ronda se va con el slide (sin cheerEnded): Geeky cambia de hueco
    const { result, rerender } = setup(LIVE);
    act(() => result.current.emit({ type: "cheerStarted" }));
    const first = render(<Geeky {...result.current.direction} />);
    const balloon = () => document.querySelector("[data-geeky-balloon]")!;
    expect(balloon().getAttribute("data-visible")).toBe("true");
    expect(linesOf("cheer")).toContain(balloon().textContent);
    act(() => vi.advanceTimersByTime(20_000));
    expect(balloon().getAttribute("data-visible")).toBe("false");
    first.unmount();
    rerender({ ...LIVE, scope: "slide:s2" });
    // la frase sigue guardada en la cola, pero el globo nuevo ya no la saca
    expect(linesOf("cheer")).toContain(result.current.direction.say);
    render(<Geeky {...result.current.direction} />);
    expect(balloon().getAttribute("data-visible")).toBe("false");
    expect(balloon().textContent).toBe("");
  });

  it("una señal sin ámbito sigue sonando al cambiar de slide", () => {
    const { result, rerender } = setup(LIVE);
    act(() => result.current.emit({ type: "responseAccepted", editable: true }));
    const playing = result.current.direction;
    expect(linesOf("responseAcceptedEditable")).toContain(playing.say);
    rerender({ ...LIVE, scope: "slide:s2" });
    expect(result.current.direction).toEqual(playing);
  });

  it("la frase de un slide (say.text) sale literal", () => {
    const { result } = setup({ surface: "projector", mood: "neutral", scope: "slide:s4", ctx: { screen: "live", controlsNearby: false } });
    const text = "<b>Mira</b> & compara";
    act(() => result.current.emit({ type: "slideChanged", slideId: "s4", hint: false, geeky: { action: "point", say: text } }));
    expect(result.current.direction).toEqual({ action: "point", params: { angle: 160 }, playKey: 1, cueAt: T0, ttlMs: 6000, mood: "neutral", say: text, sayAt: T0, announce: false });
    // sin frase en el slide, el globo queda vacío
    act(() => result.current.emit({ type: "celebrate" }));
    expect(result.current.direction).toMatchObject({ action: "celebrate", say: null });
  });

  it("el temporizador despacha tick con Math.max(Date.now(), until)", () => {
    const { result } = setup();
    act(() => result.current.emit({ type: "lobbyEntered" }));
    expect(result.current.direction.action).toBe("waving");
    // el reloj retrocede una hora: al saltar el temporizador, `Date.now()` sigue por debajo de `until`
    vi.setSystemTime(T0 - 3_600_000);
    act(() => vi.advanceTimersByTime(busyOf("phone", { type: "lobbyEntered" }, LOBBY.ctx)));
    expect(Date.now()).toBeLessThan(T0);
    // la señal termina igualmente y no queda nada pendiente
    expect(result.current.direction).toMatchObject({ action: "idle", playKey: 1 });
    expect(vi.getTimerCount()).toBe(0);
  });

  it("toques: la frase se anuncia mientras dure, alterna variante y cinco seguidos acaban en dizzy", () => {
    const { result } = setup();
    act(() => result.current.emit({ type: "poked", count: 1, total: 0 }));
    const first = result.current.direction;
    expect(first).toMatchObject({ action: "giggle", playKey: 1, mood: "happy", announce: true });
    expect(linesOf("poke")).toContain(first.say);
    // en reposo la frase sigue y sigue anunciada: el globo no cambia de papel a mitad de frase
    act(() => vi.advanceTimersByTime(2500));
    expect(result.current.direction).toEqual({ action: "idle", playKey: 1, mood: "happy", say: first.say, sayAt: T0, announce: true });

    // el siguiente toque trae otra variante: nadie ve la misma dos veces seguidas
    act(() => result.current.emit({ type: "poked", count: 1, total: 1 }));
    const second = result.current.direction;
    expect(second).toMatchObject({ action: "nod", playKey: 2, announce: true });
    expect(linesOf("poke")).toContain(second.say);
    expect(second.say).not.toBe(first.say);
    const lines = linesOf("poke");
    expect(lines.indexOf(second.say!)).toBe((lines.indexOf(first.say!) + 1) % lines.length);

    // una señal que no es un toque deja de anunciar
    act(() => result.current.emit({ type: "responseAccepted", editable: false }));
    expect(result.current.direction).toMatchObject({ action: "nod", playKey: 3, announce: false });
    act(() => vi.advanceTimersByTime(2500));
    expect(result.current.direction).toMatchObject({ action: "idle", playKey: 3, announce: false });

    // cinco toques en la ventana: mareo, que interrumpe al toque normal
    act(() => result.current.emit({ type: "poked", count: 1, total: 2 }));
    expect(result.current.direction.action).toBe("surprised");
    act(() => {
      vi.advanceTimersByTime(300);
      result.current.emit({ type: "poked", count: 5, total: 6 });
    });
    expect(result.current.direction).toMatchObject({ action: "dizzy", mood: "surprised", announce: true });
  });

  it("lee el contexto del último render: con controlsNearby la celebración es contenida", () => {
    const { result, rerender } = setup(LIVE);
    const emit = result.current.emit;
    rerender({ ...LIVE, ctx: { screen: "live", controlsNearby: true } });
    // `emit` es estable entre renders
    expect(result.current.emit).toBe(emit);
    act(() => emit({ type: "celebrate" }));
    expect(result.current.direction).toMatchObject({ action: "giggle", mood: "joy", ttlMs: 5000 });
    expect(linesOf("celebrate")).toContain(result.current.direction.say);
  });

  it("presentador: emit no produce ninguna señal", () => {
    const { result } = setup({ surface: "presenter", mood: "neutral", scope: null, ctx: { screen: "live", controlsNearby: false } });
    act(() => result.current.emit({ type: "celebrate" }, { type: "sessionEnded" }, { type: "poked", count: 5, total: 5 }));
    expect(result.current.direction).toEqual({ action: "idle", playKey: 0, mood: "neutral", say: null, announce: false });
    expect(vi.getTimerCount()).toBe(0);
  });

  it("el desfase de frases se fija una vez al montar: no cambia entre renders y sí entre dispositivos", () => {
    const random = vi.spyOn(Math, "random").mockReturnValue(0);
    const a = setup();
    act(() => a.result.current.emit({ type: "lobbyEntered" }));
    const first = a.result.current.direction.say;
    expect(first).toBe(GEEKY_LINES.lobby[0]);
    // aunque el azar cambie después, este dispositivo conserva su desfase
    random.mockReturnValue(0.999);
    a.rerender({ ...LOBBY, mood: "neutral" });
    expect(a.result.current.direction.say).toBe(first);
    a.unmount();

    // otros dispositivos, con otro número al azar, no empiezan todos por la misma variante
    const firsts = [0.07, 0.21, 0.37, 0.52, 0.83].map((value) => {
      random.mockReturnValue(value);
      const other = setup();
      act(() => other.result.current.emit({ type: "lobbyEntered" }));
      const say = other.result.current.direction.say;
      other.unmount();
      return say;
    });
    for (const say of firsts) expect(linesOf("lobby")).toContain(say);
    expect(new Set([first, ...firsts]).size).toBeGreaterThan(1);
  });

  it("dentro de StrictMode una señal emitida una vez suena una vez, y al desmontar no queda ningún temporizador", () => {
    const { result, unmount } = setup(LOBBY, true);
    act(() => result.current.emit({ type: "lobbyEntered" }));
    expect(result.current.direction).toMatchObject({ action: "waving", playKey: 1 });
    expect(vi.getTimerCount()).toBe(1);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("GeekyDirection se puede esparcir en <Geeky>: todas sus llaves son propiedades de GeekyProps", () => {
    const { result } = setup(LIVE);
    act(() => result.current.emit({ type: "slideChanged", slideId: "s1", hint: true, geeky: null }));
    // comprobación de tipos: si `GeekyDirection` ganara una llave que `<Geeky>` no acepta, esto no compilaría
    const props: GeekyProps = result.current.direction satisfies GeekyDirection;
    const accepted: Record<keyof GeekyDirection, keyof GeekyProps> = {
      action: "action", then: "then", params: "params", playKey: "playKey", cueAt: "cueAt", ttlMs: "ttlMs", mood: "mood", say: "say", sayAt: "sayAt", announce: "announce", balloonHold: "balloonHold",
    };
    expect(Object.keys(props).every((key) => key in accepted)).toBe(true);
  });
});
