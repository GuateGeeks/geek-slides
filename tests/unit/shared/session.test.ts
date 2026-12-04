import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import {
  applyCommand,
  buildPublicState,
  commandSchema,
  initialSessionState,
  isActivityOpen,
  neighborSlideId,
  orderSlides,
  type CheerState,
  type CommandResult,
  type EffectState,
  type Interaction,
  type SessionState,
  type Slide,
} from "../../../shared/src/index";

const demo = JSON.parse(readFileSync("examples/presentacion-demo.json", "utf8"));
const slides = demo.slides as Slide[];
const mc = slides[1]!.interaction as Interaction;
const t = 1_000;

function ok(r: CommandResult) {
  if (!r.ok) throw new Error(`${r.code}: ${r.message}`);
  return r.state;
}

describe("máquina de estados de sesión", () => {
  const s0 = initialSessionState(false, false);
  const start = applyCommand(s0, slides, { command: "start" }, t);

  test("inicio, navegación y reapertura", () => {
    expect(start).toMatchObject({ ok: true, state: { status: "live", currentSlideId: "slide-01", phase: "none", activityId: null, revision: 1 } });
    const s2 = ok(applyCommand(ok(start), slides, { command: "navigate", targetSlideId: "slide-02" }, t));
    expect(s2).toMatchObject({ h: 1, v: 0, activityId: "activity-02", phase: "open", openedAtMs: t, revision: 2, resultsVisible: false });
    const pub = applyCommand(s2, slides, { command: "publishResults" }, t);
    expect(pub).toMatchObject({ ok: true, recomputeResults: true, state: { resultsVisible: true } });
    const s3 = ok(applyCommand(ok(pub), slides, { command: "navigate", targetSlideId: "slide-03" }, t));
    expect(s3).toMatchObject({ activityId: "activity-03", phase: "open", resultsVisible: false });
    const back = ok(applyCommand(s3, slides, { command: "navigate", targetSlideId: "slide-02" }, t + 5));
    expect(back).toMatchObject({ activityId: "activity-02", phase: "open", openedAtMs: t + 5 });
    const closed = applyCommand(back, slides, { command: "closeActivity" }, t);
    expect(closed).toMatchObject({ ok: true, recomputeResults: false, state: { phase: "closed", currentSlideId: "slide-02" } });
  });

  test("rechazos", () => {
    const live = ok(start);
    expect(applyCommand(s0, slides, { command: "navigate", targetSlideId: "slide-02" }, t)).toMatchObject({ ok: false, code: "INVALID_ARGUMENT" });
    expect(applyCommand(live, slides, { command: "openActivity" }, t)).toMatchObject({ ok: false, code: "INVALID_ARGUMENT" });
    expect(applyCommand(live, slides, { command: "navigate", targetSlideId: "nope" }, t)).toMatchObject({ ok: false, code: "INVALID_ARGUMENT" });
    expect(applyCommand(live, slides, { command: "navigate", targetSlideId: "slide-01" }, t)).toMatchObject({ ok: false, code: "INVALID_ARGUMENT" });
    expect(applyCommand(live, slides, { command: "start" }, t)).toMatchObject({ ok: false, code: "INVALID_ARGUMENT" });
    const s2 = ok(applyCommand(live, slides, { command: "navigate", targetSlideId: "slide-02" }, t));
    expect(applyCommand(s2, slides, { command: "hideResults" }, t)).toMatchObject({ ok: false, code: "INVALID_ARGUMENT" });
    expect(applyCommand(s2, slides, { command: "refreshResults" }, t)).toMatchObject({ ok: false, code: "INVALID_ARGUMENT" });
    expect(applyCommand(s2, slides, { command: "openActivity" }, t)).toMatchObject({ ok: false, code: "INVALID_ARGUMENT" });
  });

  test("finalizar, liveResults y vecinos", () => {
    const s2 = ok(applyCommand(ok(start), slides, { command: "navigate", targetSlideId: "slide-02" }, t));
    const ended = ok(applyCommand(s2, slides, { command: "end" }, t));
    expect(ended).toMatchObject({ status: "ended", phase: "closed" });
    expect(applyCommand(ended, slides, { command: "start" }, t)).toMatchObject({ ok: false, code: "SESSION_ENDED" });
    expect(ok(applyCommand(s0, slides, { command: "setLiveResults", enabled: true }, t)).liveResults).toBe(true);
    expect(ok(applyCommand(ok(start), slides, { command: "end" }, t)).phase).toBe("none");
    expect(neighborSlideId(slides, "slide-02", "next")).toBe("slide-03");
    expect(neighborSlideId(slides, "slide-01", "prev")).toBeNull();
    expect(orderSlides([...slides].reverse()).map((s) => s.id)).toEqual(orderSlides(slides).map((s) => s.id));
  });

  test("initialSessionState y setAutoApprove", () => {
    expect(initialSessionState(false, true).autoApproveText).toBe(true);
    expect(initialSessionState(false, false).autoApproveText).toBe(false);
    const r = applyCommand(initialSessionState(false, false), slides, { command: "setAutoApprove", enabled: true }, t);
    expect(r).toMatchObject({ ok: true, recomputeResults: false, state: { autoApproveText: true, revision: 1 } });
    const live = ok(applyCommand(ok(start), slides, { command: "setAutoApprove", enabled: true }, t));
    expect(live).toMatchObject({ autoApproveText: true, revision: 2 });
    const ended = ok(applyCommand(ok(start), slides, { command: "end" }, t));
    expect(applyCommand(ended, slides, { command: "setAutoApprove", enabled: true }, t)).toMatchObject({ ok: false, code: "SESSION_ENDED" });
    expect(commandSchema.safeParse({ command: "setAutoApprove", enabled: "yes" }).success).toBe(false);
  });

  test("setLiveResults: encender conserva results; apagar con resultados visibles los recalcula", () => {
    const s2 = ok(applyCommand(ok(start), slides, { command: "navigate", targetSlideId: "slide-02" }, t));
    const pub = ok(applyCommand(s2, slides, { command: "publishResults" }, t));
    const on = applyCommand(pub, slides, { command: "setLiveResults", enabled: true }, t);
    expect(on).toMatchObject({ ok: true, recomputeResults: false });
    const off = applyCommand({ ...pub, liveResults: true }, slides, { command: "setLiveResults", enabled: false }, t);
    expect(off).toMatchObject({ ok: true, recomputeResults: true });
    const hiddenOff = applyCommand({ ...s2, liveResults: true }, slides, { command: "setLiveResults", enabled: false }, t);
    expect(hiddenOff).toMatchObject({ ok: true, recomputeResults: false });
  });

  test("isActivityOpen respeta el límite de tiempo", () => {
    const s2 = ok(applyCommand(ok(start), slides, { command: "navigate", targetSlideId: "slide-02" }, t));
    const mcTimed = { ...mc, timeLimitSeconds: 10 } as Interaction;
    expect(isActivityOpen({ ...s2, openedAtMs: 0 }, mcTimed, 9_999)).toBe(true);
    expect(isActivityOpen({ ...s2, openedAtMs: 0 }, mcTimed, 10_000)).toBe(false);
    expect(isActivityOpen({ ...s2, phase: "closed" }, mc, 0)).toBe(false);
  });

  test("estado público no filtra notas ni otros slides", () => {
    const s2 = ok(applyCommand(ok(start), slides, { command: "navigate", targetSlideId: "slide-02" }, t));
    const res = { type: "multiple-choice", respondents: 1, counts: { a: 1, b: 0, c: 0 } } as const;
    const ps = buildPublicState("s1", s2, slides, res, "2026-11-30T18:00:00Z");
    expect(ps.results).toBeNull();
    expect(ps).toMatchObject({ horizontalIndex: 1, verticalIndex: 0, activityPhase: "open", liveResults: false });
    expect(JSON.stringify(ps)).not.toContain("notes");
    expect(JSON.stringify(ps)).not.toContain("Comparte una idea");
    const shown = buildPublicState("s1", { ...s2, resultsVisible: true }, slides, res, "x");
    expect(shown.results).toEqual(res);
  });

  test("buildPublicState expone slide con valores por defecto", () => {
    const s2 = ok(applyCommand(ok(start), slides, { command: "navigate", targetSlideId: "slide-02" }, t));
    const bare = slides.map(({ phone: _p, layout: _l, kicker: _k, ...rest }) => rest as Slide);
    const plain = buildPublicState("s1", s2, bare, null, "x");
    expect(plain.slide).toEqual({ title: "Impacto", layout: "content", kicker: null, phone: null, geeky: null });
    const rich = slides.map((s) =>
      s.id === "slide-02" ? { ...s, layout: "section" as const, kicker: "Parte 1", phone: { body: "Hola" } } : s,
    );
    expect(buildPublicState("s1", s2, rich, null, "x").slide).toEqual({
      title: "Impacto",
      layout: "section",
      kicker: "Parte 1",
      phone: { body: "Hola", links: [] },
      geeky: null,
    });
    const links = [{ label: "Jugar", url: "https://a.com" }];
    const onlyLinks = slides.map((s) => (s.id === "slide-02" ? { ...s, phone: { links } } : s));
    expect(buildPublicState("s1", s2, onlyLinks, null, "x").slide?.phone).toEqual({ body: null, links });
  });

  test("slide es null en lobby", () => {
    expect(buildPublicState("s1", s0, slides, null, "x").slide).toBeNull();
  });

  test("startTimer fija fin y total, sube revisión", () => {
    const r = applyCommand(ok(start), slides, { command: "startTimer", seconds: 90 }, 1_000);
    expect(r).toMatchObject({ ok: true, recomputeResults: false, state: { timerEndsAtMs: 91_000, timerTotalSec: 90, revision: 2 } });
  });

  test("startTimer reemplaza uno en curso; stopTimer lo limpia; stopTimer sin cronómetro → INVALID_ARGUMENT", () => {
    const a = ok(applyCommand(ok(start), slides, { command: "startTimer", seconds: 90 }, 1_000));
    const b = ok(applyCommand(a, slides, { command: "startTimer", seconds: 30 }, 2_000));
    expect(b).toMatchObject({ timerEndsAtMs: 32_000, timerTotalSec: 30, revision: 3 });
    const c = ok(applyCommand(b, slides, { command: "stopTimer" }, 3_000));
    expect(c).toMatchObject({ timerEndsAtMs: null, timerTotalSec: null, revision: 4 });
    expect(applyCommand(c, slides, { command: "stopTimer" }, 3_000)).toMatchObject({ ok: false, code: "INVALID_ARGUMENT" });
  });

  test("start fija startedAtMs", () => {
    expect(s0.startedAtMs).toBeNull();
    expect(ok(applyCommand(s0, slides, { command: "start" }, 7_000)).startedAtMs).toBe(7_000);
  });

  test("navegar conserva un cronómetro en curso y limpia uno vencido", () => {
    const timed = { ...ok(start), timerEndsAtMs: 5_000, timerTotalSec: 60 };
    const kept = ok(applyCommand(timed, slides, { command: "navigate", targetSlideId: "slide-02" }, 4_000));
    expect(kept).toMatchObject({ timerEndsAtMs: 5_000, timerTotalSec: 60 });
    const cleared = ok(applyCommand(timed, slides, { command: "navigate", targetSlideId: "slide-02" }, 5_000));
    expect(cleared).toMatchObject({ timerEndsAtMs: null, timerTotalSec: null });
  });

  test("el cronómetro funciona en lobby y start lo limpia; en ended falla", () => {
    const lobby = ok(applyCommand(s0, slides, { command: "startTimer", seconds: 60 }, 1_000));
    expect(lobby).toMatchObject({ status: "lobby", timerEndsAtMs: 61_000, timerTotalSec: 60 });
    expect(ok(applyCommand(lobby, slides, { command: "stopTimer" }, 2_000)).timerEndsAtMs).toBeNull();
    // El cronómetro de la sala de espera («Empezamos en») no sigue en el primer slide.
    const live = ok(applyCommand(lobby, slides, { command: "start" }, 2_000));
    expect(live).toMatchObject({ status: "live", timerEndsAtMs: null, timerTotalSec: null });
    expect(buildPublicState("x", live, slides, null, "t").timer).toBeNull();
    const ended = ok(applyCommand(live, slides, { command: "end" }, 3_000));
    expect(applyCommand(ended, slides, { command: "startTimer", seconds: 60 }, 3_000)).toMatchObject({ ok: false, code: "SESSION_ENDED" });
    expect(applyCommand(ended, slides, { command: "stopTimer" }, 3_000)).toMatchObject({ ok: false, code: "SESSION_ENDED" });
  });

  test("publicState.timer y activityEndsAtMs", () => {
    const s2 = ok(applyCommand(ok(start), slides, { command: "navigate", targetSlideId: "slide-02" }, 1_000));
    const timedSlides = slides.map((s) =>
      s.id === "slide-02" ? { ...s, interaction: { ...(s.interaction as Interaction), timeLimitSeconds: 30 } as Interaction } : s,
    );
    expect(buildPublicState("s1", s2, timedSlides, null, "x")).toMatchObject({ timer: null, activityEndsAtMs: 31_000 });
    const closed = ok(applyCommand(s2, slides, { command: "closeActivity" }, 2_000));
    expect(buildPublicState("s1", closed, timedSlides, null, "x").activityEndsAtMs).toBeNull();
    expect(buildPublicState("s1", s2, slides, null, "x").activityEndsAtMs).toBeNull();
    const withTimer = ok(applyCommand(s2, slides, { command: "startTimer", seconds: 90 }, 1_000));
    expect(buildPublicState("s1", withTimer, slides, null, "x").timer).toEqual({ endsAtMs: 91_000, totalSec: 90 });
  });

  test("commandSchema valida startTimer", () => {
    expect(commandSchema.safeParse({ command: "startTimer", seconds: 5 }).success).toBe(true);
    expect(commandSchema.safeParse({ command: "startTimer", seconds: 7200 }).success).toBe(true);
    expect(commandSchema.safeParse({ command: "startTimer", seconds: 4 }).success).toBe(false);
    expect(commandSchema.safeParse({ command: "startTimer", seconds: 7201 }).success).toBe(false);
    expect(commandSchema.safeParse({ command: "startTimer", seconds: 1.5 }).success).toBe(false);
    expect(commandSchema.safeParse({ command: "stopTimer" }).success).toBe(true);
  });

  test("commandSchema", () => {
    expect(commandSchema.safeParse({ command: "navigate", targetSlideId: "slide-02" }).success).toBe(true);
    expect(commandSchema.safeParse({ command: "navigate", targetSlideId: "../x" }).success).toBe(false);
    expect(commandSchema.safeParse({ command: "start", extra: 1 }).success).toBe(false);
    expect(commandSchema.safeParse({ command: "setLiveResults", enabled: "yes" }).success).toBe(false);
    expect(commandSchema.safeParse({ command: "nope" }).success).toBe(false);
  });
});

