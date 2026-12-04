import { afterEach, describe, expect, it, vi } from "vitest";
import {
  GeekyController,
  type ControllerEnv,
  type GeekyActorLike,
  type PlayCue,
} from "../../../src/components/geeky/controller";
import type { GeekyActionId } from "../../../src/components/geeky/catalog";
import { GEEKY_TIMING } from "../../../src/components/geeky/timing";

type Call = [name: string, ...args: unknown[]];

/** Reloj y temporizadores manuales: nada corre si la prueba no avanza el tiempo. */
function makeEnv(start = 1_000_000) {
  let now = start;
  let seq = 0;
  let randoms: number[] = [];
  let fallbackRandom = 0.5;
  const timers = new Map<number, { at: number; fn: () => void }>();
  const env: ControllerEnv = {
    now: () => now,
    setTimeout(fn, ms) {
      seq += 1;
      timers.set(seq, { at: now + ms, fn });
      return seq;
    },
    clearTimeout(handle) {
      timers.delete(handle as number);
    },
    random: () => randoms.shift() ?? fallbackRandom,
  };
  return {
    env,
    now: () => now,
    pending: () => timers.size,
    setRandom(value: number, queue: number[] = []) {
      fallbackRandom = value;
      randoms = [...queue];
    },
    /** Avanza el reloj ejecutando, en orden, cada temporizador que venza por el camino. */
    advance(ms: number) {
      const target = now + ms;
      for (;;) {
        let nextId = 0;
        let nextAt = Infinity;
        for (const [id, timer] of timers) {
          if (timer.at <= target && (timer.at < nextAt || (timer.at === nextAt && id < nextId))) {
            nextId = id;
            nextAt = timer.at;
          }
        }
        const next = timers.get(nextId);
        if (!next) break;
        timers.delete(nextId);
        now = Math.max(now, next.at);
        next.fn();
      }
      now = target;
    },
  };
}

/** Actor falso: registra cada llamada; `play` devuelve una promesa que nunca se resuelve, como un bucle del motor. */
function makeActor() {
  const calls: Call[] = [];
  const listeners = new Map<string, Set<(data: unknown) => void>>();
  const state: { action: string; particles: number } = { action: "idle", particles: 0 };
  const blinkState = { t: -1 };
  let playResult: (id: string) => Promise<unknown> = () => new Promise<never>(() => {});
  const actor: GeekyActorLike = {
    play(id, options) {
      calls.push(options === undefined ? ["play", id] : ["play", id, options]);
      const result = playResult(id);
      state.action = id;
      return result;
    },
    stop() {
      calls.push(["stop"]);
      state.action = "idle";
      return new Promise<never>(() => {});
    },
    setMood(mood) {
      calls.push(["setMood", mood]);
    },
    setSpeed(rate) {
      calls.push(["setSpeed", rate]);
    },
    pause() {
      calls.push(["pause"]);
    },
    resume() {
      calls.push(["resume"]);
    },
    setReducedMotion(value) {
      calls.push(["setReducedMotion", value]);
    },
    poke(x, y) {
      calls.push(["poke", x, y]);
    },
    on(type, listener) {
      const set = listeners.get(type) ?? new Set();
      set.add(listener);
      listeners.set(type, set);
      return () => set.delete(listener);
    },
    getState: () => ({ ...state }),
    brain: {
      blinkState,
      blinkNow() {
        calls.push(["blinkNow"]);
        if (blinkState.t < 0) blinkState.t = 0;
      },
    },
    destroy() {
      calls.push(["destroy"]);
    },
  };
  return {
    actor,
    calls,
    state,
    blinkState,
    names: () => calls.map((call) => call[0]),
    count: (name: string) => calls.filter((call) => call[0] === name).length,
    plays: () => calls.filter((call) => call[0] === "play").map((call) => call[1] as string),
    clear: () => calls.splice(0),
    listeners: (type: string) => listeners.get(type)?.size ?? 0,
    setPlay(next: (id: string) => Promise<unknown>) {
      playResult = next;
    },
    /** El motor avisa del final de una acción única y vuelve solo a `idle`. */
    end(id: string) {
      state.action = "idle";
      for (const listener of [...(listeners.get("end") ?? [])]) listener({ id });
    },
  };
}

function setup(gates: { visible: boolean; reduced: boolean } = { visible: true, reduced: false }) {
  const clock = makeEnv();
  const fake = makeActor();
  const states: boolean[] = [];
  const controller = new GeekyController(fake.actor, clock.env, (awake) => states.push(awake));
  controller.setGates(gates);
  fake.clear();
  const cue = (action: GeekyActionId, extra: Partial<PlayCue> = {}): PlayCue => ({
    action,
    at: clock.now(),
    ttlMs: GEEKY_TIMING.cueTtlMs,
    ...extra,
  });
  return { ...clock, fake, controller, states, cue };
}

