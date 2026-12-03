import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import {
  aggregate,
  isModerated,
  MODERATED_TYPES,
  moderationText,
  nextModeration,
  publicTextId,
  sameResponse,
  SUPPORTED_RESPONSE_TYPES,
  toPublicActivity,
  validateResponse,
  type ActivityResults,
  type Interaction,
  type InteractionContext,
  type Moderation,
  type ResponseRecord,
  type ResponseValue,
} from "../../../shared/src/index";

const demo = JSON.parse(readFileSync("examples/presentacion-demo.json", "utf8"));
const mc = demo.slides[1].interaction as Interaction & { type: "multiple-choice" };
const ft = demo.slides[2].interaction as Interaction;
const sc = demo.slides[3].interaction as Interaction;
const mcMulti = { ...mc, config: { ...mc.config, multiple: true, minSelections: 1, maxSelections: 2 } } as Interaction;

describe("validateResponse", () => {
  test("opción múltiple", () => {
    expect(validateResponse(mc, { optionIds: ["a"] })).toEqual({ ok: true, value: { optionIds: ["a"] } });
    expect(validateResponse(mc, { optionIds: ["z"] }).ok).toBe(false);
    expect(validateResponse(mc, { optionIds: [] }).ok).toBe(false);
    expect(validateResponse(mc, { optionIds: ["a", "b"] }).ok).toBe(false);
    expect(validateResponse(mcMulti, { optionIds: ["b", "a"] })).toEqual({ ok: true, value: { optionIds: ["a", "b"] } });
    expect(validateResponse(mcMulti, { optionIds: ["a", "a"] }).ok).toBe(false);
    expect(validateResponse(mc, { optionIds: ["a"], extra: 1 }).ok).toBe(false);
  });
  test("texto libre", () => {
    expect(validateResponse(ft, { text: "  hola  " })).toEqual({ ok: true, value: { text: "hola" } });
    expect(validateResponse(ft, { text: "   " }).ok).toBe(false);
    expect(validateResponse(ft, { text: "x".repeat(501) }).ok).toBe(false);
  });
  test("escala", () => {
    expect(validateResponse(sc, { value: 3 }).ok).toBe(true);
    for (const v of [0, 6, 2.5, NaN, Infinity, "3"]) expect(validateResponse(sc, { value: v }).ok).toBe(false);
  });
  test("tipo desconocido", () => {
    const r = validateResponse({ ...mc, type: "drawing" } as unknown as Interaction, {});
    expect(r).toEqual({ ok: false, issues: ["tipo de actividad desconocido"] });
  });
});

test("sameResponse", () => {
  expect(sameResponse({ optionIds: ["a", "b"] }, { optionIds: ["a", "b"] })).toBe(true);
  expect(sameResponse({ optionIds: ["a"] }, { optionIds: ["b"] })).toBe(false);
  expect(sameResponse({ text: "x" }, { text: "x" })).toBe(true);
  expect(sameResponse({ value: 1 }, { value: 2 })).toBe(false);
});

const rec = (id: string, value: ResponseValue, moderation: Moderation | null, t: number): ResponseRecord => ({
  id, value, moderation, updatedAtMs: t,
});
const mcRecs = (...vs: { optionIds: string[] }[]) => vs.map((v, i) => rec(`a__${i}`, v, null, i));
const scRecs = (...vs: number[]) => vs.map((value, i) => rec(`s__${i}`, { value }, null, i));