describe("quiz en la máquina de estados", () => {
  const quizSlides = structuredClone(slides) as Slide[];
  quizSlides[1]!.interaction = {
    ...quizSlides[1]!.interaction!, type: "quiz", resultMode: "quiz",
    config: { options: [{ id: "a", label: "A" }, { id: "b", label: "B" }], correctOptionId: "b", points: 100 },
  } as Interaction;
  const live = ok(applyCommand(initialSessionState(false, false), quizSlides, { command: "start" }, t));
  const atQuiz = ok(applyCommand(live, quizSlides, { command: "navigate", targetSlideId: "slide-02" }, t));

  test("publicar resultados de un quiz lo cierra y recalcula", () => {
    const r = applyCommand(atQuiz, quizSlides, { command: "publishResults" }, t);
    expect(r).toMatchObject({ ok: true, recomputeResults: true, state: { resultsVisible: true, phase: "closed" } });
  });
  test("no se reabre con resultados visibles; tras ocultarlos sí", () => {
    const published = ok(applyCommand(atQuiz, quizSlides, { command: "publishResults" }, t));
    expect(applyCommand(published, quizSlides, { command: "openActivity" }, t)).toEqual({
      ok: false, code: "INVALID_ARGUMENT", message: "Oculta los resultados antes de reabrir el quiz",
    });
    const hidden = ok(applyCommand(published, quizSlides, { command: "hideResults" }, t));
    expect(hidden.phase).toBe("closed");
    expect(applyCommand(hidden, quizSlides, { command: "openActivity" }, t)).toMatchObject({ ok: true, state: { phase: "open" } });
  });
  test("otros tipos no se cierran al publicar", () => {
    const s2 = ok(applyCommand(live, slides, { command: "navigate", targetSlideId: "slide-02" }, t));
    expect(ok(applyCommand(s2, slides, { command: "publishResults" }, t)).phase).toBe("open");
  });
  test("publicar un quiz lo recuerda como revelado, sin duplicados; otros tipos no", () => {
    expect(initialSessionState(false, false).revealedActivityIds).toEqual([]);
    expect(atQuiz.revealedActivityIds).toEqual([]);
    const published = ok(applyCommand(atQuiz, quizSlides, { command: "publishResults" }, t));
    expect(published.revealedActivityIds).toEqual(["activity-02"]);
    const hidden = ok(applyCommand(published, quizSlides, { command: "hideResults" }, t));
    const again = ok(applyCommand(hidden, quizSlides, { command: "publishResults" }, t));
    expect(again.revealedActivityIds).toEqual(["activity-02"]);
    const s2 = ok(applyCommand(live, slides, { command: "navigate", targetSlideId: "slide-02" }, t));
    expect(ok(applyCommand(s2, slides, { command: "publishResults" }, t)).revealedActivityIds).toEqual([]);
  });
  test("volver a un quiz revelado entra cerrado y con resultados ocultos; openActivity explícito sigue posible", () => {
    const published = ok(applyCommand(atQuiz, quizSlides, { command: "publishResults" }, t));
    const away = ok(applyCommand(published, quizSlides, { command: "navigate", targetSlideId: "slide-03" }, t));
    const back = ok(applyCommand(away, quizSlides, { command: "navigate", targetSlideId: "slide-02" }, 2 * t));
    expect(back).toMatchObject({ activityId: "activity-02", phase: "closed", resultsVisible: false, openedAtMs: null });
    expect(isActivityOpen(back, quizSlides[1]!.interaction!, 2 * t)).toBe(false);
    expect(buildPublicState("x", back, quizSlides, null, "t")).toMatchObject({ activityPhase: "closed", activityEndsAtMs: null });
    expect(JSON.stringify(buildPublicState("x", back, quizSlides, null, "t"))).not.toContain("revealedActivityIds");
    expect(applyCommand(back, quizSlides, { command: "openActivity" }, 3 * t)).toMatchObject({ ok: true, state: { phase: "open" } });
  });
  test("un quiz sin revelar sigue abriéndose al volver", () => {
    const away = ok(applyCommand(atQuiz, quizSlides, { command: "navigate", targetSlideId: "slide-03" }, t));
    expect(ok(applyCommand(away, quizSlides, { command: "navigate", targetSlideId: "slide-02" }, t)).phase).toBe("open");
  });
});