const REST: Call[] = [["pause"], ["setReducedMotion", true]];
const REST_BLINK = GEEKY_TIMING.settleBlinkMs;

afterEach(() => {
  vi.restoreAllMocks();
});

describe("GeekyController", () => {
  it("reposo = pause y setReducedMotion(true); despertar = setReducedMotion(false), resume, play(id, { restart: true })", () => {
    const clock = makeEnv();
    const fake = makeActor();
    const states: boolean[] = [];
    const controller = new GeekyController(fake.actor, clock.env, (awake) => states.push(awake));
    // nace en reposo y escucha el final de las acciones
    expect(fake.calls).toEqual(REST);
    expect(fake.listeners("end")).toBe(1);
    expect(clock.pending()).toBe(0);

    controller.setGates({ visible: true, reduced: false });
    fake.clear();
    controller.perform({ action: "nod", at: clock.now(), ttlMs: 4000 });
    expect(fake.calls).toEqual([["setReducedMotion", false], ["resume"], ["play", "nod", { restart: true }]]);
    expect(states).toEqual([true]);

    // `params` y `then` viajan con la señal
    fake.clear();
    controller.perform({ action: "point", params: { angle: 90 }, then: "nod", at: clock.now(), ttlMs: 4000 });
    expect(fake.calls).toEqual([["play", "point", { restart: true, params: { angle: 90 }, then: "nod" }]]);

    // la cadena termina con el `end` de la última acción; entonces reposa
    fake.clear();
    fake.end("point");
    fake.state.action = "nod";
    clock.advance(GEEKY_TIMING.settleMs + REST_BLINK + 500);
    expect(fake.count("pause")).toBe(0);
    fake.end("nod");
    clock.advance(GEEKY_TIMING.settleMs + REST_BLINK);
    expect(fake.calls).toEqual([["blinkNow"], ...REST]);
    expect(states).toEqual([true, false]);
    expect(clock.pending()).toBe(0);
  });

  it("el reposo pinta idle con blend 0 solo si la acción actual no es idle, después de pause y setReducedMotion(true)", () => {
    const t = setup();
    t.controller.perform(t.cue("nod"));
    t.fake.clear();
    // nunca llega `end` y el motor sigue en `nod`: tras el seguro y los reintentos reposa de todos modos
    t.advance(1100 + GEEKY_TIMING.failSafeMs + GEEKY_TIMING.settleMaxRetries * GEEKY_TIMING.settleRetryMs + REST_BLINK);
    expect(t.fake.calls).toEqual([["blinkNow"], ...REST, ["play", "idle", { blend: 0 }]]);
    expect(t.pending()).toBe(0);
  });

  it("acción única: asienta 600 ms después de 'end'; sin 'end', a duración + 1500 ms", () => {
    const withEnd = setup();
    withEnd.controller.perform(withEnd.cue("celebrate"));
    withEnd.fake.clear();
    withEnd.advance(2600);
    withEnd.fake.end("celebrate");
    withEnd.advance(599);
    expect(withEnd.fake.calls).toEqual([]);
    withEnd.advance(1);
    expect(withEnd.fake.calls).toEqual([["blinkNow"]]);
    withEnd.advance(REST_BLINK - 1);
    expect(withEnd.fake.count("pause")).toBe(0);
    withEnd.advance(1);
    expect(withEnd.fake.calls).toEqual([["blinkNow"], ...REST]);
    expect(withEnd.states).toEqual([true, false]);
    expect(withEnd.pending()).toBe(0);

    // el `end` de otra acción no cuenta
    const other = setup();
    other.controller.perform(other.cue("celebrate"));
    other.fake.clear();
    other.fake.end("nod");
    other.advance(GEEKY_TIMING.settleMs + REST_BLINK);
    expect(other.fake.calls).toEqual([]);

    const withoutEnd = setup();
    withoutEnd.controller.perform(withoutEnd.cue("celebrate"));
    withoutEnd.fake.clear();
    withoutEnd.fake.state.action = "idle";
    withoutEnd.advance(2600 + 1500 - 1);
    expect(withoutEnd.fake.calls).toEqual([]);
    withoutEnd.advance(1);
    expect(withoutEnd.fake.calls).toEqual([["blinkNow"]]);
    withoutEnd.advance(REST_BLINK);
    expect(withoutEnd.fake.calls).toEqual([["blinkNow"], ...REST]);
    expect(withoutEnd.pending()).toBe(0);
  });

  it("bucle: stop exactamente a los 5000 ms (thinking: 2 × 4000 → tope 5000; running: 2 × 3000 → tope 5000), luego 600 ms y asienta", () => {
    for (const action of ["thinking", "running"] as const) {
      const t = setup();
      t.controller.perform(t.cue(action));
      expect(t.fake.calls).toEqual([["setReducedMotion", false], ["resume"], ["play", action, { restart: true }]]);
      t.fake.clear();
      t.advance(4999);
      expect(t.fake.calls, action).toEqual([]);
      t.advance(1);
      expect(t.fake.calls, action).toEqual([["stop"]]);
      t.advance(599);
      expect(t.fake.calls, action).toEqual([["stop"]]);
      t.advance(1);
      expect(t.fake.calls, action).toEqual([["stop"], ["blinkNow"]]);
      t.advance(REST_BLINK);
      expect(t.fake.calls, action).toEqual([["stop"], ["blinkNow"], ...REST]);
      expect(t.pending()).toBe(0);
      // el `end` de un bucle no existe: si llegara uno suelto, no pasa nada
      t.fake.end(action);
      expect(t.pending()).toBe(0);
    }
    expect(Math.min(4000 * GEEKY_TIMING.loopCycles, GEEKY_TIMING.loopBudgetMs)).toBe(5000);
    expect(Math.min(3000 * GEEKY_TIMING.loopCycles, GEEKY_TIMING.loopBudgetMs)).toBe(5000);
  });

  it("gg-mentor se reproduce con setSpeed(1.2) y el reposo devuelve setSpeed(1)", () => {
    const t = setup();
    t.controller.perform(t.cue("gg-mentor"));
    expect(t.fake.calls).toEqual([
      ["setReducedMotion", false],
      ["resume"],
      ["setSpeed", 1.2],
      ["play", "gg-mentor", { restart: true }],
    ]);
    t.fake.clear();
    // a 1.2× dura 5000 ms: el seguro salta a los 5000 + 1500
    t.fake.state.action = "idle";
    t.advance(5000 + 1500 - 1);
    expect(t.fake.calls).toEqual([]);
    t.advance(1 + REST_BLINK);
    expect(t.fake.calls).toEqual([["blinkNow"], ...REST, ["setSpeed", 1]]);

    // las demás acciones largas se aceleran lo justo, y las de 5 s o menos no tocan la velocidad
    const compile = setup();
    compile.controller.perform(compile.cue("tech-compile"));
    expect(compile.fake.calls).toContainEqual(["setSpeed", 5800 / 5000]);
    const nod = setup();
    nod.controller.perform(nod.cue("nod"));
    nod.fake.end("nod");
    nod.advance(GEEKY_TIMING.settleMs + REST_BLINK);
    expect(nod.fake.count("setSpeed")).toBe(0);

    // una señal normal que interrumpe a una acelerada devuelve la velocidad antes de reproducirse
    const cut = setup();
    cut.controller.perform(cut.cue("gg-mentor"));
    cut.fake.clear();
    cut.controller.perform(cut.cue("nod"));
    expect(cut.fake.calls).toEqual([["setSpeed", 1], ["play", "nod", { restart: true }]]);
  });

  it("el reposo se pinta con el parpadeo ya reiniciado: blinkState.t < 0 antes de pause y de setReducedMotion(true)", () => {
    const t = setup();
    const seen: Array<[string, number]> = [];
    const { pause, setReducedMotion } = t.fake.actor;
    t.fake.actor.pause = () => {
      seen.push(["pause", t.fake.blinkState.t]);
      return pause();
    };
    t.fake.actor.setReducedMotion = (value) => {
      if (value === true) seen.push(["setReducedMotion", t.fake.blinkState.t]);
      return setReducedMotion(value);
    };
    t.controller.perform(t.cue("nod"));
    t.fake.end("nod");
    t.advance(GEEKY_TIMING.settleMs);
    // reposa dentro del parpadeo forzado: a los 70 ms el motor aún lo tiene en curso
    t.fake.blinkState.t = 0.07;
    t.advance(REST_BLINK);
    expect(seen).toEqual([["pause", -1], ["setReducedMotion", -1]]);
    expect(t.fake.blinkState.t).toBe(-1);
  });

  it("asentar reintenta cada 120 ms hasta 8 veces si quedan partículas o hay parpadeo, y reposa dentro de un parpadeo (blinkNow, 70 ms)", () => {
    // partículas que se acaban al tercer reintento
    const t = setup();
    t.controller.perform(t.cue("celebrate"));
    t.fake.clear();
    t.fake.end("celebrate");
    t.fake.state.particles = 12;
    t.advance(GEEKY_TIMING.settleMs + 2 * GEEKY_TIMING.settleRetryMs);
    expect(t.fake.calls).toEqual([]);
    t.fake.state.particles = 0;
    t.advance(GEEKY_TIMING.settleRetryMs - 1);
    expect(t.fake.calls).toEqual([]);
    t.advance(1);
    expect(t.fake.calls).toEqual([["blinkNow"]]);
    t.advance(69);
    expect(t.fake.count("pause")).toBe(0);
    t.advance(1);
    expect(t.fake.calls).toEqual([["blinkNow"], ...REST]);
    // el parpadeo de reposo no queda a medias para el siguiente despertar
    expect(t.fake.blinkState.t).toBe(-1);

    // un parpadeo en curso también hace esperar
    const blink = setup();
    blink.controller.perform(blink.cue("nod"));
    blink.fake.clear();
    blink.fake.end("nod");
    blink.fake.blinkState.t = 0.05;
    blink.advance(GEEKY_TIMING.settleMs + GEEKY_TIMING.settleRetryMs);
    expect(blink.fake.calls).toEqual([]);
    blink.fake.blinkState.t = -1;
    blink.advance(GEEKY_TIMING.settleRetryMs);
    expect(blink.fake.calls).toEqual([["blinkNow"]]);

    // partículas que no se acaban: ocho reintentos (960 ms) y reposa de todos modos
    const stuck = setup();
    stuck.controller.perform(stuck.cue("celebrate"));
    stuck.fake.clear();
    stuck.fake.end("celebrate");
    stuck.fake.state.particles = 3;
    stuck.advance(GEEKY_TIMING.settleMs + 8 * GEEKY_TIMING.settleRetryMs - 1);
    expect(stuck.fake.calls).toEqual([]);
    stuck.advance(1);
    expect(stuck.fake.calls).toEqual([["blinkNow"]]);
    stuck.advance(REST_BLINK);
    expect(stuck.fake.calls).toEqual([["blinkNow"], ...REST]);
    expect(stuck.pending()).toBe(0);
  });

  it("una señal con now - at > ttlMs no suena", () => {
    const t = setup();
    t.controller.perform({ action: "celebrate", at: t.now() - 4001, ttlMs: 4000 });
    t.controller.perform({ action: "thinking", at: t.now() - 4001, ttlMs: 4000 });
    expect(t.fake.calls).toEqual([]);
    expect(t.pending()).toBe(0);
    // un bucle viejo tampoco queda recordado para cuando Geeky vuelva a verse
    t.controller.setGates({ visible: false, reduced: false });
    t.controller.setGates({ visible: true, reduced: false });
    expect(t.fake.plays()).toEqual([]);

    // justo en el límite todavía vale
    t.controller.perform({ action: "celebrate", at: t.now() - 4000, ttlMs: 4000 });
    expect(t.fake.plays()).toEqual(["celebrate"]);

    // una señal vieja no corta a la que está sonando
    t.fake.clear();
    t.controller.perform({ action: "nod", at: t.now() - 9000, ttlMs: 4000 });
    expect(t.fake.calls).toEqual([]);
  });

  it("no visible: la acción única se descarta; un bucle se retoma solo si le queda ≥ 1000 ms de tope", () => {
    // acción única con Geeky fuera de la vista: ni suena ni se guarda
    const single = setup({ visible: false, reduced: false });
    single.controller.perform(single.cue("celebrate"));
    expect(single.fake.calls).toEqual([]);
    single.controller.setGates({ visible: true, reduced: false });
    single.advance(10_000);
    expect(single.fake.plays()).toEqual([]);

    // acción única en curso: al dejar de verse, reposo inmediato y no vuelve
    const cut = setup();
    cut.controller.perform(cut.cue("celebrate"));
    cut.fake.clear();
    cut.advance(500);
    cut.controller.setGates({ visible: false, reduced: false });
    expect(cut.fake.calls).toEqual([...REST, ["play", "idle", { blend: 0 }]]);
    expect(cut.pending()).toBe(0);
    cut.controller.setGates({ visible: true, reduced: false });
    expect(cut.fake.plays()).toEqual(["idle"]);

    // bucle en curso: se retoma con el tope que le queda
    const loop = setup();
    loop.controller.perform(loop.cue("thinking"));
    loop.advance(2000);
    loop.fake.clear();
    loop.controller.setGates({ visible: false, reduced: false });
    expect(loop.fake.calls).toEqual([...REST, ["play", "idle", { blend: 0 }]]);
    expect(loop.pending()).toBe(0);
    loop.advance(1500);
    loop.fake.clear();
    loop.controller.setGates({ visible: true, reduced: false });
    expect(loop.fake.calls).toEqual([["setReducedMotion", false], ["resume"], ["play", "thinking", { restart: true }]]);
    loop.fake.clear();
    loop.advance(1499);
    expect(loop.fake.calls).toEqual([]);
    loop.advance(1);
    expect(loop.fake.calls).toEqual([["stop"]]);

    // con exactamente 1000 ms de tope todavía se retoma; con 999 ya no
    for (const [hiddenFor, resumes] of [
      [2000, true],
      [2001, false],
    ] as const) {
      const t = setup();
      t.controller.perform(t.cue("thinking"));
      t.advance(2000);
      t.controller.setGates({ visible: false, reduced: false });
      t.advance(hiddenFor);
      t.fake.clear();
      t.controller.setGates({ visible: true, reduced: false });
      expect(t.fake.plays(), String(hiddenFor)).toEqual(resumes ? ["thinking"] : []);
      // y si no se retomó, tampoco lo hace en una vuelta posterior
      t.controller.setGates({ visible: false, reduced: false });
      t.advance(10_000);
      t.fake.clear();
      t.controller.setGates({ visible: true, reduced: false });
      expect(t.fake.plays()).toEqual([]);
    }

    // un bucle que llegó estando oculto arranca al verse, con lo que le queda de tope
    const late = setup({ visible: false, reduced: false });
    late.controller.perform(late.cue("searching"));
    expect(late.fake.calls).toEqual([]);
    late.advance(3000);
    late.controller.setGates({ visible: true, reduced: false });
    expect(late.fake.plays()).toEqual(["searching"]);
    late.fake.clear();
    late.advance(1999);
    expect(late.fake.calls).toEqual([]);
    late.advance(1);
    expect(late.fake.calls).toEqual([["stop"]]);

    // un idle mientras está oculto borra el bucle recordado
    const cleared = setup();
    cleared.controller.perform(cleared.cue("thinking"));
    cleared.controller.setGates({ visible: false, reduced: false });
    cleared.controller.perform(cleared.cue("idle"));
    cleared.fake.clear();
    cleared.controller.setGates({ visible: true, reduced: false });
    expect(cleared.fake.plays()).toEqual([]);
  });

  it("movimiento reducido: nunca resume; pinta la pose y reposa a min(duración, 2400) ms; jumping va directo al reposo; then se ignora", () => {
    const t = setup({ visible: true, reduced: true });
    t.controller.perform(t.cue("celebrate", { then: "nod", params: { dir: -1 } }));
    // pinta la pose quieta: sin despertar, sin `then`
    expect(t.fake.calls).toEqual([["play", "celebrate", { restart: true, params: { dir: -1 } }]]);
    t.fake.clear();
    t.advance(2399);
    expect(t.fake.calls).toEqual([]);
    t.advance(1);
    expect(t.fake.calls).toEqual([...REST, ["play", "idle", { blend: 0 }]]);
    expect(t.pending()).toBe(0);

    // una acción corta reposa a su duración
    t.fake.clear();
    t.controller.perform(t.cue("nod"));
    t.advance(1099);
    expect(t.fake.count("pause")).toBe(0);
    t.advance(1);
    expect(t.fake.count("pause")).toBe(1);

    // jumping no tiene pose quieta válida: no se pinta
    t.fake.clear();
    t.controller.perform(t.cue("jumping"));
    expect(t.fake.plays()).toEqual([]);
    expect(t.pending()).toBe(0);
    // y si había otra pose pintada, vuelve al reposo en el acto
    t.controller.perform(t.cue("celebrate"));
    t.fake.clear();
    t.controller.perform(t.cue("jumping"));
    expect(t.fake.calls).toEqual([...REST, ["play", "idle", { blend: 0 }]]);
    expect(t.pending()).toBe(0);

    // un bucle mantiene su pose quieta hasta la siguiente señal: sin temporizador
    t.fake.clear();
    t.controller.perform(t.cue("thinking"));
    expect(t.fake.calls).toEqual([["play", "thinking", { restart: true }]]);
    expect(t.pending()).toBe(0);
    t.advance(60_000);
    expect(t.fake.calls).toEqual([["play", "thinking", { restart: true }]]);
    t.fake.clear();
    t.controller.perform(t.cue("idle"));
    expect(t.fake.calls).toEqual([...REST, ["play", "idle", { blend: 0 }]]);

    // sin ambiente con movimiento reducido
    t.controller.setAmbient("calm");
    expect(t.pending()).toBe(0);

    // en todo el recorrido el actor no se reanudó ni salió del modo reducido, y nadie lo vio despierto
    expect(t.fake.calls.concat()).not.toContainEqual(["resume"]);
    expect(t.states).not.toContain(true);

    // pasar a movimiento reducido con una acción en curso: reposo inmediato
    const live = setup();
    live.controller.perform(live.cue("celebrate"));
    live.fake.clear();
    live.controller.setGates({ visible: true, reduced: true });
    expect(live.fake.calls).toEqual([...REST, ["play", "idle", { blend: 0 }]]);
    expect(live.pending()).toBe(0);
    expect(live.states).toEqual([true, false]);
  });

  it("ambiente calm: parpadeo cada 4–7 s y gesto cada 12–20 s dentro de 60 s; después, cero temporizadores pendientes", () => {
    const t = setup();
    // azar fijo: esperas en la mitad de cada rango (5.5 s y 16 s) y el gesto del medio
    t.setRandom(0.5);
    t.controller.setAmbient("calm");
    expect(t.pending()).toBe(1);
    const started = t.now();

    const wakes: number[] = [];
    const rests: number[] = [];
    const blinks: number[] = [];
    const fidgets: { at: number; id: string }[] = [];
    let seen = 0;
    const scan = () => {
      for (const call of t.fake.calls.slice(seen)) {
        const at = t.now() - started;
        if (call[0] === "resume") wakes.push(at);
        if (call[0] === "pause") rests.push(at);
        if (call[0] === "blinkNow") blinks.push(at);
        if (call[0] === "play" && call[1] !== "idle") fidgets.push({ at, id: call[1] as string });
      }
      seen = t.fake.calls.length;
    };
    for (let ms = 0; ms < 60_000; ms += 10) {
      t.advance(10);
      scan();
      // el motor termina solo sus gestos
      const last = fidgets[fidgets.length - 1];
      if (last && t.fake.state.action === last.id && t.now() - started - last.at >= 1800) t.fake.end(last.id);
    }

    // primer parpadeo a los 5.5 s: despierta, parpadea y reposa a los 320 ms
    expect(wakes[0]).toBe(5500);
    expect(blinks[0]).toBe(5500);
    expect(rests[0]).toBe(5500 + GEEKY_TIMING.blinkAwakeMs);
    // cada despertar llega entre 4 y 7 s después del reposo anterior
    expect(wakes.length).toBeGreaterThanOrEqual(6);
    for (let i = 1; i < wakes.length; i += 1) {
      const gap = (wakes[i] ?? 0) - (rests[i - 1] ?? 0);
      expect(gap).toBeGreaterThanOrEqual(GEEKY_TIMING.ambientBlinkMinMs);
      expect(gap).toBeLessThanOrEqual(GEEKY_TIMING.ambientBlinkMaxMs);
    }
    // gestos: solo los tres de ambiente, separados por 12 s o más y nunca antes de los 12 s
    expect(fidgets.length).toBeGreaterThanOrEqual(2);
    for (const fidget of fidgets) expect(["look-around", "adjust", "polish"]).toContain(fidget.id);
    expect(fidgets[0]?.at).toBeGreaterThanOrEqual(GEEKY_TIMING.ambientFidgetMinMs);
    expect(fidgets[0]?.at).toBeLessThanOrEqual(GEEKY_TIMING.ambientFidgetMaxMs + GEEKY_TIMING.ambientBlinkMaxMs);
    for (let i = 1; i < fidgets.length; i += 1) {
      expect((fidgets[i]?.at ?? 0) - (fidgets[i - 1]?.at ?? 0)).toBeGreaterThanOrEqual(GEEKY_TIMING.ambientFidgetMinMs);
    }
    // nunca queda despierto más de 5 s seguidos
    for (let i = 0; i < wakes.length; i += 1) {
      expect((rests[i] ?? Infinity) - (wakes[i] ?? 0)).toBeLessThanOrEqual(GEEKY_TIMING.maxActionMs);
    }

    // pasada la ventana: en reposo, sin temporizadores y sin más llamadas por mucho que pase el tiempo
    t.advance(6000);
    scan();
    expect(t.pending()).toBe(0);
    expect(wakes.length).toBe(rests.length);
    const total = t.fake.calls.length;
    t.advance(10 * 60_000);
    expect(t.fake.calls.length).toBe(total);
    expect(t.pending()).toBe(0);
    expect(Math.max(...wakes)).toBeLessThan(GEEKY_TIMING.ambientWindowMs);

    // una señal vuelve a abrir la ventana
    t.controller.perform(t.cue("nod"));
    t.fake.end("nod");
    t.advance(GEEKY_TIMING.settleMs + REST_BLINK);
    expect(t.pending()).toBe(1);

    // los extremos del azar dan 4 s y 7 s
    for (const [random, wait] of [
      [0, GEEKY_TIMING.ambientBlinkMinMs],
      [0.999999, GEEKY_TIMING.ambientBlinkMaxMs],
    ] as const) {
      const edge = setup();
      edge.setRandom(random);
      edge.controller.setAmbient("calm");
      edge.fake.clear();
      edge.advance(Math.floor(wait) - 1);
      expect(edge.fake.calls).toEqual([]);
      edge.advance(1);
      expect(edge.fake.count("blinkNow")).toBe(1);
    }

    // sin ambiente, oculto o con ambient "none" no hay temporizador
    const none = setup();
    expect(none.pending()).toBe(0);
    none.controller.setAmbient("calm");
    expect(none.pending()).toBe(1);
    none.controller.setGates({ visible: false, reduced: false });
    expect(none.pending()).toBe(0);
    none.controller.setGates({ visible: true, reduced: false });
    expect(none.pending()).toBe(1);
    none.controller.setAmbient("none");
    expect(none.pending()).toBe(0);
  });

  it("poke despierta 700 ms y asienta; con movimiento reducido no despierta", () => {
    const t = setup();
    t.controller.poke(1);
    expect(t.fake.calls).toEqual([["setReducedMotion", false], ["resume"], ["poke", 12.5, 0]]);
    expect(t.states).toEqual([true]);
    t.fake.clear();
    t.advance(GEEKY_TIMING.pokeAwakeMs - 1);
    expect(t.fake.calls).toEqual([]);
    t.advance(1);
    expect(t.fake.calls).toEqual([["blinkNow"]]);
    t.advance(REST_BLINK);
    expect(t.fake.calls).toEqual([["blinkNow"], ...REST]);
    expect(t.states).toEqual([true, false]);
    expect(t.pending()).toBe(0);

    // lado: -1 izquierda, 0 (teclado, por defecto) centro
    t.fake.clear();
    t.controller.poke(-1);
    t.controller.poke();
    t.controller.poke(0);
    expect(t.fake.calls.filter((call) => call[0] === "poke")).toEqual([
      ["poke", -12.5, 0],
      ["poke", 0, 0],
      ["poke", 0, 0],
    ]);
    // tres toques seguidos: un solo despertar y los 700 ms cuentan desde el último
    expect(t.fake.count("resume")).toBe(1);
    t.fake.clear();
    t.advance(GEEKY_TIMING.pokeAwakeMs - 1);
    expect(t.fake.calls).toEqual([]);
    t.advance(1 + REST_BLINK);
    expect(t.fake.calls).toEqual([["blinkNow"], ...REST]);

    // durante una acción el toque aplasta, pero el final lo sigue marcando la acción
    t.fake.clear();
    t.controller.perform(t.cue("celebrate"));
    t.controller.poke(1);
    t.advance(GEEKY_TIMING.pokeAwakeMs + GEEKY_TIMING.settleMs + REST_BLINK);
    expect(t.fake.count("poke")).toBe(1);
    expect(t.fake.count("pause")).toBe(0);

    // movimiento reducido o fuera de la vista: ni despierta ni deja un impulso guardado en el actor
    for (const gates of [
      { visible: true, reduced: true },
      { visible: false, reduced: false },
    ]) {
      const still = setup(gates);
      still.controller.poke(1);
      still.controller.poke();
      expect(still.fake.calls).toEqual([]);
      expect(still.states).toEqual([]);
      expect(still.pending()).toBe(0);
    }
  });

  it("perform con action idle estando despierto mezcla de vuelta y asienta; setMood en reposo repinta el ánimo sin despertar (ni resume ni play de otra acción)", () => {
    const t = setup();
    t.controller.perform(t.cue("celebrate"));
    t.advance(300);
    t.fake.clear();
    t.controller.perform(t.cue("idle"));
    expect(t.fake.calls).toEqual([["stop"]]);
    t.advance(GEEKY_TIMING.settleMs - 1);
    expect(t.fake.calls).toEqual([["stop"]]);
    t.advance(1);
    expect(t.fake.calls).toEqual([["stop"], ["blinkNow"]]);
    t.advance(REST_BLINK);
    expect(t.fake.calls).toEqual([["stop"], ["blinkNow"], ...REST]);
    expect(t.pending()).toBe(0);
    // el seguro de la acción cortada ya no existe
    t.advance(10_000);
    expect(t.fake.calls).toEqual([["stop"], ["blinkNow"], ...REST]);

    // idle en reposo no hace nada
    t.fake.clear();
    t.controller.perform(t.cue("idle"));
    // (un idle nunca caduca)
    t.controller.perform({ action: "idle", at: t.now() - 60_000, ttlMs: 4000 });
    expect(t.fake.calls).toEqual([]);

    // el ánimo se repinta en reposo
    t.controller.setMood("worried");
    expect(t.fake.calls).toEqual([["setMood", "worried"]]);
    expect(t.states).toEqual([true, false]);
    expect(t.pending()).toBe(0);

    // y también con Geeky fuera de la vista o con movimiento reducido
    const hidden = setup({ visible: false, reduced: true });
    hidden.controller.setMood("love");
    expect(hidden.fake.calls).toEqual([["setMood", "love"]]);
  });

  it("play que lanza o rechaza no rompe; dispose destruye el actor una vez y es idempotente", async () => {
    const unhandled = vi.fn();
    process.on("unhandledRejection", unhandled);
    try {
      // lanza de forma síncrona (id desconocido, actor destruido): reposo en el acto
      const thrower = setup();
      thrower.fake.setPlay(() => {
        throw new RangeError("Unknown Geeky action");
      });
      expect(() => thrower.controller.perform(thrower.cue("nod"))).not.toThrow();
      expect(thrower.fake.count("pause")).toBe(1);
      expect(thrower.states).toEqual([true, false]);
      expect(thrower.pending()).toBe(0);
      expect(() => thrower.advance(10_000)).not.toThrow();

      // promesa rechazada: nadie la espera y nadie la deja sin manejar
      const rejecter = setup();
      rejecter.fake.setPlay(() => Promise.reject(new Error("interrumpida")));
      expect(() => rejecter.controller.perform(rejecter.cue("nod"))).not.toThrow();
      expect(() => rejecter.controller.perform(rejecter.cue("thinking"))).not.toThrow();
      await new Promise((resolve) => setTimeout(resolve, 0));
      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(unhandled).not.toHaveBeenCalled();
      expect(() => rejecter.advance(10_000)).not.toThrow();

      // un id que este catálogo no conoce (dato de un bundle más nuevo) se ignora
      const unknown = setup();
      expect(() => unknown.controller.perform(unknown.cue("no-existe" as GeekyActionId))).not.toThrow();
      expect(() => unknown.controller.perform(unknown.cue("toString" as GeekyActionId))).not.toThrow();
      expect(unknown.fake.calls).toEqual([]);
    } finally {
      process.off("unhandledRejection", unhandled);
    }

    // un actor que lanza en cualquier método no tumba a quien llama
    const broken = setup();
    for (const name of ["setMood", "poke", "pause", "resume", "setReducedMotion", "setSpeed", "stop", "getState"] as const) {
      (broken.fake.actor as unknown as Record<string, unknown>)[name] = () => {
        throw new Error("This Geeky Live actor has been destroyed");
      };
    }
    expect(() => broken.controller.setMood("happy")).not.toThrow();
    expect(() => broken.controller.poke(1)).not.toThrow();
    expect(() => broken.controller.perform(broken.cue("gg-mentor"))).not.toThrow();
    expect(() => broken.controller.perform(broken.cue("idle"))).not.toThrow();
    expect(() => broken.controller.setGates({ visible: false, reduced: true })).not.toThrow();
    expect(() => broken.advance(20_000)).not.toThrow();

    // dispose
    const t = setup();
    t.controller.setAmbient("calm");
    t.controller.perform(t.cue("thinking"));
    expect(t.pending()).toBeGreaterThan(0);
    t.fake.clear();
    t.controller.dispose();
    expect(t.fake.calls).toEqual([["destroy"]]);
    expect(t.pending()).toBe(0);
    expect(t.fake.listeners("end")).toBe(0);
    t.controller.dispose();
    t.controller.dispose();
    expect(t.fake.count("destroy")).toBe(1);

    // después de dispose todo es inerte
    t.controller.perform(t.cue("nod"));
    t.controller.setGates({ visible: true, reduced: false });
    t.controller.setMood("happy");
    t.controller.setAmbient("none");
    t.controller.setAmbient("calm");
    t.controller.poke(1);
    t.fake.end("nod");
    t.advance(120_000);
    expect(t.fake.calls).toEqual([["destroy"]]);
    expect(t.pending()).toBe(0);
    expect(t.states.filter((awake) => awake).length).toBe(1);

    // un actor roto al nacer sí lanza en el constructor: el envoltorio lo destruye y deja el estático
    const stillborn = makeActor();
    stillborn.actor.setReducedMotion = () => {
      throw new Error("roto");
    };
    expect(() => new GeekyController(stillborn.actor, makeEnv().env)).toThrow("roto");

    // setGates sin cambios no vuelve a tocar al actor ni a sortear el ambiente
    const same = setup();
    same.controller.setAmbient("calm");
    same.advance(3000);
    same.controller.setGates({ visible: true, reduced: false });
    expect(same.fake.calls).toEqual([]);
    same.advance(2500);
    expect(same.fake.count("blinkNow")).toBe(1);

    // destroy que lanza tampoco sale
    const angry = setup();
    angry.fake.actor.destroy = () => {
      throw new Error("boom");
    };
    expect(() => angry.controller.dispose()).not.toThrow();
  });
});
