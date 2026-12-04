// @vitest-environment jsdom
import { StrictMode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { REDUCED_MOTION_QUERY, installIntersectionObserver, installMatchMedia } from "../helpers/domShims";
import { Geeky } from "../../../src/components/geeky/Geeky";
import { GeekyBalloon } from "../../../src/components/geeky/GeekyBalloon";
import { GeekyStill } from "../../../src/components/geeky/GeekyStill";
import { GeekyController } from "../../../src/components/geeky/controller";
import { GEEKY_TIMING, balloonMs } from "../../../src/components/geeky/timing";
import { clipLine } from "../../../src/lib/geeky/lines";

const live = vi.hoisted(() => ({
  load: vi.fn<() => Promise<unknown>>(),
  loaded: vi.fn<() => boolean>(() => false),
}));

vi.mock("../../../src/components/geeky/loadGeekyLive", () => ({
  loadGeekyLive: live.load,
  isGeekyLiveLoaded: live.loaded,
}));

type Call = [name: string, ...args: unknown[]];
type FakeActor = ReturnType<typeof makeActor>;

/** Actor falso: deja un <svg> en el anfitrión y registra cada llamada; `play` devuelve una promesa que nunca se resuelve. */
function makeActor(host: HTMLElement, options: unknown) {
  const calls: Call[] = [];
  const listeners = new Map<string, Set<(data: unknown) => void>>();
  const state = { action: "idle", particles: 0 };
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("data-fake-live", "");
  host.appendChild(svg);
  return {
    host,
    options,
    calls,
    state,
    count: (name: string) => calls.filter((call) => call[0] === name).length,
    plays: () => calls.filter((call) => call[0] === "play").map((call) => call[1] as string),
    play(id: string, playOptions?: unknown) {
      calls.push(["play", id, playOptions]);
      state.action = id;
      return new Promise<never>(() => {});
    },
    stop() {
      calls.push(["stop"]);
      state.action = "idle";
      return new Promise<never>(() => {});
    },
    setMood: (mood: string) => void calls.push(["setMood", mood]),
    setSpeed: (rate: number) => void calls.push(["setSpeed", rate]),
    pause: () => void calls.push(["pause"]),
    resume: () => void calls.push(["resume"]),
    setReducedMotion: (value: boolean | "system") => void calls.push(["setReducedMotion", value]),
    poke: (x?: number, y?: number) => void calls.push(["poke", x, y]),
    on(type: string, listener: (data: unknown) => void) {
      const set = listeners.get(type) ?? new Set();
      set.add(listener);
      listeners.set(type, set);
      return () => set.delete(listener);
    },
    getState: () => ({ ...state }),
    brain: { blinkState: { t: -1 }, blinkNow: () => void calls.push(["blinkNow"]) },
    destroy() {
      calls.push(["destroy"]);
      svg.remove();
    },
  };
}

const actors: FakeActor[] = [];
const createGeekyLive = vi.fn((host: HTMLElement, options: unknown) => {
  const actor = makeActor(host, options);
  actors.push(actor);
  return actor;
});

const restores: Array<() => void> = [];
let io: ReturnType<typeof installIntersectionObserver>;
let media: ReturnType<typeof installMatchMedia>;

/** Las opciones del actor de la spec 9.4, con el `zoom` del tamaño. */
const liveOptions = (zoom: number) => ({
  renderer: "svg",
  label: null,
  actionLabels: false,
  frameColor: "currentColor",
  shadow: false,
  zoom,
  reducedMotion: true,
  autonomous: false,
  followPointer: false,
  reactions: false,
  dragMode: "none",
  interactive: false,
});

const flush = async () => {
  for (let i = 0; i < 6; i += 1) await Promise.resolve();
};

/** Geeky entra en el viewport, pasa la espera de tiempo libre (200 ms sin requestIdleCallback) y llega el chunk. */
async function show() {
  await act(async () => {
    io.setIntersecting(true);
    vi.advanceTimersByTime(200);
    await flush();
  });
}

const rootOf = (container: Element) => container.querySelector<HTMLElement>("[data-geeky]")!;
const stageOf = (container: Element) => container.querySelector<HTMLElement>(".geeky-stage")!;
const balloonOf = (container: Element) => container.querySelector<HTMLElement>("[data-geeky-balloon]")!;

function setDocumentHidden(hidden: boolean) {
  Object.defineProperty(document, "hidden", { configurable: true, get: () => hidden });
  document.dispatchEvent(new Event("visibilitychange"));
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(1_700_000_000_000);
  io = installIntersectionObserver();
  media = installMatchMedia();
  restores.push(io.restore, media.restore);
  actors.length = 0;
  createGeekyLive.mockClear();
  live.load.mockReset();
  live.load.mockImplementation(() => Promise.resolve({ createGeekyLive }));
  live.loaded.mockReset();
  live.loaded.mockImplementation(() => false);
});