describe("aggregate", () => {
  test("opción múltiple", () => {
    expect(aggregate(mc, mcRecs({ optionIds: ["a"] }, { optionIds: ["a"] }, { optionIds: ["c"] }))).toEqual({
      type: "multiple-choice", respondents: 3, counts: { a: 2, b: 0, c: 1 },
    });
    const r = aggregate(mcMulti, mcRecs({ optionIds: ["a", "b"] }, { optionIds: ["a"] }));
    expect(r.type === "multiple-choice" && r.counts).toEqual({ a: 2, b: 1, c: 0 });
    expect(aggregate(mc, [rec("a__1", { optionIds: ["a"] }, null, 1)])).toMatchObject({ counts: { a: 1, b: 0, c: 0 } });
  });
  test("escala", () => {
    expect(aggregate(sc, scRecs(1, 5, 3))).toEqual({
      type: "scale", respondents: 3, distribution: { "1": 1, "2": 0, "3": 1, "4": 0, "5": 1 }, mean: 3,
    });
    const empty = aggregate(sc, []);
    expect(empty.type === "scale" && empty.mean).toBeNull();
    const r = aggregate(sc, scRecs(1, 1, 2));
    expect(r.type === "scale" && r.mean).toBe(1.33);
  });
  test("escala: baseline con los registros de referencia (mismas claves que la distribución)", () => {
    const r = aggregate(sc, scRecs(4, 5), { baseline: scRecs(2, 3, 3) });
    expect(r).toEqual({
      type: "scale", respondents: 2, distribution: { "1": 0, "2": 0, "3": 0, "4": 1, "5": 1 }, mean: 4.5,
      baseline: { respondents: 3, distribution: { "1": 0, "2": 1, "3": 2, "4": 0, "5": 0 }, mean: 2.67 },
    });
    const empty = aggregate(sc, scRecs(4), { baseline: [] });
    expect(empty.type === "scale" && empty.baseline).toEqual({ respondents: 0, distribution: { "1": 0, "2": 0, "3": 0, "4": 0, "5": 0 }, mean: null });
  });
  test("escala sin ctx.baseline no trae el campo baseline", () => {
    expect("baseline" in aggregate(sc, scRecs(1))).toBe(false);
    expect("baseline" in aggregate(sc, scRecs(1), { teams: [] })).toBe(false);
  });
  test("texto libre: solo aprobados, recientes primero, sin UID ni alias", () => {
    const out = aggregate(ft, [
      rec("activity-03__u1", { text: "a" }, "approved", 10),
      rec("activity-03__u2", { text: "b" }, "pending", 30),
      rec("activity-03__u3", { text: "c" }, "hidden", 40),
      rec("activity-03__u4", { text: "d" }, "approved", 20),
    ]);
    expect(out).toEqual({
      type: "free-text", respondents: 4, approvedCount: 2,
      items: [{ id: publicTextId("activity-03__u4"), text: "d" }, { id: publicTextId("activity-03__u1"), text: "a" }],
    });
    expect(JSON.stringify(out)).not.toMatch(/u1|u4|"b"|"c"/);
  });
  test("texto libre: tope de 30 y empate por id ascendente", () => {
    const many = Array.from({ length: 35 }, (_, i) => rec(`activity-03__u${i}`, { text: `t${i}` }, "approved", i));
    const big = aggregate(ft, many) as Extract<ActivityResults, { type: "free-text" }>;
    expect(big.items).toHaveLength(30);
    expect(big.items[0]?.text).toBe("t34");
    expect(big.approvedCount).toBe(35);
    const tie = aggregate(ft, [
      rec("x__b", { text: "B" }, "approved", 5),
      rec("x__a", { text: "A" }, "approved", 5),
    ]) as Extract<ActivityResults, { type: "free-text" }>;
    expect(tie.items.map((i) => i.text)).toEqual(["A", "B"]);
  });
});

test("publicTextId", () => {
  expect(publicTextId("x__abc")).toMatch(/^[0-9a-f]{16}$/);
  expect(publicTextId("x__abc")).toBe(publicTextId("x__abc"));
  expect(publicTextId("x__abc")).not.toBe(publicTextId("x__abd"));
});

test("nextModeration", () => {
  expect(nextModeration(null, false, true)).toBe("pending");
  expect(nextModeration(null, true, true)).toBe("approved");
  expect(nextModeration("approved", false, true)).toBe("pending");
  expect(nextModeration("approved", false, false)).toBe("approved");
  expect(nextModeration("hidden", true, true)).toBe("hidden");
  expect(nextModeration("pending", true, false)).toBe("pending");
  expect(nextModeration("pending", true, true)).toBe("approved");
  expect(nextModeration("approved", true, true)).toBe("approved");
  expect(nextModeration("pending", false, true)).toBe("pending");
});

test("toPublicActivity", () => {
  expect(Object.keys(toPublicActivity(mc)).sort()).toEqual(
    ["allowUpdate", "config", "id", "prompt", "resultMode", "revealPolicy", "timeLimitSeconds", "type"]);
  expect(SUPPORTED_RESPONSE_TYPES).toEqual(["multiple-choice", "free-text", "scale", "word-cloud", "quiz", "pin", "team-vote", "team-link"]);
});

