import { describe, expect, it } from "vitest";
import { GEEKY_ACTIONS, type GeekyActionId } from "../../../src/components/geeky/catalog";
import { baseMood, directGeeky, type DirectorContext, type GeekyCue, type RoomEvent, type Surface } from "../../../src/lib/geeky/director";
import { GEEKY_LINES } from "../../../src/lib/geeky/lines";

/*
 * Director de Geeky (spec 9.8): evento de la sala → señal. Las dos tablas (teléfono y proyector) y las filas
 * que el plan decide para `controlsNearby` quedan fijadas aquí y en la instantánea.
 */

const SURFACES: readonly Surface[] = ["phone", "projector", "presenter"];

/** Al menos un evento de cada tipo, con las variantes que cambian la fila. El tipo obliga a no olvidar ninguno. */
const SAMPLES: { [K in RoomEvent["type"]]: Extract<RoomEvent, { type: K }>[] } = {
  appEntered: [{ type: "appEntered" }],
  joinPending: [{ type: "joinPending" }],
  joinFailed: [{ type: "joinFailed" }],
  connecting: [{ type: "connecting" }],
  lobbyEntered: [{ type: "lobbyEntered" }],
  arrival: [{ type: "arrival" }],
  sessionStarted: [
    { type: "sessionStarted", slideHasGeeky: false },
    { type: "sessionStarted", slideHasGeeky: true },
  ],
  slideChanged: [
    { type: "slideChanged", slideId: "s1", hint: true, geeky: null },
    { type: "slideChanged", slideId: "s1", hint: false, geeky: null },
    { type: "slideChanged", slideId: "s1", hint: true, geeky: { action: "point", say: "Mira" } },
    { type: "slideChanged", slideId: "s1", hint: false, geeky: { action: "tech-deploy" } },
  ],
  sendingSlow: [{ type: "sendingSlow" }],
  responseAccepted: [
    { type: "responseAccepted", editable: true },
    { type: "responseAccepted", editable: false },
  ],
  responsesArriving: [{ type: "responsesArriving" }],
  activityClosed: [{ type: "activityClosed" }],
  resultsPublished: [
    { type: "resultsPublished", activityId: "a1", quizRatio: null },
    { type: "resultsPublished", activityId: "a1", quizRatio: 0.6 },
    { type: "resultsPublished", activityId: "a1", quizRatio: 0.59 },
  ],
  quizVerdict: [
    { type: "quizVerdict", correct: true },
    { type: "quizVerdict", correct: false },
  ],
  timerLast10: [
    { type: "timerLast10", relevant: true },
    { type: "timerLast10", relevant: false },
  ],
  timeUp: [{ type: "timeUp" }],
  teamsFormed: [{ type: "teamsFormed" }],
  ownTeamAssigned: [{ type: "ownTeamAssigned" }],
  scoreboardShown: [
    { type: "scoreboardShown", slideId: "s9", hasPoints: true },
    { type: "scoreboardShown", slideId: "s9", hasPoints: false },
  ],
  celebrate: [{ type: "celebrate" }],
  cheerStarted: [{ type: "cheerStarted" }],
  cheerEnded: [{ type: "cheerEnded" }],
  connectionLost: [{ type: "connectionLost" }],
  connectionRestored: [{ type: "connectionRestored" }],
  error: [{ type: "error" }],
  sessionEnded: [{ type: "sessionEnded" }],
  sessionGone: [{ type: "sessionGone" }],
  poked: [
    { type: "poked", count: 1, total: 0 },
    { type: "poked", count: 1, total: 1 },
    { type: "poked", count: 2, total: 2 },
    { type: "poked", count: 5, total: 7 },
  ],
};
const EVENTS: RoomEvent[] = Object.values(SAMPLES).flat();

const ctx = (screen: string, controlsNearby = false): DirectorContext => ({ screen, controlsNearby });
const phone = (event: RoomEvent, context: DirectorContext = ctx("live")) => directGeeky("phone", event, context);
const projector = (event: RoomEvent, context: DirectorContext = ctx("live")) => directGeeky("projector", event, context);

