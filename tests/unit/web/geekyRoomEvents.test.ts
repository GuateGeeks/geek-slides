import { describe, expect, it } from "vitest";
import type { PublicState } from "@geek-slides/shared";
import type { RoomEvent, Surface } from "../../../src/lib/geeky/director";
import { deriveRoomEvents, type RoomSnapshot } from "../../../src/lib/geeky/roomEvents";

/*
 * Eventos de sala (spec 9.8, «De dónde sale cada evento»): lo que pasó entre dos instantáneas.
 * La primera instantánea nunca es un evento y un `diff` puede traer varios.
 */

const BASE: PublicState = {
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
  slide: { title: "Uno", layout: "content", kicker: null, phone: null, geeky: null },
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
};
const state = (patch: Partial<PublicState> = {}): PublicState => ({ ...BASE, ...patch });
const snap = (patch: Partial<RoomSnapshot> = {}): RoomSnapshot => ({
  state: BASE,
  connection: "live",
  ownOptionId: null,
  teamId: null,
  memberLoaded: true,
  cheerRound: null,
  ...patch,
});

const QUIZ: NonNullable<PublicState["activity"]> = {
  id: "q1",
  type: "quiz",
  prompt: "¿Cuál?",
  config: { options: [{ id: "o1", label: "Uno" }, { id: "o2", label: "Dos" }], points: 100 },
  resultMode: "quiz",
  revealPolicy: "presenter-controlled",
  allowUpdate: false,
  timeLimitSeconds: null,
};
const quizOpen = (patch: Partial<PublicState> = {}) => state({ activityId: "q1", activityPhase: "open", activity: QUIZ, ...patch });
const quizResults = (respondents: number, correctCount: number): NonNullable<PublicState["results"]> => ({
  type: "quiz",
  respondents,
  counts: { o1: correctCount, o2: respondents - correctCount },
  correctOptionId: "o1",
  correctCount,
});
const quizPublished = (respondents = 5, correctCount = 3) =>
  quizOpen({ activityPhase: "closed", resultsVisible: true, results: quizResults(respondents, correctCount), revision: 2 });
const LOBBY = state({ status: "lobby", currentSlideId: null, slide: null });
const TEAMS = [{ id: "t1", name: "Equipo 1", mission: "Algo" }];
const SCOREBOARD = { individuals: [{ name: "Participante 1", points: 100 }], teams: null, maxPoints: 100 };
const CHEER = { id: 3, endsAtMs: 50_000, totalSec: 10 };

const types = (events: RoomEvent[]) => events.map((event) => event.type);
const SURFACES: readonly Surface[] = ["phone", "projector", "presenter"];