test("isModerated y moderationText", () => {
  expect(MODERATED_TYPES).toEqual(["free-text", "word-cloud", "team-link"]);
  expect(isModerated("team-link")).toBe(true);
  expect(isModerated("team-vote")).toBe(false);
  expect(moderationText({ url: "https://a.co/x", note: "" })).toBe("https://a.co/x");
  expect(moderationText({ url: "https://a.co/x", note: "nota" })).toBe("https://a.co/x — nota");
  expect(isModerated("word-cloud")).toBe(true);
  expect(moderationText({ words: ["a", "b c"] })).toBe("a, b c");
  expect(isModerated("free-text")).toBe(true);
  expect(isModerated("scale")).toBe(false);
  expect(isModerated("multiple-choice")).toBe(false);
  expect(isModerated("desconocido")).toBe(false);
  expect(moderationText({ text: "hola" })).toBe("hola");
  expect(moderationText({ value: 3 })).toBeNull();
  expect(moderationText({ optionIds: ["a"] })).toBeNull();
});

test("aggregate y validateResponse aceptan contexto sin cambiar resultados existentes", () => {
  const team = { id: "t1", name: "Equipo 1", mission: "m" };
  const ctxs: InteractionContext[] = [
    {},
    { teams: [team], teamId: "t1" }, // `baseline` sí cambia la escala: ver «escala: baseline…»
  ];
  const withTeam = (rs: ResponseRecord[]) => rs.map((r) => ({ ...r, teamId: "t1" }));
  const cases: [Interaction, unknown[], ResponseRecord[]][] = [
    [mc, [{ optionIds: ["a"] }, { optionIds: ["z"] }], mcRecs({ optionIds: ["a"] }, { optionIds: ["c"] })],
    [ft, [{ text: " hola " }, { text: "  " }], [rec("x__1", { text: "a" }, "approved", 1), rec("x__2", { text: "b" }, "pending", 2)]],
    [sc, [{ value: 3 }, { value: 2.5 }], scRecs(1, 5, 3)],
  ];
  for (const [it, values, recs] of cases) {
    for (const ctx of ctxs) {
      for (const v of values) expect(validateResponse(it, v, ctx)).toEqual(validateResponse(it, v));
      expect(aggregate(it, recs, ctx)).toEqual(aggregate(it, recs));
      expect(aggregate(it, withTeam(recs), ctx)).toEqual(aggregate(it, recs));
    }
  }
});