/** Todas las señales posibles de una superficie con un contexto, sin las filas vacías. */
const cuesOf = (surface: Surface, context: DirectorContext): GeekyCue[] =>
  EVENTS.map((event) => directGeeky(surface, event, context)).filter((cue): cue is GeekyCue => cue !== null);

describe("directGeeky", () => {
  it("presentador: null para todos los eventos", () => {
    for (const event of EVENTS) {
      for (const controlsNearby of [false, true]) {
        expect(directGeeky("presenter", event, ctx("live", controlsNearby))).toBeNull();
      }
    }
  });

  it("toda acción es llave de GEEKY_ACTIONS y toda frase es llave de GEEKY_LINES", () => {
    let seen = 0;
    for (const surface of SURFACES) {
      for (const controlsNearby of [false, true]) {
        for (const cue of cuesOf(surface, ctx("live", controlsNearby))) {
          seen++;
          expect(Object.hasOwn(GEEKY_ACTIONS, cue.action), cue.action).toBe(true);
          if (cue.then !== undefined) expect(Object.hasOwn(GEEKY_ACTIONS, cue.then), cue.then).toBe(true);
          if (cue.say && "line" in cue.say) expect(Object.hasOwn(GEEKY_LINES, cue.say.line), cue.say.line).toBe(true);
          if (cue.say && "text" in cue.say) expect(cue.say.text).toBe("Mira");
          expect([0, 1, 2, 3, 4, 5]).toContain(cue.priority);
          expect(cue.cooldownMs).toBeGreaterThanOrEqual(0);
          expect(cue.ttlMs).toBeGreaterThanOrEqual(4000);
          expect(cue.key.length).toBeGreaterThan(0);
        }
      }
    }
    expect(seen).toBeGreaterThan(80);
  });

  it("cada superficie usa solo sus frases: el teléfono ninguna `projector*` y el proyector solo esas", () => {
    for (const controlsNearby of [false, true]) {
      for (const cue of cuesOf("phone", ctx("live", controlsNearby))) {
        if (cue.say && "line" in cue.say) expect(cue.say.line.startsWith("projector"), cue.say.line).toBe(false);
      }
    }
    for (const cue of cuesOf("projector", ctx("live"))) {
      if (cue.say && "line" in cue.say) expect(cue.say.line.startsWith("projector"), cue.say.line).toBe(true);
    }
  });

  it("ninguna fila del teléfono usa una acción min: lg", () => {
    for (const controlsNearby of [false, true]) {
      for (const cue of cuesOf("phone", ctx("live", controlsNearby))) {
        expect(GEEKY_ACTIONS[cue.action].min, cue.action).toBe("sm");
        if (cue.then !== undefined) expect(GEEKY_ACTIONS[cue.then].min, cue.then).toBe("sm");
      }
    }
  });

  it("con controlsNearby ninguna señal usa celebrate, jumping, love ni idea", () => {
    // `controlsNearby` solo existe en el teléfono (en el proyector es siempre false).
    const LOUD: readonly GeekyActionId[] = ["celebrate", "jumping", "love", "idea"];
    for (const cue of cuesOf("phone", ctx("live", true))) {
      expect(LOUD, cue.key).not.toContain(cue.action);
      if (cue.then !== undefined) expect(LOUD, cue.key).not.toContain(cue.then);
    }
    // spec: celebrate → giggle; ownTeamAssigned → nod
    expect(phone({ type: "celebrate" }, ctx("live", true))).toMatchObject({ action: "giggle", mood: "joy", priority: 4, say: { line: "celebrate" }, cooldownMs: 3000, ttlMs: 5000 });
    expect(phone({ type: "ownTeamAssigned" }, ctx("live", true))).toMatchObject({ action: "nod", mood: "happy", priority: 3, say: { line: "ownTeamAssigned" } });
    // decisión del plan: quizVerdict correcto → giggle / joy / 4; sessionStarted → nod / joy / 2
    expect(phone({ type: "quizVerdict", correct: true }, ctx("live", true))).toMatchObject({ action: "giggle", mood: "joy", priority: 4, say: { line: "quizCorrect" } });
    expect(phone({ type: "sessionStarted", slideHasGeeky: false }, ctx("live", true))).toMatchObject({ action: "nod", mood: "joy", priority: 2, say: { line: "sessionStarted" } });
    // sin controles cerca, las cuatro filas usan su acción grande
    expect(cuesOf("phone", ctx("live", false)).map((cue) => cue.action).filter((action) => LOUD.includes(action)).sort()).toEqual(["celebrate", "celebrate", "jumping", "jumping"]);
  });

  it("teléfono: filas con valores propios", () => {
    expect(phone({ type: "appEntered" }, ctx("join"))).toEqual({ key: "appEntered", action: "greet", mood: "happy", say: { line: "greet" }, priority: 1, cooldownMs: 0, ttlMs: 15000, scope: "join" });
    expect(phone({ type: "joinPending" }, ctx("join"))).toEqual({ key: "joinPending", action: "thinking", mood: "focused", say: { line: "joinPending" }, priority: 1, cooldownMs: 0, ttlMs: 4000, scope: "join" });
    expect(phone({ type: "joinFailed" }, ctx("join"))).toEqual({ key: "joinFailed", action: "shake", mood: "worried", say: { line: "joinError" }, priority: 4, cooldownMs: 0, ttlMs: 4000, scope: "join" });
    expect(phone({ type: "connecting" }, ctx("connecting"))).toEqual({ key: "connecting", action: "running", mood: "curious", say: { line: "connecting" }, priority: 1, cooldownMs: 0, ttlMs: 15000, scope: "connecting" });
    expect(phone({ type: "lobbyEntered" }, ctx("lobby"))).toEqual({ key: "lobbyEntered", action: "waving", mood: "happy", say: { line: "lobby" }, priority: 1, cooldownMs: 0, ttlMs: 15000, scope: "lobby" });

    // toques: alternan con el total; cinco seguidos marean
    const pokes = [0, 1, 2, 3].map((total) => phone({ type: "poked", count: 1, total }, ctx("lobby")));
    expect(pokes.map((cue) => cue?.action)).toEqual(["giggle", "nod", "surprised", "giggle"]);
    expect(pokes[0]).toEqual({ key: "poked", action: "giggle", mood: "happy", say: { line: "poke" }, announce: true, priority: 1, cooldownMs: 700, ttlMs: 4000 });
    expect(phone({ type: "poked", count: 5, total: 9 }, ctx("lobby"))).toEqual({ key: "poked:dizzy", action: "dizzy", mood: "surprised", say: { line: "poke" }, announce: true, priority: 2, cooldownMs: 3200, ttlMs: 4000 });
    expect(phone({ type: "poked", count: 4, total: 9 }, ctx("lobby"))?.key).toBe("poked");

    // slide: pista solo si no hay nada que hacer en el teléfono; el `geeky` del slide no cuenta aquí
    const hint = { key: "slideChanged", action: "point", params: { angle: 90 }, mood: "curious", say: { line: "slideHint" }, priority: 1, cooldownMs: 12000, ttlMs: 4000, scope: "slide:s7" };
    expect(phone({ type: "slideChanged", slideId: "s7", hint: true, geeky: null })).toEqual(hint);
    expect(phone({ type: "slideChanged", slideId: "s7", hint: false, geeky: null })).toBeNull();
    expect(phone({ type: "slideChanged", slideId: "s7", hint: true, geeky: { action: "tech-deploy", say: "Mira" } })).toEqual(hint);
    expect(phone({ type: "slideChanged", slideId: "s7", hint: false, geeky: { action: "tech-deploy", say: "Mira" } })).toBeNull();

    expect(phone({ type: "sendingSlow" })).toEqual({ key: "sendingSlow", action: "thinking", mood: "focused", say: { line: "sendingSlow" }, priority: 1, cooldownMs: 0, ttlMs: 4000, scope: "live" });
    expect(phone({ type: "responseAccepted", editable: true })).toEqual({ key: "responseAccepted", action: "nod", mood: "happy", say: { line: "responseAcceptedEditable" }, priority: 3, cooldownMs: 0, ttlMs: 4000 });
    expect(phone({ type: "responseAccepted", editable: false })).toMatchObject({ action: "nod", say: { line: "responseAccepted" }, priority: 3 });
    expect(phone({ type: "activityClosed" })).toEqual({ key: "activityClosed", action: "adjust", mood: "curious", say: { line: "activityClosed" }, priority: 2, cooldownMs: 0, ttlMs: 4000 });
    expect(phone({ type: "resultsPublished", activityId: "a3", quizRatio: 0.9 })).toEqual({ key: "results:a3", action: "review", mood: "curious", say: { line: "resultsPublished" }, priority: 2, cooldownMs: 30000, ttlMs: 4000 });
    expect(phone({ type: "scoreboardShown", slideId: "s9", hasPoints: true })).toEqual({ key: "scoreboard:s9", action: "review", mood: "curious", say: { line: "scoreboardShown" }, priority: 2, cooldownMs: 60000, ttlMs: 4000 });

    // empieza la sesión: salto; contenido con controles cerca
    expect(phone({ type: "sessionStarted", slideHasGeeky: false })).toEqual({ key: "sessionStarted", action: "jumping", mood: "joy", say: { line: "sessionStarted" }, priority: 2, cooldownMs: 0, ttlMs: 4000 });
    expect(phone({ type: "sessionStarted", slideHasGeeky: true })).toMatchObject({ action: "jumping" });
    expect(phone({ type: "sessionStarted", slideHasGeeky: false }, ctx("live", true))).toMatchObject({ action: "nod", mood: "joy", priority: 2 });

    // veredicto del quiz
    expect(phone({ type: "quizVerdict", correct: true })).toEqual({ key: "quizVerdict", action: "celebrate", mood: "joy", say: { line: "quizCorrect" }, priority: 4, cooldownMs: 0, ttlMs: 4000 });
    expect(phone({ type: "quizVerdict", correct: true }, ctx("live", true))).toMatchObject({ action: "giggle", mood: "joy", priority: 4 });
    expect(phone({ type: "quizVerdict", correct: false })).toEqual({ key: "quizVerdict", action: "adjust", mood: "neutral", say: { line: "quizWrong" }, priority: 4, cooldownMs: 0, ttlMs: 4000 });
    expect(phone({ type: "quizVerdict", correct: false }, ctx("live", true))).toMatchObject({ action: "adjust", mood: "neutral" });

    // reloj
    expect(phone({ type: "timerLast10", relevant: true })).toEqual({ key: "timerLast10", action: "get-attention", mood: "focused", say: { line: "timerLast10" }, priority: 2, cooldownMs: 0, ttlMs: 4000 });
    expect(phone({ type: "timerLast10", relevant: false })).toBeNull();
    expect(phone({ type: "timeUp" })).toEqual({ key: "timeUp", action: "surprised", mood: "neutral", say: { line: "timeUp" }, priority: 4, cooldownMs: 0, ttlMs: 4000 });

    // equipo, celebrar y aplausos
    expect(phone({ type: "ownTeamAssigned" })).toEqual({ key: "ownTeamAssigned", action: "waving", mood: "happy", say: { line: "ownTeamAssigned" }, priority: 3, cooldownMs: 0, ttlMs: 4000 });
    expect(phone({ type: "celebrate" })).toEqual({ key: "celebrate", action: "celebrate", mood: "joy", say: { line: "celebrate" }, priority: 4, cooldownMs: 3000, ttlMs: 5000 });
    expect(phone({ type: "cheerStarted" })).toEqual({ key: "cheerStarted", action: "listen", mood: "happy", say: { line: "cheer" }, priority: 3, cooldownMs: 0, ttlMs: 4000 });
    expect(phone({ type: "cheerEnded" })).toEqual({ key: "cheerEnded", action: "giggle", mood: "happy", priority: 2, cooldownMs: 0, ttlMs: 4000 });

    // conexión y errores
    expect(phone({ type: "connectionLost" })).toEqual({ key: "connectionLost", action: "searching", mood: "worried", say: { line: "connectionLost" }, priority: 4, cooldownMs: 10000, ttlMs: 4000 });
    expect(phone({ type: "connectionRestored" })).toEqual({ key: "connectionRestored", action: "nod", mood: "happy", say: { line: "connectionRestored" }, priority: 3, cooldownMs: 10000, ttlMs: 4000, cancels: ["connectionLost"] });
    expect(phone({ type: "error" })).toEqual({ key: "error", action: "failed", mood: "worried", say: { line: "error" }, priority: 4, cooldownMs: 5000, ttlMs: 4000 });

    // finales
    expect(phone({ type: "sessionEnded" }, ctx("ended"))).toEqual({ key: "sessionEnded", action: "waving", mood: "love", say: { line: "sessionEnded" }, priority: 5, cooldownMs: 0, ttlMs: 15000 });
    expect(phone({ type: "sessionGone" }, ctx("gone"))).toEqual({ key: "sessionGone", action: "shrug", mood: "neutral", say: { line: "sessionGone" }, priority: 5, cooldownMs: 0, ttlMs: 15000 });

    // lo que pasa en la sala y no es de esta persona no mueve a su Geeky
    for (const event of [{ type: "arrival" }, { type: "responsesArriving" }, { type: "teamsFormed" }] as const) {
      expect(phone(event)).toBeNull();
      expect(phone(event, ctx("live", true))).toBeNull();
    }
    // solo los toques se anuncian
    expect(cuesOf("phone", ctx("live")).filter((cue) => cue.announce).map((cue) => cue.key).sort()).toEqual(["poked", "poked", "poked", "poked:dizzy"]);
  });

  it("proyector: filas con valores propios", () => {
    expect(projector({ type: "connecting" }, ctx("connecting"))).toEqual({ key: "connecting", action: "tech-network", mood: "curious", priority: 1, cooldownMs: 0, ttlMs: 15000, scope: "connecting" });
    expect(projector({ type: "lobbyEntered" }, ctx("lobby"))).toEqual({ key: "lobbyEntered", action: "greet", mood: "happy", say: { line: "projectorLobby" }, priority: 1, cooldownMs: 0, ttlMs: 15000, scope: "lobby" });
    expect(projector({ type: "arrival" }, ctx("lobby"))).toEqual({ key: "arrival", action: "waving", mood: "happy", say: { line: "projectorArrival" }, priority: 0, cooldownMs: 10000, ttlMs: 4000 });
    expect(projector({ type: "responsesArriving" })).toEqual({ key: "responsesArriving", action: "nod", mood: "happy", priority: 0, cooldownMs: 8000, ttlMs: 4000 });

    // slide: solo si el autor del deck lo pidió
    expect(projector({ type: "slideChanged", slideId: "s4", hint: true, geeky: { action: "point", say: "Mira" } })).toEqual({
      key: "slideChanged", action: "point", params: { angle: 160 }, say: { text: "Mira" }, mood: "neutral", priority: 2, cooldownMs: 0, ttlMs: 6000, scope: "slide:s4",
    });
    expect(projector({ type: "slideChanged", slideId: "s4", hint: false, geeky: { action: "tech-deploy" } })).toEqual({
      key: "slideChanged", action: "tech-deploy", mood: "neutral", priority: 2, cooldownMs: 0, ttlMs: 6000, scope: "slide:s4",
    });
    expect(projector({ type: "slideChanged", slideId: "s4", hint: true, geeky: null })).toBeNull();
    expect(projector({ type: "slideChanged", slideId: "s4", hint: false, geeky: null })).toBeNull();

    // empieza la sesión: si el primer slide trae su señal, manda esa
    expect(projector({ type: "sessionStarted", slideHasGeeky: true })).toBeNull();
    expect(projector({ type: "sessionStarted", slideHasGeeky: false })).toEqual({ key: "sessionStarted", action: "jumping", mood: "joy", priority: 2, cooldownMs: 0, ttlMs: 4000 });

    // resultados
    expect(projector({ type: "resultsPublished", activityId: "a2", quizRatio: 0.6 })).toEqual({ key: "results:a2", action: "celebrate", mood: "joy", priority: 3, cooldownMs: 30000, ttlMs: 4000 });
    expect(projector({ type: "resultsPublished", activityId: "a2", quizRatio: 0.59 })).toEqual({ key: "results:a2", action: "nod", mood: "happy", priority: 3, cooldownMs: 30000, ttlMs: 4000 });
    expect(projector({ type: "resultsPublished", activityId: "a2", quizRatio: null })).toEqual({ key: "results:a2", action: "review", mood: "curious", priority: 2, cooldownMs: 30000, ttlMs: 4000 });

    // reloj
    expect(projector({ type: "timerLast10", relevant: true })).toEqual({ key: "timerLast10", action: "get-attention", mood: "focused", priority: 2, cooldownMs: 0, ttlMs: 4000 });
    expect(projector({ type: "timerLast10", relevant: false })).toMatchObject({ action: "get-attention" });
    expect(projector({ type: "timeUp" })).toEqual({ key: "timeUp", action: "surprised", mood: "neutral", say: { line: "projectorTimeUp" }, priority: 4, cooldownMs: 0, ttlMs: 4000 });

    // equipos, tabla, celebrar y aplausos
    expect(projector({ type: "teamsFormed" })).toEqual({ key: "teamsFormed", action: "tech-connect", mood: "joy", priority: 3, cooldownMs: 0, ttlMs: 4000 });
    expect(projector({ type: "scoreboardShown", slideId: "s9", hasPoints: true })).toEqual({ key: "scoreboard:s9", action: "celebrate", mood: "joy", priority: 3, cooldownMs: 60000, ttlMs: 4000 });
    expect(projector({ type: "scoreboardShown", slideId: "s9", hasPoints: false })).toEqual({ key: "scoreboard:s9", action: "look-around", mood: "curious", priority: 3, cooldownMs: 60000, ttlMs: 4000 });
    expect(projector({ type: "celebrate" })).toEqual({ key: "celebrate", action: "celebrate", mood: "joy", priority: 4, cooldownMs: 3000, ttlMs: 5000 });
    expect(projector({ type: "cheerStarted" })).toEqual({ key: "cheerStarted", action: "listen", mood: "happy", say: { line: "projectorCheer" }, priority: 3, cooldownMs: 0, ttlMs: 4000 });
    expect(projector({ type: "cheerEnded" })).toEqual({ key: "cheerEnded", action: "celebrate", mood: "joy", priority: 3, cooldownMs: 0, ttlMs: 4000 });

    // errores y finales: sin frase (el texto de la pantalla es el mensaje)
    expect(projector({ type: "error" }, ctx("error"))).toEqual({ key: "error", action: "failed", mood: "worried", priority: 4, cooldownMs: 5000, ttlMs: 4000 });
    expect(projector({ type: "sessionEnded" }, ctx("ended"))).toEqual({ key: "sessionEnded", action: "waving", mood: "love", priority: 5, cooldownMs: 0, ttlMs: 15000 });
    expect(projector({ type: "sessionGone" }, ctx("gone"))).toEqual({ key: "sessionGone", action: "shrug", mood: "neutral", priority: 5, cooldownMs: 0, ttlMs: 15000 });

    // el proyector no muestra texto de conexión, y lo que es del teléfono no le llega
    const silent: RoomEvent[] = [
      { type: "connectionLost" }, { type: "connectionRestored" }, { type: "appEntered" }, { type: "joinPending" }, { type: "joinFailed" },
      { type: "sendingSlow" }, { type: "responseAccepted", editable: true }, { type: "activityClosed" }, { type: "quizVerdict", correct: true },
      { type: "ownTeamAssigned" }, { type: "poked", count: 5, total: 5 },
    ];
    for (const event of silent) expect(projector(event), event.type).toBeNull();
    // ninguna fila lleva announce
    expect(cuesOf("projector", ctx("live")).filter((cue) => cue.announce !== undefined)).toEqual([]);
  });

  it("no devuelve llaves con undefined: la señal se puede comparar y guardar tal cual", () => {
    for (const surface of SURFACES) {
      for (const cue of cuesOf(surface, ctx("live"))) {
        expect(Object.values(cue)).not.toContain(undefined);
      }
    }
  });

  it("baseMood: presenter neutral; ended love; teléfono offline worried; lobby curious en el teléfono y happy en el proyector; teléfono con actividad abierta sin responder curious; resto neutral", () => {
    const calm = { offline: false, lobby: false, ended: false, activityOpen: false, answered: false };
    const all = { offline: true, lobby: true, ended: true, activityOpen: true, answered: false };
    expect(baseMood("presenter", all)).toBe("neutral");
    expect(baseMood("presenter", calm)).toBe("neutral");
    // primera coincidencia: terminada gana a sin conexión, y sin conexión a sala de espera
    expect(baseMood("phone", all)).toBe("love");
    expect(baseMood("projector", all)).toBe("love");
    expect(baseMood("phone", { ...all, ended: false })).toBe("worried");
    expect(baseMood("projector", { ...all, ended: false })).toBe("happy");
    // en el teléfono el párpado inferior de `happy` se lee como cansancio en reposo: la sala de espera reposa curiosa
    expect(baseMood("phone", { ...calm, lobby: true })).toBe("curious");
    expect(baseMood("projector", { ...calm, lobby: true })).toBe("happy");
    expect(baseMood("phone", { ...calm, activityOpen: true })).toBe("curious");
    expect(baseMood("phone", { ...calm, activityOpen: true, answered: true })).toBe("neutral");
    expect(baseMood("projector", { ...calm, activityOpen: true })).toBe("neutral");
    expect(baseMood("projector", { ...calm, offline: true })).toBe("neutral");
    expect(baseMood("phone", calm)).toBe("neutral");
    expect(baseMood("projector", calm)).toBe("neutral");
  });

  it("instantánea de las dos tablas", () => {
    // Cada evento con la pantalla en la que ocurre (las señales de entrada y de espera llevan `scope: ctx.screen`).
    const SCREEN: Partial<Record<RoomEvent["type"], string>> = {
      appEntered: "join", joinPending: "join", joinFailed: "join", connecting: "connecting", lobbyEntered: "lobby", arrival: "lobby",
      sessionEnded: "ended", sessionGone: "gone",
    };
    const table: Record<string, GeekyCue | null> = {};
    for (const surface of ["phone", "projector"] as const) {
      // `controlsNearby` es siempre false en el proyector
      for (const controlsNearby of surface === "phone" ? [false, true] : [false]) {
        for (const event of EVENTS) {
          const { type, ...rest } = event;
          const screen = SCREEN[type] ?? "live";
          const detail = Object.entries(rest).map(([name, value]) => `${name}=${typeof value === "object" && value !== null ? JSON.stringify(value) : String(value)}`).join(" ");
          const label = `${surface} | ${type}${detail ? ` (${detail})` : ""} | screen=${screen} controlsNearby=${controlsNearby}`;
          table[label] = directGeeky(surface, event, ctx(screen, controlsNearby));
        }
      }
    }
    expect(table).toMatchSnapshot();
  });
});