afterEach(() => {
  cleanup();
  for (const restore of restores.splice(0).reverse()) restore();
  Reflect.deleteProperty(document, "hidden");
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("<Geeky>: carga diferida y ciclo de vida", () => {
  it("antes de verse: sin actor, SVG estático aria-hidden y sin <img>", async () => {
    const { container } = render(<Geeky />);
    await act(async () => {
      vi.advanceTimersByTime(5000);
      await flush();
    });
    expect(live.load).not.toHaveBeenCalled();
    expect(createGeekyLive).not.toHaveBeenCalled();

    const root = rootOf(container);
    expect(root.hasAttribute("data-live")).toBe(false);
    expect(root.getAttribute("data-size")).toBe("md");
    expect(root.getAttribute("data-action")).toBe("idle");
    expect(root.getAttribute("data-mood")).toBe("neutral");
    expect(root.classList.contains("geeky")).toBe(true);
    expect(root.classList.contains("text-geeky")).toBe(true);
    expect(root.classList.contains("pointer-events-none")).toBe(true);

    const still = root.querySelector<HTMLElement>("[data-geeky-still]")!;
    expect(still.classList.contains("geeky-still")).toBe(true);
    expect(still.getAttribute("aria-hidden")).toBe("true");
    expect(still.querySelectorAll("svg")).toHaveLength(1);
    expect(still.querySelector("svg")?.getAttribute("aria-hidden")).toBe("true");
    expect(still.querySelector("svg")?.getAttribute("viewBox")).toBe("-32 -32 64 64");
    expect(still.querySelector("svg")?.hasAttribute("role")).toBe(false);
    expect(still.innerHTML).toContain("currentColor");
    expect(still.innerHTML).not.toMatch(/#34314f/i);
    expect(container.querySelector("img")).toBeNull();
    // el hueco del cuerpo vivo existe y está vacío
    expect(root.querySelector(".geeky-live")?.childNodes).toHaveLength(0);
    expect(stageOf(container).classList.contains("size-(--geeky-md)")).toBe(true);
  });

  it("sin IntersectionObserver no hay Live: queda el estático y no se pide el chunk", async () => {
    io.restore();
    expect("IntersectionObserver" in window).toBe(false);
    const { container } = render(<Geeky action="celebrate" interactive />);
    await act(async () => {
      vi.advanceTimersByTime(5000);
      await flush();
    });
    expect(live.load).not.toHaveBeenCalled();
    expect(rootOf(container).hasAttribute("data-live")).toBe(false);
    expect(container.querySelector("[data-geeky-still] svg")).not.toBeNull();
    expect(rootOf(container).getAttribute("data-action")).toBe("celebrate");
  });

  it("tras verse: un actor con las opciones de 9.4 y data-live", async () => {
    const { container } = render(<Geeky />);
    await show();
    expect(live.load).toHaveBeenCalledTimes(1);
    expect(createGeekyLive).toHaveBeenCalledTimes(1);
    expect(createGeekyLive).toHaveBeenCalledWith(container.querySelector(".geeky-live"), liveOptions(1));
    const root = rootOf(container);
    expect(root.hasAttribute("data-live")).toBe(true);
    expect(root.hasAttribute("data-awake")).toBe(false);
    // el estático sigue en el DOM (lo oculta el CSS): al llegar el cuerpo vivo no hay salto de layout
    expect(root.querySelector("[data-geeky-still] svg")).not.toBeNull();
    expect(root.querySelector(".geeky-live svg[data-fake-live]")).not.toBeNull();
    // nace en reposo: el controlador lo pausa y no reproduce nada
    expect(actors[0]?.calls.slice(0, 2)).toEqual([["pause"], ["setReducedMotion", true]]);
    expect(actors[0]?.count("resume")).toBe(0);
    expect(actors[0]?.plays()).toEqual([]);

    // volver a entrar y salir del viewport no crea otro actor ni vuelve a pedir el chunk
    await act(async () => {
      io.setIntersecting(false);
      io.setIntersecting(true);
      vi.advanceTimersByTime(2000);
      await flush();
    });
    expect(createGeekyLive).toHaveBeenCalledTimes(1);
    expect(live.load).toHaveBeenCalledTimes(1);
  });

  it("size sm usa zoom 1.3 y data-action muestra la acción ajustada (tech-connect en md → nod)", async () => {
    const small = render(<Geeky size="sm" action="tech-connect" />);
    await show();
    expect(createGeekyLive).toHaveBeenLastCalledWith(small.container.querySelector(".geeky-live"), liveOptions(1.3));
    expect(small.container.querySelector("[data-geeky-still] svg")?.getAttribute("viewBox")).toBe(
      "-24.615 -24.615 49.231 49.231",
    );
    expect(rootOf(small.container).getAttribute("data-size")).toBe("sm");
    expect(rootOf(small.container).getAttribute("data-action")).toBe("nod");
    expect(stageOf(small.container).classList.contains("size-(--geeky-sm)")).toBe(true);
    expect(actors[0]?.plays()).toEqual(["nod"]);
    small.unmount();

    const medium = render(<Geeky size="md" action="tech-connect" />);
    expect(rootOf(medium.container).getAttribute("data-action")).toBe("nod");
    medium.unmount();

    for (const size of ["lg", "xl", "stage"] as const) {
      const big = render(<Geeky size={size} action="tech-connect" />);
      expect(rootOf(big.container).getAttribute("data-action")).toBe("tech-connect");
      expect(rootOf(big.container).getAttribute("data-size")).toBe(size);
      expect(stageOf(big.container).classList.contains(`size-(--geeky-${size})`)).toBe(true);
      expect(big.container.querySelector("[data-geeky-still] svg")?.getAttribute("viewBox")).toBe("-32 -32 64 64");
      big.unmount();
    }
  });

  it("cambiar de tamaño destruye el actor y crea otro con el zoom nuevo", async () => {
    const { container, rerender } = render(<Geeky size="md" />);
    await show();
    expect(createGeekyLive).toHaveBeenCalledTimes(1);
    rerender(<Geeky size="sm" />);
    expect(actors[0]?.count("destroy")).toBe(1);
    expect(rootOf(container).hasAttribute("data-live")).toBe(false);
    await show();
    expect(createGeekyLive).toHaveBeenCalledTimes(2);
    expect(createGeekyLive).toHaveBeenLastCalledWith(container.querySelector(".geeky-live"), liveOptions(1.3));
    expect(rootOf(container).hasAttribute("data-live")).toBe(true);
    // las demás propiedades no recrean el actor
    rerender(<Geeky size="sm" interactive mood="happy" action="nod" say="Frase corta de prueba." ambient="calm" label="Geeky" />);
    expect(createGeekyLive).toHaveBeenCalledTimes(2);
    expect(actors[1]?.count("destroy")).toBe(0);
  });

  it("puertas del envoltorio: documento oculto (visibilitychange) o la media query pasando a reduce → setGates({ visible: false, … }) o ({ …, reduced: true }) y reposo inmediato (pause); dentro de .reveal .slides section[data-slide-id] sin la clase present, igual, y al ganarla vuelve a poder despertar", async () => {
    const setGates = vi.spyOn(GeekyController.prototype, "setGates");

    // documento oculto
    const first = render(<Geeky action="thinking" />);
    await show();
    const actor = actors[0]!;
    expect(setGates).toHaveBeenLastCalledWith({ visible: true, reduced: false });
    expect(actor.count("resume")).toBe(1);
    expect(rootOf(first.container).hasAttribute("data-awake")).toBe(true);
    const pauses = actor.count("pause");
    act(() => setDocumentHidden(true));
    expect(setGates).toHaveBeenLastCalledWith({ visible: false, reduced: false });
    expect(actor.count("pause")).toBe(pauses + 1);
    expect(rootOf(first.container).hasAttribute("data-awake")).toBe(false);
    act(() => setDocumentHidden(false));
    expect(setGates).toHaveBeenLastCalledWith({ visible: true, reduced: false });

    // la media query pasa a reduce
    const beforeReduce = actor.count("pause");
    act(() => media.set(REDUCED_MOTION_QUERY, true));
    expect(setGates).toHaveBeenLastCalledWith({ visible: true, reduced: true });
    expect(actor.count("pause")).toBe(beforeReduce + 1);
    expect(rootOf(first.container).hasAttribute("data-awake")).toBe(false);
    act(() => media.set(REDUCED_MOTION_QUERY, false));
    expect(setGates).toHaveBeenLastCalledWith({ visible: true, reduced: false });

    // fuera del viewport
    act(() => io.setIntersecting(false));
    expect(setGates).toHaveBeenLastCalledWith({ visible: false, reduced: false });
    first.unmount();

    // dentro de un slide de Reveal que no es el actual
    const deck = document.createElement("div");
    deck.className = "reveal";
    deck.innerHTML = '<div class="slides"><section data-slide-id="s1" class="present"></section></div>';
    document.body.appendChild(deck);
    const section = deck.querySelector<HTMLElement>("section")!;
    try {
      const inside = render(<Geeky action="idle" playKey={0} />, { container: section.appendChild(document.createElement("div")) });
      await show();
      const slideActor = actors[1]!;
      expect(setGates).toHaveBeenLastCalledWith({ visible: true, reduced: false });

      inside.rerender(<Geeky action="thinking" playKey={1} />);
      expect(slideActor.count("resume")).toBe(1);
      const before = slideActor.count("pause");
      await act(async () => {
        section.classList.remove("present");
        await flush();
      });
      expect(setGates).toHaveBeenLastCalledWith({ visible: false, reduced: false });
      expect(slideActor.count("pause")).toBe(before + 1);

      // una señal mientras el slide no es el actual no despierta
      inside.rerender(<Geeky action="celebrate" playKey={2} />);
      expect(slideActor.count("resume")).toBe(1);

      await act(async () => {
        section.classList.add("present");
        await flush();
      });
      expect(setGates).toHaveBeenLastCalledWith({ visible: true, reduced: false });
      inside.rerender(<Geeky action="nod" playKey={3} />);
      expect(slideActor.count("resume")).toBe(2);
      expect(slideActor.plays().at(-1)).toBe("nod");
      inside.unmount();

      // montado en un slide que no es el actual: ni siquiera se pide el chunk hasta que lo sea
      section.classList.remove("present");
      live.load.mockClear();
      const waiting = render(<Geeky />, { container: section.appendChild(document.createElement("div")) });
      await show();
      expect(live.load).not.toHaveBeenCalled();
      await act(async () => {
        section.classList.add("present");
        await flush();
        vi.advanceTimersByTime(200);
        await flush();
      });
      expect(live.load).toHaveBeenCalledTimes(1);
      waiting.unmount();
    } finally {
      deck.remove();
    }
  });

  it("nace con movimiento reducido: las puertas llegan con reduced: true y la señal pinta la pose sin despertar", async () => {
    media.set(REDUCED_MOTION_QUERY, true);
    const setGates = vi.spyOn(GeekyController.prototype, "setGates");
    const { container } = render(<Geeky action="celebrate" />);
    await show();
    expect(setGates).toHaveBeenLastCalledWith({ visible: true, reduced: true });
    expect(actors[0]?.plays()).toEqual(["celebrate"]);
    expect(actors[0]?.count("resume")).toBe(0);
    expect(rootOf(container).hasAttribute("data-awake")).toBe(false);
    act(() => void vi.advanceTimersByTime(GEEKY_TIMING.reducedHoldMs));
    expect(actors[0]?.plays()).toEqual(["celebrate", "idle"]);
  });

  it("StrictMode: un solo actor; desmontar llama a destroy una vez", async () => {
    const { container, unmount } = render(
      <StrictMode>
        <Geeky action="nod" />
      </StrictMode>,
    );
    await show();
    expect(createGeekyLive).toHaveBeenCalledTimes(1);
    expect(actors).toHaveLength(1);
    expect(container.querySelectorAll(".geeky-live svg")).toHaveLength(1);
    expect(actors[0]?.count("destroy")).toBe(0);
    const host = actors[0]!.host;
    unmount();
    expect(actors[0]?.count("destroy")).toBe(1);
    expect(host.childNodes).toHaveLength(0);
    // nada queda programado ni escuchando: el tiempo pasa y el actor no recibe más llamadas
    const total = actors[0]!.calls.length;
    await act(async () => {
      setDocumentHidden(true);
      media.set(REDUCED_MOTION_QUERY, true);
      vi.advanceTimersByTime(120_000);
      await flush();
    });
    expect(actors[0]?.calls.length).toBe(total);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("desmontar antes de resolverse el import: ningún actor", async () => {
    let resolve: (module: unknown) => void = () => {};
    live.load.mockImplementation(() => new Promise((done) => (resolve = done)));
    const { unmount } = render(<Geeky action="celebrate" />);
    await show();
    expect(live.load).toHaveBeenCalledTimes(1);
    unmount();
    await act(async () => {
      resolve({ createGeekyLive });
      await flush();
    });
    expect(createGeekyLive).not.toHaveBeenCalled();

    // y desmontar durante la espera de tiempo libre ni siquiera pide el chunk
    live.load.mockClear();
    const early = render(<Geeky />);
    act(() => io.setIntersecting(true));
    early.unmount();
    await act(async () => {
      vi.advanceTimersByTime(5000);
      await flush();
    });
    expect(live.load).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("señal previa al chunk: se reproduce si está fresca y se omite si pasó su ttlMs", async () => {
    for (const [waitMs, plays] of [
      [3000, ["celebrate"]],
      [GEEKY_TIMING.cueTtlMs + 1, []],
    ] as const) {
      actors.length = 0;
      let resolve: (module: unknown) => void = () => {};
      live.load.mockImplementation(() => new Promise((done) => (resolve = done)));
      const { unmount } = render(<Geeky action="celebrate" cueAt={Date.now()} />);
      await show();
      await act(async () => {
        vi.advanceTimersByTime(waitMs - 200);
        resolve({ createGeekyLive });
        await flush();
      });
      expect(actors).toHaveLength(1);
      expect(actors[0]?.plays(), String(waitMs)).toEqual(plays);
      expect(actors[0]?.count("resume"), String(waitMs)).toBe(plays.length);
      unmount();
    }

    // sin cueAt cuenta desde que la señal llegó al envoltorio; ttlMs propio manda
    actors.length = 0;
    let resolve: (module: unknown) => void = () => {};
    live.load.mockImplementation(() => new Promise((done) => (resolve = done)));
    const long = render(<Geeky action="greet" ttlMs={GEEKY_TIMING.enterTtlMs} />);
    await show();
    await act(async () => {
      vi.advanceTimersByTime(12_000);
      resolve({ createGeekyLive });
      await flush();
    });
    expect(actors[0]?.plays()).toEqual(["greet"]);
    long.unmount();

    // una señal que el evento originó hace rato (cueAt viejo) no suena aunque el chunk llegue enseguida
    actors.length = 0;
    live.load.mockImplementation(() => Promise.resolve({ createGeekyLive }));
    render(<Geeky action="celebrate" cueAt={Date.now() - 6000} />);
    await show();
    expect(actors[0]?.plays()).toEqual([]);
  });

  it("un idle con el mismo playKey conserva la señal guardada; con otro playKey la borra", async () => {
    for (const [idleKey, plays] of [
      [1, ["celebrate"]],
      [2, []],
    ] as const) {
      actors.length = 0;
      let resolve: (module: unknown) => void = () => {};
      live.load.mockImplementation(() => new Promise((done) => (resolve = done)));
      const { rerender, unmount } = render(<Geeky action="celebrate" playKey={1} cueAt={Date.now()} />);
      await show();
      await act(async () => {
        vi.advanceTimersByTime(1000);
      });
      rerender(<Geeky action="idle" playKey={idleKey} />);
      await act(async () => {
        vi.advanceTimersByTime(1000);
        resolve({ createGeekyLive });
        await flush();
      });
      expect(actors[0]?.plays(), String(idleKey)).toEqual(plays);
      unmount();
    }

    // ya con Live, cada cambio de acción o de playKey llega al actor, y repetir el mismo par no
    actors.length = 0;
    live.load.mockImplementation(() => Promise.resolve({ createGeekyLive }));
    const { rerender } = render(<Geeky action="idle" playKey={0} />);
    await show();
    rerender(<Geeky action="nod" playKey={1} />);
    rerender(<Geeky action="nod" playKey={1} mood="happy" />);
    rerender(<Geeky action="nod" playKey={2} mood="happy" />);
    rerender(<Geeky action="point" playKey={2} params={{ angle: 90 }} then="nod" />);
    expect(actors[0]?.calls.filter((call) => call[0] === "play")).toEqual([
      ["play", "nod", { restart: true }],
      ["play", "nod", { restart: true }],
      ["play", "point", { restart: true, params: { angle: 90 }, then: "nod" }],
    ]);
    // un idle con Live devuelve a Geeky al reposo mezclando (stop), no de golpe
    rerender(<Geeky action="idle" playKey={3} />);
    expect(actors[0]?.count("stop")).toBe(1);
  });

  it("ánimo y ambiente llegan al controlador al nacer y al cambiar", async () => {
    const setAmbient = vi.spyOn(GeekyController.prototype, "setAmbient");
    const { container, rerender } = render(<Geeky mood="worried" ambient="calm" />);
    expect(rootOf(container).getAttribute("data-mood")).toBe("worried");
    await show();
    expect(actors[0]?.calls).toContainEqual(["setMood", "worried"]);
    expect(setAmbient).toHaveBeenLastCalledWith("calm");
    rerender(<Geeky mood="happy" ambient="none" />);
    expect(rootOf(container).getAttribute("data-mood")).toBe("happy");
    expect(actors[0]?.calls.filter((call) => call[0] === "setMood").at(-1)).toEqual(["setMood", "happy"]);
    expect(setAmbient).toHaveBeenLastCalledWith("none");
    // el ánimo no despierta a Geeky
    expect(actors[0]?.count("resume")).toBe(0);
  });

  it("un error tras createGeekyLive destruye el actor, quita data-live y deja el estático", async () => {
    createGeekyLive.mockImplementationOnce((host: HTMLElement, options: unknown) => {
      const actor = makeActor(host, options);
      actor.setReducedMotion = () => {
        throw new Error("actor roto");
      };
      actors.push(actor);
      return actor;
    });
    const { container, rerender } = render(<Geeky action="celebrate" interactive />);
    await show();
    expect(createGeekyLive).toHaveBeenCalledTimes(1);
    expect(actors[0]?.count("destroy")).toBe(1);
    const root = rootOf(container);
    expect(root.hasAttribute("data-live")).toBe(false);
    expect(root.hasAttribute("data-awake")).toBe(false);
    expect(root.querySelector(".geeky-live")?.childNodes).toHaveLength(0);
    expect(root.querySelector("[data-geeky-still] svg")).not.toBeNull();

    // la pantalla sigue viva: nuevas señales y toques no lanzan, y no se insiste con otro actor
    rerender(<Geeky action="nod" playKey={2} interactive />);
    fireEvent.click(stageOf(container));
    await act(async () => {
      io.setIntersecting(false);
      io.setIntersecting(true);
      vi.advanceTimersByTime(5000);
      await flush();
    });
    expect(createGeekyLive).toHaveBeenCalledTimes(1);
    expect(actors[0]?.count("destroy")).toBe(1);
  });

  it("si createGeekyLive lanza queda el estático y el anfitrión vacío", async () => {
    createGeekyLive.mockImplementationOnce((host: HTMLElement) => {
      host.appendChild(document.createElement("i"));
      throw new TypeError("Geeky Live needs a DOM element");
    });
    const { container } = render(<Geeky />);
    await show();
    const root = rootOf(container);
    expect(root.hasAttribute("data-live")).toBe(false);
    expect(root.querySelector(".geeky-live")?.childNodes).toHaveLength(0);
    expect(root.querySelector("[data-geeky-still] svg")).not.toBeNull();
  });

  it("si el chunk no carga queda el estático, sin rechazo sin manejar, y se reintenta al volver a verse", async () => {
    vi.useRealTimers();
    const unhandled = vi.fn();
    window.addEventListener("unhandledrejection", unhandled);
    process.on("unhandledRejection", unhandled);
    const settle = () => act(async () => void (await new Promise((resolve) => setTimeout(resolve, 260))));
    try {
      live.load.mockImplementation(() => Promise.reject(new Error("red")));
      const { container } = render(<Geeky action="celebrate" interactive />);
      const root = rootOf(container);
      act(() => io.setIntersecting(true));
      await settle();
      expect(live.load).toHaveBeenCalledTimes(1);
      expect(root.hasAttribute("data-live")).toBe(false);
      expect(root.querySelector("[data-geeky-still] svg")).not.toBeNull();
      expect(createGeekyLive).not.toHaveBeenCalled();
      expect(unhandled).not.toHaveBeenCalled();

      // sin cambio de visibilidad no insiste
      await settle();
      expect(live.load).toHaveBeenCalledTimes(1);

      // al volver a verse lo pide otra vez; si sigue sin red, sigue el estático
      act(() => {
        io.setIntersecting(false);
        io.setIntersecting(true);
      });
      await settle();
      expect(live.load).toHaveBeenCalledTimes(2);
      expect(root.hasAttribute("data-live")).toBe(false);
      expect(unhandled).not.toHaveBeenCalled();

      // un loadGeekyLive que lanza de forma síncrona tampoco sale del envoltorio
      live.load.mockImplementation(() => {
        throw new Error("sin import()");
      });
      act(() => {
        io.setIntersecting(false);
        io.setIntersecting(true);
      });
      await settle();
      expect(live.load).toHaveBeenCalledTimes(3);

      // y cuando por fin llega, Geeky cobra vida
      live.load.mockImplementation(() => Promise.resolve({ createGeekyLive }));
      act(() => {
        io.setIntersecting(false);
        io.setIntersecting(true);
      });
      await settle();
      expect(live.load).toHaveBeenCalledTimes(4);
      expect(createGeekyLive).toHaveBeenCalledTimes(1);
      expect(root.hasAttribute("data-live")).toBe(true);
      expect(unhandled).not.toHaveBeenCalled();
    } finally {
      window.removeEventListener("unhandledrejection", unhandled);
      process.off("unhandledRejection", unhandled);
    }
  });

  it("sin requestIdleCallback espera 200 ms; con él, lo usa con tope de 1500 ms; si el chunk ya está cargado no espera", async () => {
    // sin requestIdleCallback (Safari): 200 ms
    expect(typeof window.requestIdleCallback).toBe("undefined");
    const plain = render(<Geeky />);
    act(() => io.setIntersecting(true));
    act(() => void vi.advanceTimersByTime(199));
    expect(live.load).not.toHaveBeenCalled();
    await act(async () => {
      vi.advanceTimersByTime(1);
      await flush();
    });
    expect(live.load).toHaveBeenCalledTimes(1);
    expect(createGeekyLive).toHaveBeenCalledTimes(1);
    plain.unmount();

    // con requestIdleCallback: se usa con tope de 1500 ms, y no hay temporizador de 200 ms
    live.load.mockClear();
    const idle: { callback: () => void; options: unknown }[] = [];
    const requestIdleCallback = vi.fn((callback: () => void, options?: unknown) => {
      idle.push({ callback, options });
      return idle.length;
    });
    const cancelIdleCallback = vi.fn();
    Object.defineProperty(window, "requestIdleCallback", { configurable: true, writable: true, value: requestIdleCallback });
    Object.defineProperty(window, "cancelIdleCallback", { configurable: true, writable: true, value: cancelIdleCallback });
    restores.push(() => {
      Reflect.deleteProperty(window, "requestIdleCallback");
      Reflect.deleteProperty(window, "cancelIdleCallback");
    });
    const withIdle = render(<Geeky />);
    act(() => io.setIntersecting(true));
    expect(requestIdleCallback).toHaveBeenCalledTimes(1);
    expect(idle[0]?.options).toEqual({ timeout: 1500 });
    act(() => void vi.advanceTimersByTime(5000));
    expect(live.load).not.toHaveBeenCalled();
    await act(async () => {
      idle[0]?.callback();
      await flush();
    });
    expect(live.load).toHaveBeenCalledTimes(1);
    expect(createGeekyLive).toHaveBeenCalledTimes(2);
    withIdle.unmount();

    // desmontar durante la espera cancela la petición de tiempo libre
    const cancelled = render(<Geeky />);
    act(() => io.setIntersecting(true));
    expect(requestIdleCallback).toHaveBeenCalledTimes(2);
    cancelled.unmount();
    expect(cancelIdleCallback).toHaveBeenCalledWith(2);

    // con el chunk ya cargado no espera nada
    live.load.mockClear();
    live.loaded.mockImplementation(() => true);
    render(<Geeky />);
    await act(async () => {
      io.setIntersecting(true);
      await flush();
    });
    expect(requestIdleCallback).toHaveBeenCalledTimes(2);
    expect(live.load).toHaveBeenCalledTimes(1);
    expect(createGeekyLive).toHaveBeenCalledTimes(3);
  });

  it("avisa en desarrollo si hay dos <Geeky> montados, y no con uno solo ni en StrictMode", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const one = render(
      <StrictMode>
        <Geeky />
      </StrictMode>,
    );
    expect(warn).not.toHaveBeenCalled();
    const two = render(<Geeky size="sm" />);
    expect(warn).toHaveBeenCalledTimes(1);
    two.unmount();
    one.unmount();
    render(<Geeky />);
    expect(warn).toHaveBeenCalledTimes(1);
  });
});

describe("<Geeky>: accesibilidad y toques", () => {
  it("decorativo por defecto; label → role=img; interactive → role=button «Saludar a Geeky» con tabIndex 0", () => {
    const decorative = render(<Geeky />);
    const stage = stageOf(decorative.container);
    expect(stage.getAttribute("aria-hidden")).toBe("true");
    expect(stage.hasAttribute("role")).toBe(false);
    expect(stage.hasAttribute("tabindex")).toBe(false);
    expect(decorative.container.querySelector("[role]")).toBeNull();
    decorative.unmount();

    const labelled = render(<Geeky label="Geeky te saluda" />);
    expect(labelled.getByRole("img", { name: "Geeky te saluda" })).toBe(stageOf(labelled.container));
    expect(stageOf(labelled.container).hasAttribute("aria-hidden")).toBe(false);
    expect(rootOf(labelled.container).classList.contains("pointer-events-none")).toBe(true);
    // el estático de dentro sigue oculto: hay un solo nombre accesible
    expect(labelled.container.querySelector("[data-geeky-still]")?.getAttribute("aria-hidden")).toBe("true");
    labelled.unmount();

    const interactive = render(<Geeky interactive />);
    const button = interactive.getByRole("button", { name: "Saludar a Geeky" });
    expect(button).toBe(stageOf(interactive.container));
    expect(button.getAttribute("tabindex")).toBe("0");
    expect(button.hasAttribute("aria-hidden")).toBe(false);
    expect(button.classList.contains("focus-visible:focus-ring")).toBe(true);
    expect(button.classList.contains("cursor-pointer")).toBe(true);
    expect(rootOf(interactive.container).classList.contains("pointer-events-none")).toBe(false);
    interactive.unmount();

    const named = render(<Geeky interactive label="Tocar a Geeky" className="mx-auto" />);
    expect(named.getByRole("button", { name: "Tocar a Geeky" })).toBe(stageOf(named.container));
    expect(rootOf(named.container).classList.contains("mx-auto")).toBe(true);
  });

  it("Enter y Espacio llaman a onPoke(count, total); e.repeat se ignora; un clic en cualquier punto de la caja responde antes de que llegue el chunk", async () => {
    const onPoke = vi.fn();
    const { container } = render(<Geeky interactive onPoke={onPoke} />);
    const stage = stageOf(container);

    // antes del chunk: clic en la caja (no hay cuerpo vivo que detecte nada)
    expect(rootOf(container).hasAttribute("data-live")).toBe(false);
    fireEvent.click(stage, { clientX: 40, detail: 1 });
    expect(onPoke).toHaveBeenLastCalledWith(1, 1);
    // un clic sobre el SVG de dentro burbujea hasta la caja
    fireEvent.click(container.querySelector("[data-geeky-still] svg")!, { clientX: 3, detail: 1 });
    expect(onPoke).toHaveBeenLastCalledWith(2, 2);

    // teclado
    fireEvent.keyDown(stage, { key: "Enter" });
    expect(onPoke).toHaveBeenLastCalledWith(3, 3);
    fireEvent.keyDown(stage, { key: " " });
    expect(onPoke).toHaveBeenLastCalledWith(4, 4);
    fireEvent.keyDown(stage, { key: "Enter", repeat: true });
    fireEvent.keyDown(stage, { key: " ", repeat: true });
    fireEvent.keyDown(stage, { key: "a" });
    fireEvent.keyDown(stage, { key: "Tab" });
    expect(onPoke).toHaveBeenCalledTimes(4);
    // Espacio no desplaza la página
    expect(fireEvent.keyDown(stage, { key: " " })).toBe(false);
    expect(onPoke).toHaveBeenLastCalledWith(5, 5);

    // la cuenta es de los últimos 2.2 s; el total, desde el montaje
    act(() => void vi.advanceTimersByTime(2199));
    fireEvent.keyDown(stage, { key: "Enter" });
    expect(onPoke).toHaveBeenLastCalledWith(6, 6);
    act(() => void vi.advanceTimersByTime(2200));
    fireEvent.keyDown(stage, { key: "Enter" });
    expect(onPoke).toHaveBeenLastCalledWith(1, 7);

    // con Live: el envoltorio sigue siendo dueño del toque y le dice al actor de qué lado fue
    await show();
    const actor = actors[0]!;
    expect((actor.options as { interactive: boolean }).interactive).toBe(false);
    stage.getBoundingClientRect = () => ({ left: 100, width: 80, top: 0, height: 80 }) as DOMRect;
    fireEvent.click(stage, { clientX: 170, detail: 1 });
    fireEvent.click(stage, { clientX: 110, detail: 1 });
    fireEvent.click(stage, { clientX: 140, detail: 1 });
    fireEvent.click(stage, { clientX: 170, detail: 0 });
    fireEvent.keyDown(stage, { key: "Enter" });
    expect(actor.calls.filter((call) => call[0] === "poke")).toEqual([
      ["poke", 12.5, 0],
      ["poke", -12.5, 0],
      ["poke", 0, 0],
      ["poke", 0, 0],
      ["poke", 0, 0],
    ]);
    expect(onPoke).toHaveBeenCalledTimes(12);
    // el toque despierta a Geeky aunque nadie mande una señal
    expect(rootOf(container).hasAttribute("data-awake")).toBe(true);
  });

  it("sin interactive no hay botón ni toque: los clics no llegan a onPoke", () => {
    const onPoke = vi.fn();
    const { container } = render(<Geeky onPoke={onPoke} />);
    fireEvent.click(stageOf(container));
    fireEvent.keyDown(stageOf(container), { key: "Enter" });
    expect(onPoke).not.toHaveBeenCalled();
    expect(container.querySelector("[tabindex]")).toBeNull();
  });
});

describe("globo de Geeky", () => {
  it("globo: aria-hidden por defecto; con announce dentro de un aria-live no lleva rol y fuera lleva role=status", () => {
    const plain = render(<Geeky say="Frase corta de prueba." />);
    const balloon = balloonOf(plain.container);
    expect(balloon.getAttribute("aria-hidden")).toBe("true");
    expect(balloon.hasAttribute("role")).toBe(false);
    expect(balloon.textContent).toBe("Frase corta de prueba.");
    expect(balloon.getAttribute("data-visible")).toBe("true");
    expect(balloon.classList.contains("geeky-balloon")).toBe(true);
    expect(balloon.classList.contains("geeky-balloon--end")).toBe(true);
    expect(balloon.parentElement?.classList.contains("geeky-balloon-slot")).toBe(true);
    expect(balloon.parentElement?.parentElement).toBe(rootOf(plain.container));
    plain.unmount();

    for (const side of ["below", "above"] as const) {
      const sided = render(<Geeky say="Frase corta de prueba." balloon={side} />);
      expect(balloonOf(sided.container).classList.contains(`geeky-balloon--${side}`)).toBe(true);
      sided.unmount();
    }

    // dentro de la región viva del teléfono: la anuncia esa región, sin rol propio
    const region = render(
      <div aria-live="polite">
        <Geeky say="Respuesta de prueba al toque." announce interactive />
      </div>,
    );
    expect(balloonOf(region.container).hasAttribute("aria-hidden")).toBe(false);
    expect(balloonOf(region.container).hasAttribute("role")).toBe(false);
    expect(region.queryByRole("status")).toBeNull();
    region.unmount();

    // fuera de toda región viva (o dentro de una apagada): role="status" propio
    const alone = render(<Geeky say="Respuesta de prueba al toque." announce interactive />);
    expect(balloonOf(alone.container).hasAttribute("aria-hidden")).toBe(false);
    expect(alone.getByRole("status")).toBe(balloonOf(alone.container));
    alone.unmount();

    const off = render(
      <div aria-live="polite">
        <div aria-live="off">
          <Geeky say="Respuesta de prueba al toque." announce interactive />
        </div>
      </div>,
    );
    expect(off.getByRole("status")).toBe(balloonOf(off.container));
    off.unmount();

    // el globo suelto se comporta igual
    const bare = render(<GeekyBalloon text="Frase corta de prueba." />);
    expect(balloonOf(bare.container).getAttribute("aria-hidden")).toBe("true");
    expect(balloonOf(bare.container).classList.contains("geeky-balloon--end")).toBe(true);
  });

  it("globo: una frase de 52 caracteres sigue visible a los 1600 ms y su nodo de texto desaparece a balloonMs + 240 ms", () => {
    const line = "Esta frase de prueba mide cincuenta y dos caracteres";
    expect(line).toHaveLength(52);
    expect(balloonMs(line)).toBe(5460);
    // la acción termina mucho antes (nod dura 1.1 s): la frase tiene vida propia
    const { container, rerender } = render(<Geeky action="nod" playKey={1} say={line} />);
    const balloon = balloonOf(container);
    act(() => void vi.advanceTimersByTime(1600));
    rerender(<Geeky action="idle" playKey={1} say={line} />);
    expect(balloon.getAttribute("data-visible")).toBe("true");
    expect(balloon.textContent).toBe(line);

    act(() => void vi.advanceTimersByTime(5460 - 1600 - 1));
    expect(balloon.getAttribute("data-visible")).toBe("true");
    act(() => void vi.advanceTimersByTime(1));
    expect(balloon.getAttribute("data-visible")).toBe("false");
    expect(balloon.textContent).toBe(line);
    act(() => void vi.advanceTimersByTime(239));
    expect(balloon.childNodes).toHaveLength(1);
    act(() => void vi.advanceTimersByTime(1));
    expect(balloon.childNodes).toHaveLength(0);
    expect(balloon.textContent).toBe("");
    // el hueco sigue ocupando su sitio
    expect(container.querySelector(".geeky-balloon-slot")).not.toBeNull();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("globo: una señal nueva sustituye la frase al instante, la misma frase con otro playKey vuelve a salir, y say=null la retira", () => {
    const { container, rerender } = render(<Geeky playKey={1} say="Primera frase de prueba." />);
    const balloon = balloonOf(container);
    act(() => void vi.advanceTimersByTime(1000));
    rerender(<Geeky playKey={2} say="Segunda frase de prueba." />);
    expect(balloon.textContent).toBe("Segunda frase de prueba.");
    expect(balloon.getAttribute("data-visible")).toBe("true");
    // su tiempo cuenta desde que llegó
    act(() => void vi.advanceTimersByTime(balloonMs("Segunda frase de prueba.") - 1));
    expect(balloon.getAttribute("data-visible")).toBe("true");
    act(() => void vi.advanceTimersByTime(1 + 240));
    expect(balloon.textContent).toBe("");

    rerender(<Geeky playKey={3} say="Segunda frase de prueba." />);
    expect(balloon.textContent).toBe("Segunda frase de prueba.");
    expect(balloon.getAttribute("data-visible")).toBe("true");

    rerender(<Geeky playKey={3} say={null} />);
    expect(balloon.getAttribute("data-visible")).toBe("false");
    expect(balloon.textContent).toBe("Segunda frase de prueba.");
    act(() => void vi.advanceTimersByTime(240));
    expect(balloon.textContent).toBe("");

    // sin frase desde el principio: hueco vacío e invisible
    const empty = render(<GeekyBalloon text={null} />);
    expect(balloonOf(empty.container).getAttribute("data-visible")).toBe("false");
    expect(balloonOf(empty.container).textContent).toBe("");
  });

  it("globo: al montarse otra vez (Geeky cambia de hueco) solo vive lo que le queda a la frase según sayAt", () => {
    const line = "Frase guardada de la señal anterior.";
    const life = balloonMs(line);
    // la frase empezó hace 20 s: el globo nuevo no la repite, no pinta nada y no deja temporizadores
    const old = render(<Geeky playKey={4} say={line} sayAt={Date.now() - 20_000} />);
    expect(balloonOf(old.container).getAttribute("data-visible")).toBe("false");
    expect(balloonOf(old.container).textContent).toBe("");
    expect(vi.getTimerCount()).toBe(0);
    old.unmount();

    // justo al borde: con la vida ya cumplida tampoco sale
    const edge = render(<Geeky playKey={4} say={line} sayAt={Date.now() - life} />);
    expect(balloonOf(edge.container).getAttribute("data-visible")).toBe("false");
    edge.unmount();

    // empezó hace 1 s: sale y se va a los life - 1000 ms
    const late = render(<Geeky playKey={4} say={line} sayAt={Date.now() - 1000} />);
    const balloon = balloonOf(late.container);
    expect(balloon.getAttribute("data-visible")).toBe("true");
    expect(balloon.textContent).toBe(line);
    act(() => void vi.advanceTimersByTime(life - 1000 - 1));
    expect(balloon.getAttribute("data-visible")).toBe("true");
    act(() => void vi.advanceTimersByTime(1));
    expect(balloon.getAttribute("data-visible")).toBe("false");
    act(() => void vi.advanceTimersByTime(240));
    expect(balloon.textContent).toBe("");
    late.unmount();

    // recién empezada (o sin sayAt): la vida completa, como siempre
    for (const sayAt of [Date.now(), undefined]) {
      const fresh = render(<Geeky playKey={5} say={line} sayAt={sayAt} />);
      act(() => void vi.advanceTimersByTime(life - 1));
      expect(balloonOf(fresh.container).getAttribute("data-visible")).toBe("true");
      act(() => void vi.advanceTimersByTime(1));
      expect(balloonOf(fresh.container).getAttribute("data-visible")).toBe("false");
      fresh.unmount();
    }

    // el globo suelto acepta el mismo dato como `at`
    const bare = render(<GeekyBalloon text={line} at={Date.now() - 20_000} />);
    expect(balloonOf(bare.container).getAttribute("data-visible")).toBe("false");
  });

  it("globo: say con HTML se pinta como texto", () => {
    const say = "<img src=x onerror=alert(1)>";
    const { container } = render(<Geeky say={say} />);
    expect(container.querySelector("img")).toBeNull();
    expect(balloonOf(container).textContent).toBe(say);
    expect(balloonOf(container).children).toHaveLength(0);
  });

  it("globo: una frase de más de 90 caracteres se corta con «…», y una de 90 sin espacios cabe entera", () => {
    const long = `${"palabra ".repeat(14)}final`;
    expect(long.length).toBeGreaterThan(90);
    const { container, rerender } = render(<Geeky say={long} />);
    const text = balloonOf(container).textContent ?? "";
    expect(text.length).toBeLessThanOrEqual(90);
    expect(text.endsWith("…")).toBe(true);
    expect(long.startsWith(text.slice(0, -1))).toBe(true);

    const solid = "x".repeat(90);
    rerender(<Geeky say={solid} playKey={2} />);
    expect(balloonOf(container).textContent).toBe(solid);
  });

  it("clipLine corta en el último espacio y añade «…»; sin espacios corta en 89 + «…»; nunca deja medio par sustituto", () => {
    // un texto de 90 no cambia
    const exact = `${"abcd ".repeat(17)}abcde`;
    expect(exact).toHaveLength(90);
    expect(clipLine(exact)).toBe(exact);
    expect(clipLine("Hola.")).toBe("Hola.");
    expect(clipLine("")).toBe("");

    // corta en el último espacio que cabe
    const words = "palabra ".repeat(20).trim();
    const clipped = clipLine(words);
    expect(clipped).toBe(`${"palabra ".repeat(11).trim()}…`);
    expect(clipped.length).toBeLessThanOrEqual(90);
    expect(clipLine(`${"a".repeat(80)} ${"b".repeat(30)}`)).toBe(`${"a".repeat(80)}…`);

    // sin espacios: 89 + «…»
    expect(clipLine("a".repeat(120))).toBe(`${"a".repeat(89)}…`);
    expect(clipLine("a".repeat(120)).length).toBeLessThanOrEqual(90);
    expect(clipLine("a".repeat(91))).toBe(`${"a".repeat(89)}…`);
    // un espacio demasiado temprano no deja la frase en nada
    expect(clipLine(`Hola ${"a".repeat(120)}`)).toBe(`Hola ${"a".repeat(84)}…`);

    // emoji al borde del corte: no queda medio par sustituto
    const emoji = clipLine("😀".repeat(60));
    expect(emoji).not.toMatch(/[\uD800-\uDBFF]…$/);
    expect(emoji).toBe(`${"😀".repeat(44)}…`);
    expect(emoji.length).toBeLessThanOrEqual(90);
    expect(clipLine(`${"a".repeat(88)}😀${"a".repeat(10)}`)).toBe(`${"a".repeat(88)}…`);
    expect(clipLine(`${"a".repeat(87)}😀${"a".repeat(10)}`)).toBe(`${"a".repeat(87)}😀…`);

    // otro máximo
    expect(clipLine("uno dos tres cuatro cinco", 12)).toBe("uno dos…");
    expect(clipLine("abcdefghijklmnop", 10)).toBe("abcdefghi…");
  });

  it("globo fijo (balloonHold, salas de espera): la frase queda a la vista en reposo hasta que otra la sustituye, sin temporizadores; say=null la retira y sin balloonHold vuelve a balloonMs", () => {
    const first = "Primera frase de la sala de espera.";
    const second = "Segunda frase de la sala de espera.";
    const { container, rerender } = render(<Geeky action="greet" playKey={1} say={first} sayAt={Date.now()} balloonHold />);
    const balloon = balloonOf(container);
    rerender(<Geeky action="idle" playKey={1} say={first} sayAt={Date.now()} balloonHold />);
    // mucho más que balloonMs (tope de 9 s): sigue a la vista y no queda ningún temporizador del globo
    act(() => void vi.advanceTimersByTime(120_000));
    expect(balloon.getAttribute("data-visible")).toBe("true");
    expect(balloon.textContent).toBe(first);
    expect(vi.getTimerCount()).toBe(0);

    // la frase siguiente la sustituye al instante y también se queda
    rerender(<Geeky action="idle" playKey={2} say={second} sayAt={Date.now()} balloonHold />);
    expect(balloon.textContent).toBe(second);
    act(() => void vi.advanceTimersByTime(60_000));
    expect(balloon.getAttribute("data-visible")).toBe("true");
    expect(balloon.textContent).toBe(second);

    // sin frase (otro ámbito) se va como siempre
    rerender(<Geeky action="idle" playKey={3} say={null} balloonHold />);
    expect(balloon.getAttribute("data-visible")).toBe("false");
    act(() => void vi.advanceTimersByTime(240));
    expect(balloon.textContent).toBe("");

    // un globo fijo que se monta de nuevo muestra la frase aunque su señal empezara hace mucho
    const remount = render(<GeekyBalloon text={first} at={Date.now() - 600_000} hold />);
    expect(balloonOf(remount.container).getAttribute("data-visible")).toBe("true");
    expect(balloonOf(remount.container).textContent).toBe(first);
    remount.unmount();

    // fuera de las salas de espera: la vida de siempre (balloonMs), y al soltar el fijo la frase vieja se va
    rerender(<Geeky action="idle" playKey={4} say={first} sayAt={Date.now()} />);
    act(() => void vi.advanceTimersByTime(balloonMs(first) - 1));
    expect(balloon.getAttribute("data-visible")).toBe("true");
    act(() => void vi.advanceTimersByTime(1));
    expect(balloon.getAttribute("data-visible")).toBe("false");
    act(() => void vi.advanceTimersByTime(240));
    const held = render(<Geeky playKey={5} say={second} sayAt={Date.now() - 60_000} balloonHold />);
    expect(balloonOf(held.container).getAttribute("data-visible")).toBe("true");
    held.rerender(<Geeky playKey={5} say={second} sayAt={Date.now() - 60_000} />);
    expect(balloonOf(held.container).getAttribute("data-visible")).toBe("false");
  });

  it("globo arriba (margen del proyector): ancho mínimo de 14ch acotado al hueco y relleno lateral de 0.5em; los demás lados no cambian", () => {
    const above = render(<Geeky say="Hola. Qué bueno verlos." balloon="above" size="stage" />);
    const classes = [...balloonOf(above.container).classList];
    expect(classes).toContain("geeky-balloon--above");
    // nunca más ancho que el hueco: el mínimo es min(14ch, 100%) del hueco del globo
    expect(classes).toContain("min-w-[min(14ch,100%)]");
    expect(classes).toContain("px-[0.5em]");
    above.unmount();
    for (const side of ["end", "below"] as const) {
      const other = render(<Geeky say="Hola. Qué bueno verlos." balloon={side} />);
      expect([...balloonOf(other.container).classList]).toEqual(["geeky-balloon", `geeky-balloon--${side}`]);
      other.unmount();
    }
  });

  it("balloon='none' no pinta hueco de globo", () => {
    const { container } = render(<Geeky say="Frase corta de prueba." balloon="none" />);
    expect(container.querySelector(".geeky-balloon-slot")).toBeNull();
    expect(container.querySelector("[data-geeky-balloon]")).toBeNull();
    expect(rootOf(container).textContent?.trim()).toBe("");
    // la caja de Geeky sigue ahí
    expect(container.querySelector("[data-geeky-still] svg")).not.toBeNull();
  });
});

describe("<GeekyStill>", () => {
  it("marca de las herramientas: recorte tight, decorativa, con ids distintos por instancia", () => {
    const { container } = render(
      <>
        <GeekyStill tight className="h-(--geeky-mark)" />
        <GeekyStill />
      </>,
    );
    const stills = [...container.querySelectorAll<HTMLElement>("[data-geeky-still]")];
    expect(stills).toHaveLength(2);
    expect(stills[0]?.querySelector("svg")?.getAttribute("viewBox")).toBe("-23.5 -13.5 47 27");
    expect(stills[0]?.classList.contains("h-(--geeky-mark)")).toBe(true);
    expect(stills[0]?.getAttribute("aria-hidden")).toBe("true");
    expect(stills[1]?.querySelector("svg")?.getAttribute("viewBox")).toBe("-32 -32 64 64");
    const ids = [...container.querySelectorAll("[id]")].map((el) => el.id);
    expect(ids.length).toBeGreaterThan(60);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(container.querySelector("img")).toBeNull();
  });

  it("el estático (marcador de <Geeky> antes de Live, y el del splash) tiene los ojos abiertos: pupila negra pintada entre los dos párpados y sin línea de párpado", () => {
    const { container } = render(<Geeky size="lg" />);
    const still = container.querySelector("[data-geeky-still] svg")!;
    const byId = (suffix: string) => still.querySelector(`[id$="-${suffix}"]`);
    /** Las coordenadas `y` de un trazado (`M x y C x y …`, todas en el mismo sistema del lente). */
    const ys = (d: string | null | undefined) =>
      (d ?? "")
        .replace(/[A-Za-z]/g, " ")
        .trim()
        .split(/[\s,]+/)
        .map(Number)
        .filter((_, index) => index % 2 === 1);
    for (const i of [0, 1]) {
      expect(byId(`white${i}`)?.getAttribute("opacity")).toBe("1.0000");
      expect(byId(`eyeContents${i}`)?.getAttribute("opacity")).toBe("1");
      const pupil = byId(`pupil${i}`)!;
      expect(pupil.getAttribute("transform")).toBe("translate(0.0000 0.0000)");
      const dark = pupil.querySelector('path[fill="#000000"]')!;
      expect(dark).not.toBeNull();
      const pupilYs = ys(dark.getAttribute("d"));
      // borde interior de cada párpado: el `V y` de su trazado
      const lidEdge = (id: string) => Number(byId(id)?.getAttribute("d")?.match(/V\s*(-?[\d.]+)/)?.[1]);
      expect(lidEdge(`lidTop${i}`)).toBeLessThan(Math.min(...pupilYs));
      expect(Math.max(...pupilYs)).toBeLessThan(lidEdge(`lidBottom${i}`));
      expect(Number(byId(`lidLine${i}`)?.getAttribute("opacity"))).toBe(0);
    }
  });
});