describe("word-cloud", () => {
  const wc = {
    id: "wc1", type: "word-cloud", prompt: "p", revealPolicy: "presenter-controlled", allowUpdate: false, timeLimitSeconds: null,
    config: { maxWords: 3, maxWordLength: 20 }, resultMode: "word-cloud",
  } as Interaction;
  const rec = (id: string, words: string[], moderation: Moderation | null = "approved"): ResponseRecord =>
    ({ id, value: { words }, moderation, updatedAtMs: 1 });

  test("normaliza: recorta, colapsa, descarta vacías y duplicadas", () => {
    expect(validateResponse(wc, { words: ["  Ágil ", "agil", "", "muy   útil"] })).toEqual({ ok: true, value: { words: ["Ágil", "muy útil"] } });
  });
  test("rechaza sin palabras, más de maxWords, palabras largas y claves extra", () => {
    expect(validateResponse(wc, { words: [] }).ok).toBe(false);
    expect(validateResponse(wc, { words: [" ", ""] }).ok).toBe(false);
    expect(validateResponse(wc, { words: ["a", "b", "c", "d"] }).ok).toBe(false);
    expect(validateResponse(wc, { words: ["a".repeat(21)] }).ok).toBe(false);
    expect(validateResponse(wc, { words: ["a".repeat(20)] }).ok).toBe(true);
    expect(validateResponse(wc, { words: ["a"], x: 1 }).ok).toBe(false);
    expect(validateResponse(wc, { text: "a" }).ok).toBe(false);
  });
  test("agrega solo aprobadas, por respuesta y con la forma más frecuente", () => {
    const r = aggregate(wc, [
      rec("1", ["IA", "ia", "Ia"]), rec("2", ["ia", "futuro"]), rec("3", ["miedo"], "pending"), rec("4", ["miedo"], "hidden"), rec("5", ["x"], null),
    ]);
    expect(r).toEqual({
      type: "word-cloud", respondents: 5, approvedCount: 2,
      words: [{ text: "ia", count: 2 }, { text: "futuro", count: 1 }],
    });
  });
  test("forma más frecuente: gana la más repetida; en empate, la primera en orden es", () => {
    const r = aggregate(wc, [rec("1", ["Árbol"]), rec("2", ["arbol"]), rec("3", ["arbol"]), rec("4", ["Zeta"]), rec("5", ["zeta"])]);
    expect(r).toMatchObject({ words: [{ text: "arbol", count: 3 }, { text: "zeta", count: 2 }] });
  });
  test("orden: count descendente y empate por localeCompare es", () => {
    const r = aggregate(wc, [rec("1", ["zorro", "ñandú", "árbol"])]);
    expect((r as { words: { text: string }[] }).words.map((w) => w.text)).toEqual(["árbol", "ñandú", "zorro"]);
  });
  test("limita a 60 palabras", () => {
    const words = Array.from({ length: 70 }, (_, i) => `p${String(i).padStart(2, "0")}`);
    const many = words.map((w, i) => rec(String(i), [w]));
    const r = aggregate(wc, many) as { words: unknown[] };
    expect(r.words).toHaveLength(60);
  });
  test("emojis y HTML son texto", () => {
    expect(validateResponse(wc, { words: ["🤖", "<b>x</b>"] })).toEqual({ ok: true, value: { words: ["🤖", "<b>x</b>"] } });
    expect(aggregate(wc, [rec("1", ["<b>x</b>"])])).toMatchObject({ words: [{ text: "<b>x</b>", count: 1 }] });
  });
  test("sameResponse y SUPPORTED_RESPONSE_TYPES", () => {
    expect(SUPPORTED_RESPONSE_TYPES).toContain("word-cloud");
    expect(sameResponse({ words: ["a", "b"] }, { words: ["a", "b"] })).toBe(true);
    expect(sameResponse({ words: ["a", "b"] }, { words: ["b", "a"] })).toBe(false);
    expect(sameResponse({ words: ["a"] }, { words: ["a", "b"] })).toBe(false);
  });
});

describe("quiz", () => {
  const quiz = {
    id: "qz1", type: "quiz", prompt: "¿Capital?", revealPolicy: "presenter-controlled", allowUpdate: false, timeLimitSeconds: null,
    config: { options: [{ id: "a", label: "A" }, { id: "b", label: "B" }, { id: "c", label: "C" }], correctOptionId: "b", points: 100 },
    resultMode: "quiz",
  } as Interaction;
  const rec = (id: string, optionId: string): ResponseRecord => ({ id, value: { optionIds: [optionId] }, moderation: null, updatedAtMs: 1 });

  test("valida exactamente una opción existente", () => {
    expect(validateResponse(quiz, { optionIds: [] }).ok).toBe(false);
    expect(validateResponse(quiz, { optionIds: ["a", "b"] }).ok).toBe(false);
    expect(validateResponse(quiz, { optionIds: ["zz"] }).ok).toBe(false);
    expect(validateResponse(quiz, { optionIds: ["b"], x: 1 }).ok).toBe(false);
    expect(validateResponse(quiz, { optionIds: ["b"] })).toEqual({ ok: true, value: { optionIds: ["b"] } });
  });
  test("agrega conteos, correcta y aciertos", () => {
    expect(aggregate(quiz, [rec("1", "b"), rec("2", "b"), rec("3", "a")])).toEqual({
      type: "quiz", respondents: 3, counts: { a: 1, b: 2, c: 0 }, correctOptionId: "b", correctCount: 2,
    });
  });
  test("toPublicActivity no revela la correcta", () => {
    const pub = toPublicActivity(quiz);
    expect(JSON.stringify(pub)).not.toContain("correctOptionId");
    expect(pub.config).toEqual({ options: (quiz.config as { options: unknown }).options, points: 100 });
    expect(JSON.stringify(quiz)).toContain("correctOptionId");
  });
  test("sameResponse y SUPPORTED_RESPONSE_TYPES", () => {
    expect(SUPPORTED_RESPONSE_TYPES).toContain("quiz");
    expect(sameResponse({ optionIds: ["a"] }, { optionIds: ["a"] })).toBe(true);
  });
});