describe("deriveRoomEvents", () => {
  it("prev null o prev.state null → []", () => {
    const busy = snap({ state: quizPublished(), ownOptionId: "o1", teamId: "t1", cheerRound: 3 });
    for (const surface of SURFACES) {
      expect(deriveRoomEvents(null, busy, surface)).toEqual([]);
      expect(deriveRoomEvents(snap({ state: null, connection: "connecting" }), busy, surface)).toEqual([]);
      expect(deriveRoomEvents(snap({ state: null, connection: "offline" }), busy, surface)).toEqual([]);
      // sin estado nuevo tampoco hay con qué comparar
      expect(deriveRoomEvents(snap(), snap({ state: null }), surface)).toEqual([]);
    }
  });

  it("la misma instantánea dos veces (segunda pasada de StrictMode) → []", () => {
    const same = snap({ state: quizPublished(), ownOptionId: "o1", teamId: "t1", cheerRound: 3 });
    expect(deriveRoomEvents(same, same, "phone")).toEqual([]);
    expect(deriveRoomEvents(same, { ...same }, "projector")).toEqual([]);
  });

  it("sala de espera → vivo con quiz abierto → [slideChanged, sessionStarted]", () => {
    const live = quizOpen({ revision: 2 });
    expect(deriveRoomEvents(snap({ state: LOBBY }), snap({ state: live }), "phone")).toEqual([
      { type: "slideChanged", slideId: "s1", hint: false, geeky: null },
      { type: "sessionStarted", slideHasGeeky: false },
    ]);
    // en el proyector, si el primer slide trae su señal, `sessionStarted` lo dice
    const withGeeky = state({ revision: 2, slide: { ...BASE.slide!, geeky: { action: "greet", say: null } } });
    expect(deriveRoomEvents(snap({ state: LOBBY }), snap({ state: withGeeky }), "projector")).toEqual([
      { type: "slideChanged", slideId: "s1", hint: true, geeky: { action: "greet" } },
      { type: "sessionStarted", slideHasGeeky: true },
    ]);
  });

  it("publicar un quiz con respuesta propia → [activityClosed, resultsPublished, quizVerdict]", () => {
    const prev = snap({ state: quizOpen(), ownOptionId: "o1" });
    // quizRatio = correctCount / respondents; correct según ownOptionId
    expect(deriveRoomEvents(prev, snap({ state: quizPublished(5, 3), ownOptionId: "o1" }), "phone")).toEqual([
      { type: "activityClosed" },
      { type: "resultsPublished", activityId: "q1", quizRatio: 0.6 },
      { type: "quizVerdict", correct: true },
    ]);
    expect(deriveRoomEvents(snap({ state: quizOpen(), ownOptionId: "o2" }), snap({ state: quizPublished(4, 1), ownOptionId: "o2" }), "phone")).toEqual([
      { type: "activityClosed" },
      { type: "resultsPublished", activityId: "q1", quizRatio: 0.25 },
      { type: "quizVerdict", correct: false },
    ]);
    // el veredicto es del teléfono
    expect(types(deriveRoomEvents(prev, snap({ state: quizPublished(5, 3), ownOptionId: "o1" }), "projector"))).toEqual(["activityClosed", "resultsPublished"]);
    // sin respuesta propia no hay veredicto
    expect(types(deriveRoomEvents(snap({ state: quizOpen() }), snap({ state: quizPublished() }), "phone"))).toEqual(["activityClosed", "resultsPublished"]);
    // ya cerrada y luego publicada: sin `activityClosed`
    const closed = quizOpen({ activityPhase: "closed" });
    expect(types(deriveRoomEvents(snap({ state: closed, ownOptionId: "o1" }), snap({ state: quizPublished(), ownOptionId: "o1" }), "phone"))).toEqual(["resultsPublished", "quizVerdict"]);
  });

  it("cerrar sin publicar da solo activityClosed; otra actividad no cuenta como cierre", () => {
    expect(deriveRoomEvents(snap({ state: quizOpen() }), snap({ state: quizOpen({ activityPhase: "closed", revision: 2 }) }), "phone")).toEqual([{ type: "activityClosed" }]);
    const other = state({ currentSlideId: "s2", activityId: "q2", activityPhase: "closed", activity: { ...QUIZ, id: "q2" }, revision: 2 });
    expect(types(deriveRoomEvents(snap({ state: quizOpen() }), snap({ state: other }), "phone"))).toEqual(["slideChanged"]);
  });

  it("la respuesta propia llega con los resultados ya visibles → []", () => {
    const published = quizPublished();
    expect(deriveRoomEvents(snap({ state: published, ownOptionId: null }), snap({ state: published, ownOptionId: "o1" }), "phone")).toEqual([]);
  });

  it("quiz publicado sin respuestas → resultsPublished con quizRatio null", () => {
    expect(deriveRoomEvents(snap({ state: quizOpen({ activityPhase: "closed" }) }), snap({ state: quizPublished(0, 0) }), "projector")).toEqual([
      { type: "resultsPublished", activityId: "q1", quizRatio: null },
    ]);
    // otro tipo de actividad: tampoco hay proporción
    const mc = { ...QUIZ, id: "m1", type: "multiple-choice", config: { options: QUIZ.config.options, multiple: false, minSelections: 1, maxSelections: 1 }, resultMode: "bar-chart" } as NonNullable<PublicState["activity"]>;
    const closed = state({ activityId: "m1", activityPhase: "closed", activity: mc });
    const shown = state({ activityId: "m1", activityPhase: "closed", activity: mc, resultsVisible: true, results: { type: "multiple-choice", respondents: 4, counts: { o1: 4 } } as NonNullable<PublicState["results"]>, revision: 2 });
    expect(deriveRoomEvents(snap({ state: closed, ownOptionId: "o1" }), snap({ state: shown, ownOptionId: "o1" }), "phone")).toEqual([
      { type: "resultsPublished", activityId: "m1", quizRatio: null },
    ]);
    // `resultsVisible` sin `results` todavía: nada que anunciar
    expect(deriveRoomEvents(snap({ state: closed }), snap({ state: { ...shown, results: null } }), "phone")).toEqual([]);
  });

  it("recarga con equipos ya formados, en los dos órdenes de llegada (estado antes que miembro y al revés) → sin ownTeamAssigned; asignación real → sí", () => {
    const formed = state({ teams: TEAMS });
    const play = (steps: RoomSnapshot[]): RoomEvent[] => {
      const events: RoomEvent[] = [];
      let prev: RoomSnapshot | null = null;
      for (const next of steps) {
        events.push(...deriveRoomEvents(prev, next, "phone"));
        prev = next;
      }
      return events;
    };
    const empty = snap({ state: null, connection: "connecting", memberLoaded: false });
    // el estado llega antes que el documento de miembro
    expect(play([empty, snap({ state: formed, memberLoaded: false }), snap({ state: formed, memberLoaded: true, teamId: "t1" })])).toEqual([]);
    // el documento de miembro llega antes que el estado
    expect(play([empty, snap({ state: null, connection: "connecting", memberLoaded: true, teamId: "t1" }), snap({ state: formed, memberLoaded: true, teamId: "t1" })])).toEqual([]);
    // tras un error del oyente del miembro (`loaded` vuelve a false) tampoco
    expect(play([snap({ state: formed, memberLoaded: false }), snap({ state: formed, memberLoaded: true, teamId: "t1" })])).toEqual([]);

    // asignación real: se forman los equipos con la página abierta
    expect(play([snap({ state: BASE }), snap({ state: formed }), snap({ state: formed, teamId: "t1" })])).toEqual([{ type: "teamsFormed" }, { type: "ownTeamAssigned" }]);
    // estado y miembro en la misma pasada
    expect(deriveRoomEvents(snap({ state: BASE }), snap({ state: formed, teamId: "t1" }), "phone")).toEqual([{ type: "teamsFormed" }, { type: "ownTeamAssigned" }]);
    // cambio de equipo
    expect(deriveRoomEvents(snap({ state: formed, teamId: "t1" }), snap({ state: formed, teamId: "t2" }), "phone")).toEqual([{ type: "ownTeamAssigned" }]);
    // mismo equipo, o quedarse sin equipo: nada
    expect(deriveRoomEvents(snap({ state: formed, teamId: "t1" }), snap({ state: { ...formed, revision: 2 }, teamId: "t1" }), "phone")).toEqual([]);
    expect(deriveRoomEvents(snap({ state: formed, teamId: "t1" }), snap({ state: formed, teamId: null }), "phone")).toEqual([]);
    // no es cosa del proyector
    expect(deriveRoomEvents(snap({ state: formed }), snap({ state: formed, teamId: "t1" }), "projector")).toEqual([]);
  });

  it("teams null → lista da teamsFormed; scoreboard null → objeto da scoreboardShown con hasPoints", () => {
    expect(deriveRoomEvents(snap(), snap({ state: state({ teams: TEAMS }) }), "projector")).toEqual([{ type: "teamsFormed" }]);
    expect(deriveRoomEvents(snap({ state: state({ teams: TEAMS }) }), snap({ state: state({ teams: [...TEAMS], revision: 2 }) }), "projector")).toEqual([]);

    const table = state({ currentSlideId: "s2", scoreboard: SCOREBOARD, revision: 2 });
    expect(deriveRoomEvents(snap(), snap({ state: table }), "projector")).toEqual([
      { type: "slideChanged", slideId: "s2", hint: false, geeky: null },
      { type: "scoreboardShown", slideId: "s2", hasPoints: true },
    ]);
    const emptyTable = state({ currentSlideId: "s2", scoreboard: { individuals: [], teams: null, maxPoints: 0 }, revision: 2 });
    expect(deriveRoomEvents(snap(), snap({ state: emptyTable }), "phone").at(-1)).toEqual({ type: "scoreboardShown", slideId: "s2", hasPoints: false });
    // la tabla se actualiza sin salir del slide: no vuelve a anunciarse
    expect(deriveRoomEvents(snap({ state: emptyTable }), snap({ state: { ...table, revision: 3 } }), "phone")).toEqual([]);
    // un documento anterior a la entrega no trae el campo
    const legacy = { ...BASE, scoreboard: undefined, teams: undefined } as unknown as PublicState;
    expect(deriveRoomEvents(snap({ state: legacy }), snap({ state: { ...legacy, revision: 2 } }), "phone")).toEqual([]);
  });

  it("offline → live con estado leído da connectionRestored; connecting no cuenta como perdida", () => {
    for (const surface of ["phone", "projector"] as const) {
      expect(deriveRoomEvents(snap({ connection: "offline" }), snap({ connection: "live" }), surface)).toEqual([{ type: "connectionRestored" }]);
    }
    // sin un estado ya leído no hubo nada que recuperar
    expect(deriveRoomEvents(snap({ state: null, connection: "offline" }), snap({ connection: "live" }), "phone")).toEqual([]);
    // `connecting` no es «perdida»: ni al volver de ella ni al entrar en ella
    expect(deriveRoomEvents(snap({ connection: "connecting" }), snap({ connection: "live" }), "phone")).toEqual([]);
    expect(deriveRoomEvents(snap({ connection: "live" }), snap({ connection: "connecting" }), "phone")).toEqual([]);
    expect(deriveRoomEvents(snap({ connection: "offline" }), snap({ connection: "connecting" }), "phone")).toEqual([]);
    // `connectionLost` no sale del diff: lo emite la superficie tras 1500 ms seguidos sin conexión
    expect(deriveRoomEvents(snap({ connection: "live" }), snap({ connection: "offline" }), "phone")).toEqual([]);
    // al volver puede traer cambios acumulados: van todos y la cola decide
    expect(types(deriveRoomEvents(snap({ connection: "offline" }), snap({ state: state({ currentSlideId: "s2", revision: 2 }) }), "phone"))).toEqual(["connectionRestored", "slideChanged"]);
  });

  it("recargar a mitad de una ronda no la anuncia: si la ronda ya estaba en el estado anterior, que el reloj se asiente no es cheerStarted", () => {
    const running = state({ cheer: CHEER, revision: 2 });
    // primera instantánea con estado: la ronda ya corre, pero el reloj de servidor aún no se asentó (cheerRound null)
    const unsettled = snap({ state: running, cheerRound: null });
    expect(deriveRoomEvents(snap({ state: null }), unsettled, "phone")).toEqual([]);
    // el reloj se asienta: cheerRound pasa a 3 sin que el estado cambie → nada que anunciar, en ninguna superficie
    expect(deriveRoomEvents(unsettled, snap({ state: running, cheerRound: 3 }), "phone")).toEqual([]);
    expect(deriveRoomEvents(unsettled, snap({ state: running, cheerRound: 3 }), "projector")).toEqual([]);
    // una ronda nueva (otro id) sí se anuncia aunque la anterior siguiera en el estado
    const again = state({ cheer: { ...CHEER, id: 4 }, revision: 3 });
    expect(deriveRoomEvents(snap({ state: running, cheerRound: null }), snap({ state: again, cheerRound: 4 }), "phone")).toEqual([{ type: "cheerStarted" }]);
  });

  it("cheerRound null → id da cheerStarted; id → null con cheer aún en el estado y mismo slide da cheerEnded; si cambió el slide en el mismo diff, no", () => {
    const running = state({ cheer: CHEER, revision: 2 });
    expect(deriveRoomEvents(snap(), snap({ state: running, cheerRound: 3 }), "phone")).toEqual([{ type: "cheerStarted" }]);
    // otra ronda sin pasar por null también empieza
    expect(deriveRoomEvents(snap({ state: running, cheerRound: 3 }), snap({ state: { ...running, cheer: { ...CHEER, id: 4 } }, cheerRound: 4 }), "projector")).toEqual([{ type: "cheerStarted" }]);
    // terminó por tiempo o por `stopCheer`: la marca sigue en el estado
    expect(deriveRoomEvents(snap({ state: running, cheerRound: 3 }), snap({ state: running, cheerRound: null }), "phone")).toEqual([{ type: "cheerEnded" }]);
    // `clearCheer`: el medidor se quitó, no terminó
    expect(deriveRoomEvents(snap({ state: running, cheerRound: 3 }), snap({ state: state({ cheer: null, revision: 3 }), cheerRound: null }), "phone")).toEqual([]);
    // cambió el slide en el mismo diff (la navegación limpia la ronda, o llegó tarde): no se celebra
    const moved = state({ cheer: CHEER, currentSlideId: "s2", revision: 3 });
    expect(types(deriveRoomEvents(snap({ state: running, cheerRound: 3 }), snap({ state: moved, cheerRound: null }), "phone"))).toEqual(["slideChanged"]);
    // un documento anterior a la entrega no trae `cheer`
    const legacy = { ...BASE, cheer: undefined } as unknown as PublicState;
    expect(deriveRoomEvents(snap({ state: legacy, cheerRound: 3 }), snap({ state: legacy, cheerRound: null }), "phone")).toEqual([]);
  });

  it("slideChanged.geeky: en el proyector sale de state.slide.geeky pasado por toGeekyAction (id desconocido → null; slide de tabla → null); en el teléfono siempre null", () => {
    const next = (patch: Partial<PublicState>) => snap({ state: state({ currentSlideId: "s2", revision: 2, ...patch }) });
    const slide = (geeky: NonNullable<PublicState["slide"]>["geeky"]) => ({ ...BASE.slide!, geeky });
    const first = (surface: Surface, patch: Partial<PublicState>) => deriveRoomEvents(snap(), next(patch), surface)[0];

    expect(first("projector", { slide: slide({ action: "point", say: "Mira" }) })).toEqual({ type: "slideChanged", slideId: "s2", hint: true, geeky: { action: "point", say: "Mira" } });
    // sin frase no hay llave `say`
    expect(first("projector", { slide: slide({ action: "tech-deploy", say: null }) })).toEqual({ type: "slideChanged", slideId: "s2", hint: true, geeky: { action: "tech-deploy" } });
    // un id que este bundle no conoce (deck importado con uno más nuevo) se ignora
    const unknown = { action: "moonwalk", say: "Mira" } as unknown as NonNullable<PublicState["slide"]>["geeky"];
    expect(first("projector", { slide: slide(unknown) })).toMatchObject({ type: "slideChanged", geeky: null });
    expect(first("projector", { slide: slide({ action: "toString", say: null } as unknown as NonNullable<PublicState["slide"]>["geeky"]) })).toMatchObject({ geeky: null });
    // slide de tabla: manda la señal de la tabla
    expect(first("projector", { slide: slide({ action: "point", say: "Mira" }), scoreboard: SCOREBOARD })).toMatchObject({ type: "slideChanged", geeky: null });
    // sin el campo (documento anterior a la entrega) o sin slide
    expect(first("projector", { slide: { ...BASE.slide!, geeky: undefined } as unknown as PublicState["slide"] })).toMatchObject({ geeky: null });
    expect(first("projector", { slide: null })).toMatchObject({ geeky: null });

    // el teléfono no hace nada con `slide.geeky`
    expect(first("phone", { slide: slide({ action: "point", say: "Mira" }) })).toEqual({ type: "slideChanged", slideId: "s2", hint: true, geeky: null });
    expect(first("presenter", { slide: slide({ action: "point", say: "Mira" }) })).toMatchObject({ geeky: null });

    // `slideHasGeeky` sigue la misma regla: un id desconocido o un slide de tabla no cuentan
    const started = (patch: Partial<PublicState>) => deriveRoomEvents(snap({ state: LOBBY }), snap({ state: state({ revision: 2, ...patch }) }), "projector").at(-1);
    expect(started({ slide: slide({ action: "point", say: null }) })).toEqual({ type: "sessionStarted", slideHasGeeky: true });
    expect(started({ slide: slide(unknown) })).toEqual({ type: "sessionStarted", slideHasGeeky: false });
    expect(started({ slide: slide(null) })).toEqual({ type: "sessionStarted", slideHasGeeky: false });
  });

  it("slideChanged.hint: sin actividad, sin phone útil y sin tabla de puntos", () => {
    const hint = (patch: Partial<PublicState>) => {
      const event = deriveRoomEvents(snap(), snap({ state: state({ currentSlideId: "s2", revision: 2, ...patch }) }), "phone")[0];
      return event?.type === "slideChanged" ? event.hint : undefined;
    };
    const phone = (body: string | null, links: { label: string; url: string }[] = []) => ({ ...BASE.slide!, phone: { body, links } });
    expect(hint({})).toBe(true);
    expect(hint({ slide: null })).toBe(true);
    // con actividad hay algo que hacer
    expect(hint({ activityId: "q1", activityPhase: "open", activity: QUIZ })).toBe(false);
    expect(hint({ activityId: "q1", activityPhase: "closed", activity: QUIZ })).toBe(false);
    // contenido para el teléfono: texto o algún enlace https
    expect(hint({ slide: phone("Lee esto") })).toBe(false);
    expect(hint({ slide: phone(null, [{ label: "Sitio", url: "https://example.com" }]) })).toBe(false);
    // contenido vacío o inservible no cuenta
    expect(hint({ slide: phone(null) })).toBe(true);
    expect(hint({ slide: phone("   ") })).toBe(true);
    expect(hint({ slide: phone(null, [{ label: "Sitio", url: "http://example.com" }]) })).toBe(true);
    // la tabla de puntos se pinta en el teléfono: no manda a mirar la pantalla principal (M30)
    expect(hint({ scoreboard: SCOREBOARD })).toBe(false);
  });

  it("solo hay slideChanged si cambia currentSlideId", () => {
    expect(deriveRoomEvents(snap(), snap({ state: state({ revision: 2, timer: { endsAtMs: 9, totalSec: 60 } }) }), "phone")).toEqual([]);
    expect(types(deriveRoomEvents(snap(), snap({ state: state({ currentSlideId: "s2", revision: 2 }) }), "projector"))).toEqual(["slideChanged"]);
  });

  it("status → ended da sessionEnded", () => {
    const ended = state({ status: "ended", cheer: null, revision: 9 });
    for (const surface of ["phone", "projector"] as const) {
      expect(deriveRoomEvents(snap(), snap({ state: ended }), surface)).toEqual([{ type: "sessionEnded" }]);
      expect(deriveRoomEvents(snap({ state: LOBBY }), snap({ state: { ...LOBBY, status: "ended" } }), surface)).toEqual([{ type: "sessionEnded" }]);
    }
    // el final manda: lo demás que cambie en el mismo diff ya no se anuncia
    const busy = snap({ state: quizOpen({ cheer: CHEER }), ownOptionId: "o1", cheerRound: 3 });
    const closing = snap({ state: { ...quizPublished(), status: "ended", teams: TEAMS, currentSlideId: "s2" }, ownOptionId: "o1", teamId: "t1", cheerRound: null });
    expect(deriveRoomEvents(busy, closing, "phone")).toEqual([{ type: "sessionEnded" }]);
    // ya terminada: nada más
    expect(deriveRoomEvents(snap({ state: ended }), snap({ state: { ...ended, revision: 10, teams: TEAMS } }), "phone")).toEqual([]);
  });

  it("ningún evento lleva datos de una persona: solo las llaves previstas", () => {
    const allowed = new Set(["type", "slideHasGeeky", "slideId", "hint", "geeky", "activityId", "quizRatio", "correct", "hasPoints"]);
    const prev = snap({ state: quizOpen({ cheer: null }), ownOptionId: "o1", connection: "offline" });
    const next = snap({ state: { ...quizPublished(), currentSlideId: "s2", teams: TEAMS, scoreboard: SCOREBOARD, cheer: CHEER }, ownOptionId: "o1", teamId: "t1", cheerRound: 3 });
    const events = deriveRoomEvents(prev, next, "phone");
    expect(types(events)).toEqual(["connectionRestored", "slideChanged", "activityClosed", "resultsPublished", "quizVerdict", "teamsFormed", "ownTeamAssigned", "scoreboardShown", "cheerStarted"]);
    for (const event of events) {
      for (const key of Object.keys(event)) expect(allowed.has(key), key).toBe(true);
    }
    expect(JSON.stringify(events)).not.toContain("o1");
    expect(JSON.stringify(events)).not.toContain("t1");
  });
});
