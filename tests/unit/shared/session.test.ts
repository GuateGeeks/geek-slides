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
  type CommandResult,
  type Interaction,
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
    expect(plain.slide).toEqual({ title: "Impacto", layout: "content", kicker: null, phone: null });
    const rich = slides.map((s) =>
      s.id === "slide-02" ? { ...s, layout: "section" as const, kicker: "Parte 1", phone: { body: "Hola" } } : s,
    );
    expect(buildPublicState("s1", s2, rich, null, "x").slide).toEqual({
      title: "Impacto",
      layout: "section",
      kicker: "Parte 1",
      phone: { body: "Hola", links: [] },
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