describe("tabla de puntos en la máquina de estados", () => {
  const withBoard: Slide[] = [
    ...slides,
    { id: "slide-sb", h: 99, v: 0, title: "Puntos", content: { type: "markdown", body: "" }, interaction: null, scoreboard: true } as Slide,
  ];
  const live = ok(applyCommand(initialSessionState(false, false), withBoard, { command: "start" }, t));

  test("navegar a un slide scoreboard pide recalcular; refreshResults ahí también", () => {
    const nav = applyCommand(live, withBoard, { command: "navigate", targetSlideId: "slide-sb" }, t);
    expect(nav).toMatchObject({ ok: true, recomputeScoreboard: true, recomputeResults: false });
    const refresh = applyCommand(ok(nav), withBoard, { command: "refreshResults" }, t);
    expect(refresh).toMatchObject({ ok: true, recomputeScoreboard: true, recomputeResults: false });
    expect(applyCommand(ok(nav), withBoard, { command: "stopTimer" }, t)).toMatchObject({ ok: false });
    expect(applyCommand(ok(nav), withBoard, { command: "startTimer", seconds: 10 }, t)).toMatchObject({ ok: true, recomputeScoreboard: false });
  });

  test("fuera de un slide scoreboard no se recalcula y refreshResults sigue exigiendo resultados", () => {
    expect(applyCommand(live, withBoard, { command: "navigate", targetSlideId: "slide-02" }, t)).toMatchObject({ ok: true, recomputeScoreboard: false });
    expect(applyCommand(live, withBoard, { command: "refreshResults" }, t)).toMatchObject({ ok: false, code: "INVALID_ARGUMENT" });
  });

  test("setScoreboardNames: apagado por defecto; en lobby y en vivo; en el slide scoreboard pide recalcular", () => {
    const lobby = initialSessionState(false, false);
    expect(lobby.scoreboardNames).toBe(false);
    expect(applyCommand(lobby, withBoard, { command: "setScoreboardNames", enabled: true }, t)).toMatchObject({
      ok: true, recomputeScoreboard: false, state: { scoreboardNames: true, revision: 1 },
    });
    expect(applyCommand(live, withBoard, { command: "setScoreboardNames", enabled: true }, t)).toMatchObject({
      ok: true, recomputeScoreboard: false, recomputeResults: false, state: { scoreboardNames: true },
    });
    const atBoard = ok(applyCommand(live, withBoard, { command: "navigate", targetSlideId: "slide-sb" }, t));
    const on = applyCommand(atBoard, withBoard, { command: "setScoreboardNames", enabled: true }, t);
    expect(on).toMatchObject({ ok: true, recomputeScoreboard: true, state: { scoreboardNames: true } });
    expect(applyCommand(ok(on), withBoard, { command: "setScoreboardNames", enabled: false }, t)).toMatchObject({
      ok: true, recomputeScoreboard: true, state: { scoreboardNames: false },
    });
    const ended = ok(applyCommand(live, withBoard, { command: "end" }, t));
    expect(applyCommand(ended, withBoard, { command: "setScoreboardNames", enabled: true }, t)).toMatchObject({ ok: false, code: "SESSION_ENDED" });
    expect(JSON.stringify(buildPublicState("x", ok(on), withBoard, null, "t"))).not.toContain("scoreboardNames");
  });

  test("commandSchema valida setScoreboardNames", () => {
    expect(commandSchema.safeParse({ command: "setScoreboardNames", enabled: true }).success).toBe(true);
    expect(commandSchema.safeParse({ command: "setScoreboardNames" }).success).toBe(false);
    expect(commandSchema.safeParse({ command: "setScoreboardNames", enabled: "sí" }).success).toBe(false);
  });

  test("buildPublicState publica el scoreboard recibido (null por defecto)", () => {
    const sb = { individuals: [{ name: "Ana", points: 3 }], teams: null, maxPoints: 3 };
    expect(buildPublicState("x", live, withBoard, null, "t").scoreboard).toBeNull();
    expect(buildPublicState("x", live, withBoard, null, "t", { scoreboard: sb }).scoreboard).toEqual(sb);
  });
});