describe("pin", () => {
  const pin = {
    id: "p1", type: "pin", prompt: "¿Dónde estás?", revealPolicy: "presenter-controlled", allowUpdate: true, timeLimitSeconds: null,
    config: { xMinLabel: "Poco", xMaxLabel: "Mucho", yMinLabel: "Fácil", yMaxLabel: "Difícil", imageUrl: null },
    resultMode: "scatter",
  } as Interaction;
  const prec = (id: string, x: number, y: number, updatedAtMs: number): ResponseRecord =>
    ({ id, value: { x, y }, moderation: null, updatedAtMs });

  test("valida rango y redondea a 3 decimales", () => {
    expect(validateResponse(pin, { x: 0.12345, y: 1 })).toEqual({ ok: true, value: { x: 0.123, y: 1 } });
    expect(validateResponse(pin, { x: 0, y: 0 })).toEqual({ ok: true, value: { x: 0, y: 0 } });
    for (const bad of [{ x: -0.1, y: 1 }, { x: 0.5, y: 1.2 }, { x: NaN, y: 0.5 }, { x: 0.5, y: Infinity },
      { x: "0.5", y: 0.5 }, { x: 0.5 }, { x: 0.5, y: 0.5, z: 1 }, null]) {
      expect(validateResponse(pin, bad).ok).toBe(false);
    }
  });
  test("agrega puntos en orden de updatedAtMs y cuenta todos los participantes", () => {
    expect(aggregate(pin, [prec("b", 0.2, 0.2, 20), prec("a", 0.1, 0.1, 10)])).toEqual({
      type: "pin", respondents: 2, points: [{ x: 0.1, y: 0.1 }, { x: 0.2, y: 0.2 }],
    });
  });
  test("agrega puntos (máx. 300, los más recientes)", () => {
    const records = Array.from({ length: 350 }, (_, i) => prec(`r${i}`, 0.5, i / 1000, 1000 - i));
    const r = aggregate(pin, records) as Extract<ActivityResults, { type: "pin" }>;
    expect(r.respondents).toBe(350);
    expect(r.points).toHaveLength(300);
    // updatedAtMs 1000-i: los más recientes son i = 0..299; en orden ascendente empiezan por i = 299.
    expect(r.points[0]).toEqual({ x: 0.5, y: 0.299 });
    expect(r.points[299]).toEqual({ x: 0.5, y: 0 });
  });
  test("sameResponse compara ambos números y el pin no se modera", () => {
    expect(sameResponse({ x: 0.5, y: 0.5 }, { x: 0.5, y: 0.5 })).toBe(true);
    expect(sameResponse({ x: 0.5, y: 0.5 }, { x: 0.5, y: 0.6 })).toBe(false);
    expect(isModerated("pin")).toBe(false);
    expect(SUPPORTED_RESPONSE_TYPES).toContain("pin");
  });
  test("toPublicActivity conserva la configuración completa", () => {
    expect(toPublicActivity(pin).config).toEqual(pin.config);
  });
});