describe("reacciones, aplausómetro y celebrar en la máquina de estados", () => {
  const lobby = initialSessionState(false, false);
  const live = ok(applyCommand(lobby, slides, { command: "start" }, t));
  const r = live.revision;
  /** En `slide-02`, con su actividad abierta. */
  const atActivity = ok(applyCommand(live, slides, { command: "navigate", targetSlideId: "slide-02" }, t));
  const closed = ok(applyCommand(atActivity, slides, { command: "closeActivity" }, t));
  const noStarted = { ok: false, code: "INVALID_ARGUMENT", message: "La sesión no ha iniciado" };
  const noCheer = { ok: false, code: "INVALID_ARGUMENT", message: "No hay un aplausómetro en pantalla" };

  test("estado inicial: reacciones encendidas, sin aplausómetro ni efecto", () => {
    expect(initialSessionState(false, false)).toMatchObject({ reactionsEnabled: true, cheer: null, effect: null });
  });

  test("setReactions vale en lobby y en vivo; repetir el valor se acepta", () => {
    const off = applyCommand(lobby, slides, { command: "setReactions", enabled: false }, t);
    expect(off).toMatchObject({
      ok: true, recomputeResults: false, recomputeScoreboard: false, state: { status: "lobby", reactionsEnabled: false, revision: 1 },
    });
    const again = applyCommand(ok(off), slides, { command: "setReactions", enabled: false }, t);
    expect(again).toMatchObject({ ok: true, state: { reactionsEnabled: false, revision: 2 } });
    expect(ok(applyCommand(ok(again), slides, { command: "setReactions", enabled: true }, t))).toMatchObject({ reactionsEnabled: true, revision: 3 });
    expect(applyCommand(live, slides, { command: "setReactions", enabled: false }, t)).toMatchObject({
      ok: true, recomputeResults: false, recomputeScoreboard: false, state: { status: "live", reactionsEnabled: false, revision: r + 1 },
    });
    // Con actividad abierta también: el interruptor no depende de la fase.
    expect(ok(applyCommand(atActivity, slides, { command: "setReactions", enabled: false }, t)).reactionsEnabled).toBe(false);
    const ended = ok(applyCommand(live, slides, { command: "end" }, t));
    expect(applyCommand(ended, slides, { command: "setReactions", enabled: false }, t)).toMatchObject({ ok: false, code: "SESSION_ENDED" });
    expect(commandSchema.safeParse({ command: "setReactions", enabled: true }).success).toBe(true);
    expect(commandSchema.safeParse({ command: "setReactions" }).success).toBe(false);
    expect(commandSchema.safeParse({ command: "setReactions", enabled: "sí" }).success).toBe(false);
    expect(commandSchema.safeParse({ command: "setReactions", enabled: true, extra: 1 }).success).toBe(false);
  });

  test("startCheer fija id, fin y total; sustituye al anterior", () => {
    const first = applyCommand(live, slides, { command: "startCheer", seconds: 10 }, 5_000);
    expect(first).toMatchObject({ ok: true, recomputeResults: false, recomputeScoreboard: false, state: { revision: r + 1 } });
    expect(ok(first).cheer).toEqual({ id: r + 1, endsAtMs: 15_000, totalSec: 10 });
    const second = applyCommand(ok(first), slides, { command: "startCheer", seconds: 20 }, 6_000);
    expect(second).toMatchObject({ ok: true, recomputeResults: false, recomputeScoreboard: false, state: { revision: r + 2 } });
    expect(ok(second).cheer).toEqual({ id: r + 2, endsAtMs: 26_000, totalSec: 20 });
  });

  test("startCheer: 4 y 31 no pasan el esquema; 5, 30 sí; 10.5 no", () => {
    expect(commandSchema.safeParse({ command: "startCheer", seconds: 4 }).success).toBe(false);
    expect(commandSchema.safeParse({ command: "startCheer", seconds: 31 }).success).toBe(false);
    expect(commandSchema.safeParse({ command: "startCheer", seconds: 5 }).success).toBe(true);
    expect(commandSchema.safeParse({ command: "startCheer", seconds: 30 }).success).toBe(true);
    expect(commandSchema.safeParse({ command: "startCheer", seconds: 10.5 }).success).toBe(false);
    expect(commandSchema.safeParse({ command: "startCheer" }).success).toBe(false);
    expect(commandSchema.safeParse({ command: "startCheer", seconds: "10" }).success).toBe(false);
    expect(commandSchema.safeParse({ command: "startCheer", seconds: 10, extra: 1 }).success).toBe(false);
    for (const command of ["stopCheer", "clearCheer", "celebrate"]) {
      expect(commandSchema.safeParse({ command }).success).toBe(true);
      expect(commandSchema.safeParse({ command, extra: 1 }).success).toBe(false);
    }
  });

  test("startCheer en lobby → «La sesión no ha iniciado»; con actividad abierta → «Cierra la actividad antes de lanzar el aplausómetro»; con actividad cerrada pasa", () => {
    expect(applyCommand(lobby, slides, { command: "startCheer", seconds: 10 }, t)).toEqual(noStarted);
    expect(atActivity.phase).toBe("open");
    expect(applyCommand(atActivity, slides, { command: "startCheer", seconds: 10 }, t)).toEqual({
      ok: false, code: "INVALID_ARGUMENT", message: "Cierra la actividad antes de lanzar el aplausómetro",
    });
    expect(closed.phase).toBe("closed");
    expect(ok(applyCommand(closed, slides, { command: "startCheer", seconds: 10 }, 5_000)).cheer).toEqual({
      id: closed.revision + 1, endsAtMs: 15_000, totalSec: 10,
    });
  });

  test("stopCheer en curso deja endsAtMs = now y conserva id y totalSec", () => {
    const running = ok(applyCommand(live, slides, { command: "startCheer", seconds: 10 }, 5_000));
    const stopped = applyCommand(running, slides, { command: "stopCheer" }, 8_000);
    expect(stopped).toMatchObject({ ok: true, recomputeResults: false, recomputeScoreboard: false, state: { revision: r + 2 } });
    expect(ok(stopped).cheer).toEqual({ id: r + 1, endsAtMs: 8_000, totalSec: 10 });
  });

  test("stopCheer sobre uno vencido se acepta sin cambio de cheer y sube la revisión", () => {
    const running = ok(applyCommand(live, slides, { command: "startCheer", seconds: 10 }, 5_000));
    for (const now of [15_000, 60_000]) {
      const late = applyCommand(running, slides, { command: "stopCheer" }, now);
      expect(late).toMatchObject({ ok: true, recomputeResults: false, recomputeScoreboard: false, state: { revision: r + 2 } });
      expect(ok(late).cheer).toEqual({ id: r + 1, endsAtMs: 15_000, totalSec: 10 });
    }
    // Detenerlo dos veces: la segunda ya lo encuentra vencido.
    const stopped = ok(applyCommand(running, slides, { command: "stopCheer" }, 8_000));
    expect(ok(applyCommand(stopped, slides, { command: "stopCheer" }, 9_000)).cheer).toEqual({ id: r + 1, endsAtMs: 8_000, totalSec: 10 });
  });

  test("stopCheer y clearCheer sin aplausómetro → «No hay un aplausómetro en pantalla»; en lobby → «La sesión no ha iniciado»", () => {
    expect(applyCommand(live, slides, { command: "stopCheer" }, t)).toEqual(noCheer);
    expect(applyCommand(live, slides, { command: "clearCheer" }, t)).toEqual(noCheer);
    expect(applyCommand(lobby, slides, { command: "stopCheer" }, t)).toEqual(noStarted);
    expect(applyCommand(lobby, slides, { command: "clearCheer" }, t)).toEqual(noStarted);
    // En la sala de espera se responde antes de mirar `cheer`.
    const odd: SessionState = { ...lobby, cheer: { id: 1, endsAtMs: 99_000, totalSec: 10 } };
    expect(applyCommand(odd, slides, { command: "stopCheer" }, t)).toEqual(noStarted);
    expect(applyCommand(odd, slides, { command: "clearCheer" }, t)).toEqual(noStarted);
  });

  test("clearCheer lo quita", () => {
    const running = ok(applyCommand(live, slides, { command: "startCheer", seconds: 10 }, 5_000));
    const cleared = applyCommand(running, slides, { command: "clearCheer" }, 6_000);
    expect(cleared).toMatchObject({ ok: true, recomputeResults: false, recomputeScoreboard: false, state: { cheer: null, revision: r + 2 } });
    // También uno ya vencido, que sigue en pantalla con su pico.
    expect(ok(applyCommand(running, slides, { command: "clearCheer" }, 60_000)).cheer).toBeNull();
    expect(applyCommand(ok(cleared), slides, { command: "clearCheer" }, 7_000)).toEqual(noCheer);
  });

  test("navigate, openActivity y end ponen cheer en null", () => {
    const running = ok(applyCommand(live, slides, { command: "startCheer", seconds: 30 }, 5_000));
    expect(ok(applyCommand(running, slides, { command: "navigate", targetSlideId: "slide-02" }, 6_000)).cheer).toBeNull();
    expect(ok(applyCommand(running, slides, { command: "end" }, 6_000)).cheer).toBeNull();
    const withCheer = ok(applyCommand(closed, slides, { command: "startCheer", seconds: 30 }, 5_000));
    expect(withCheer.cheer).not.toBeNull();
    expect(ok(applyCommand(withCheer, slides, { command: "openActivity" }, 6_000))).toMatchObject({ phase: "open", cheer: null });
    // `start` pasa por `enterSlide`: tampoco arrastra uno que el documento trajera de antes.
    const odd: SessionState = { ...lobby, cheer: { id: 1, endsAtMs: 99_000, totalSec: 10 } };
    expect(ok(applyCommand(odd, slides, { command: "start" }, t)).cheer).toBeNull();
    // Los demás comandos lo conservan.
    const kept = ok(applyCommand(withCheer, slides, { command: "publishResults" }, 6_000));
    expect(kept.cheer).toEqual(withCheer.cheer);
    expect(ok(applyCommand(running, slides, { command: "startTimer", seconds: 60 }, 6_000)).cheer).toEqual(running.cheer);
  });

  test("celebrate: effect { id: revision + 1, kind: \"confetti\", atMs: now }; dos seguidos dan ids crecientes; en lobby falla", () => {
    const first = applyCommand(live, slides, { command: "celebrate" }, 5_000);
    expect(first).toMatchObject({ ok: true, recomputeResults: false, recomputeScoreboard: false, state: { revision: r + 1 } });
    expect(ok(first).effect).toEqual({ id: r + 1, kind: "confetti", atMs: 5_000 });
    const second = ok(applyCommand(ok(first), slides, { command: "celebrate" }, 5_400));
    expect(second.effect).toEqual({ id: r + 2, kind: "confetti", atMs: 5_400 });
    expect(second.effect!.id).toBeGreaterThan(ok(first).effect!.id);
    expect(applyCommand(lobby, slides, { command: "celebrate" }, t)).toEqual(noStarted);
    // Cualquier fase del vivo: con la actividad abierta también.
    expect(ok(applyCommand(atActivity, slides, { command: "celebrate" }, 5_000)).effect).toEqual({
      id: atActivity.revision + 1, kind: "confetti", atMs: 5_000,
    });
    const ended = ok(applyCommand(live, slides, { command: "end" }, t));
    expect(applyCommand(ended, slides, { command: "celebrate" }, t)).toMatchObject({ ok: false, code: "SESSION_ENDED" });
  });

  test("effect sobrevive a navigate, openActivity y end", () => {
    const effect: EffectState = { id: r + 1, kind: "confetti", atMs: 5_000 };
    const celebrated = ok(applyCommand(live, slides, { command: "celebrate" }, 5_000));
    expect(ok(applyCommand(celebrated, slides, { command: "navigate", targetSlideId: "slide-02" }, 5_100)).effect).toEqual(effect);
    expect(ok(applyCommand(celebrated, slides, { command: "end" }, 5_100)).effect).toEqual(effect);
    const closedWithEffect = ok(applyCommand(closed, slides, { command: "celebrate" }, 5_000));
    const reopened = ok(applyCommand(closedWithEffect, slides, { command: "openActivity" }, 5_100));
    expect(reopened).toMatchObject({ phase: "open", effect: { id: closed.revision + 1, kind: "confetti", atMs: 5_000 } });
    // Ni el aplausómetro ni su limpieza lo tocan.
    const cheered = ok(applyCommand(celebrated, slides, { command: "startCheer", seconds: 10 }, 5_200));
    expect(ok(applyCommand(cheered, slides, { command: "clearCheer" }, 5_300)).effect).toEqual(effect);
  });

  test("buildPublicState copia reactionsEnabled, cheer y effect", () => {
    expect(buildPublicState("s1", lobby, slides, null, "x")).toMatchObject({ reactionsEnabled: true, cheer: null, effect: null });
    const cheer: CheerState = { id: 7, endsAtMs: 15_000, totalSec: 10 };
    const effect: EffectState = { id: 6, kind: "confetti", atMs: 4_000 };
    const ps = buildPublicState("s1", { ...live, reactionsEnabled: false, cheer, effect }, slides, null, "x");
    expect(ps.reactionsEnabled).toBe(false);
    expect(ps.cheer).toEqual(cheer);
    expect(ps.effect).toEqual(effect);
    // Nunca `undefined`: Firestore no lo guarda.
    for (const key of ["reactionsEnabled", "cheer", "effect"] as const) {
      expect(buildPublicState("s1", live, slides, null, "x")[key]).not.toBeUndefined();
    }
  });

  test("slide.geeky: null sin campo; { action, say: null } solo con acción; { action, say } con frase", () => {
    const slide = (geeky?: Slide["geeky"]): Slide[] => [
      { id: "uno", h: 0, v: 0, title: "Uno", content: { type: "markdown", body: "" }, interaction: null, ...(geeky ? { geeky } : {}) },
    ];
    const at = (deck: Slide[]) => buildPublicState("s1", ok(applyCommand(lobby, deck, { command: "start" }, t)), deck, null, "x").slide;
    expect(at(slide())).toEqual({ title: "Uno", layout: "content", kicker: null, phone: null, geeky: null });
    expect(at(slide({ action: "greet" }))!.geeky).toEqual({ action: "greet", say: null });
    expect(at(slide({ action: "tech-deploy", say: "¡A producción!" }))!.geeky).toEqual({ action: "tech-deploy", say: "¡A producción!" });
    // En un slide con actividad viaja igual.
    const withActivity = slides.map((s) => (s.id === "slide-02" ? { ...s, geeky: { action: "thinking" as const } } : s));
    expect(buildPublicState("s1", atActivity, withActivity, null, "x").slide!.geeky).toEqual({ action: "thinking", say: null });
    expect(buildPublicState("s1", lobby, withActivity, null, "x").slide).toBeNull();
  });
});