describe("team-vote y team-link", () => {
  const teams = [1, 2, 3].map((n) => ({ id: `t${n}`, name: `Equipo ${n}`, mission: "m" }));
  const base = { prompt: "p", revealPolicy: "presenter-controlled", allowUpdate: false, timeLimitSeconds: null } as const;
  const vote = (allowOwnTeam: boolean) =>
    ({ ...base, id: "tv", type: "team-vote", config: { allowOwnTeam }, resultMode: "bar-chart" }) as Interaction;
  const link = (noteMaxLength = 20) =>
    ({ ...base, id: "tl", type: "team-link", config: { noteMaxLength }, resultMode: "gallery" }) as Interaction;
  const lrec = (id: string, teamId: string | null, url: string, moderation: Moderation | null, updatedAtMs: number, note = ""): ResponseRecord =>
    ({ id, value: { url, note }, moderation, updatedAtMs, teamId });

  test("team-vote rechaza equipo inexistente y el propio", () => {
    const ctx = { teams, teamId: "t1" };
    expect(validateResponse(vote(false), { teamId: "t2" }, ctx)).toEqual({ ok: true, value: { teamId: "t2" } });
    expect(validateResponse(vote(false), { teamId: "zz" }, ctx).ok).toBe(false);
    const own = validateResponse(vote(false), { teamId: "t1" }, ctx);
    expect(own).toEqual({ ok: false, issues: ["No puedes votar por tu propio equipo."] });
    expect(validateResponse(vote(false), { teamId: "t2", x: 1 }, ctx).ok).toBe(false);
    expect(validateResponse(vote(false), { teamId: "t2" }, {}).ok).toBe(false);
  });
  test("team-vote permite el propio si allowOwnTeam", () => {
    expect(validateResponse(vote(true), { teamId: "t1" }, { teams, teamId: "t1" })).toEqual({ ok: true, value: { teamId: "t1" } });
  });
  test("team-vote cuenta todos los equipos, incluso con 0", () => {
    const recs = [{ teamId: "t2" }, { teamId: "t2" }, { teamId: "t3" }].map((v, i) => ({ id: `r${i}`, value: v, moderation: null, updatedAtMs: i }));
    expect(aggregate(vote(false), recs, { teams })).toEqual({ type: "team-vote", respondents: 3, counts: { t1: 0, t2: 2, t3: 1 } });
    expect(aggregate(vote(false), recs, {})).toEqual({ type: "team-vote", respondents: 3, counts: { t2: 2, t3: 1 } });
  });
  test("team-link exige https y respeta noteMaxLength", () => {
    expect(validateResponse(link(), { url: "https://canva.com/x", note: "  hola  " })).toEqual({ ok: true, value: { url: "https://canva.com/x", note: "hola" } });
    expect(validateResponse(link(), { url: "https://canva.com/x", note: "" })).toEqual({ ok: true, value: { url: "https://canva.com/x", note: "" } });
    for (const url of ["http://canva.com/x", "javascript:alert(1)", "canva.com/x", "", "https://a.co/" + "x".repeat(500)]) {
      expect(validateResponse(link(), { url, note: "" }).ok).toBe(false);
    }
    expect(validateResponse(link(5), { url: "https://a.co", note: "123456" }).ok).toBe(false);
    expect(validateResponse(link(5), { url: "https://a.co", note: "12345" }).ok).toBe(true);
    expect(validateResponse(link(0), { url: "https://a.co", note: "a" }).ok).toBe(false);
    expect(validateResponse(link(), { url: "https://a.co" }).ok).toBe(false);
  });
  test("team-link: una entrada por equipo, la aprobada más reciente; pendientes y ocultas no cuentan", () => {
    const recs = [
      lrec("a", "t2", "https://a.co/viejo", "approved", 1),
      lrec("b", "t2", "https://a.co/nuevo", "approved", 5, "nota"),
      lrec("c", "t2", "https://a.co/pend", "pending", 9),
      lrec("d", "t1", "https://a.co/oculto", "hidden", 3),
      lrec("e", "t3", "https://a.co/t3", "approved", 2),
      lrec("f", null, "https://a.co/sin", "approved", 4),
    ];
    expect(aggregate(link(), recs, { teams })).toEqual({
      type: "team-link", respondents: 6,
      entries: [{ teamId: "t2", url: "https://a.co/nuevo", note: "nota" }, { teamId: "t3", url: "https://a.co/t3", note: "" }],
    });
    // sin equipos del contexto: orden por teamId
    expect((aggregate(link(), recs, {}) as { entries: { teamId: string }[] }).entries.map((e) => e.teamId)).toEqual(["t2", "t3"]);
  });
  test("sameResponse cubre ambos valores y el registro los trata", () => {
    expect(sameResponse({ teamId: "a" }, { teamId: "a" })).toBe(true);
    expect(sameResponse({ teamId: "a" }, { teamId: "b" })).toBe(false);
    expect(sameResponse({ url: "u", note: "n" }, { url: "u", note: "n" })).toBe(true);
    expect(sameResponse({ url: "u", note: "n" }, { url: "u", note: "" })).toBe(false);
    expect(toPublicActivity(vote(false)).config).toEqual({ allowOwnTeam: false });
  });
});
