import { readFileSync } from "node:fs";
import { describe, expect, it, test } from "vitest";
import { GEEKY_SAY_MAX, GEEKY_SLIDE_ACTIONS, parsePresentation } from "../../../shared/src/index";

const demo = JSON.parse(readFileSync("examples/presentacion-demo.json", "utf8"));

test("acepta la presentación de ejemplo", () => {
  const r = parsePresentation(demo);
  expect(r.ok).toBe(true);
  if (r.ok) expect(r.value.slides).toHaveLength(4);
});

test("acepta settings.autoApproveText", () => {
  expect(parsePresentation({ ...demo, settings: { autoApproveText: true } }).ok).toBe(true);
});

test("escala de 100 pasos exactos con coma flotante", () => {
  const p = structuredClone(demo);
  p.slides[3].interaction.config = { min: 0, max: 230, step: 2.3, minLabel: "a", maxLabel: "b" };
  expect(parsePresentation(p).ok).toBe(true);
});

test.each([
  ["schemaVersion incompatible", (p: any) => { p.schemaVersion = 2; }, /schemaVersion/],
  ["ID de slide duplicado", (p: any) => { p.slides[1].id = "slide-01"; }, /slide-01/],
  ["posición repetida", (p: any) => { p.slides[1].h = 0; }, /posición/],
  ["posiciones no contiguas", (p: any) => { p.slides[3].h = 7; }, /contigu/],
  ["ID de actividad duplicado", (p: any) => { p.slides[2].interaction.id = "activity-02"; }, /activity-02/],
  ["tipo desconocido", (p: any) => { p.slides[1].interaction.type = "drawing"; }, /tipo/],
  ["resultMode incompatible", (p: any) => { p.slides[1].interaction.resultMode = "distribution"; }, /resultMode/],
  ["opción duplicada", (p: any) => { p.slides[1].interaction.config.options[1].id = "a"; }, /opción/],
  ["maxSelections > 1 sin multiple", (p: any) => { p.slides[1].interaction.config.maxSelections = 2; }, /maxSelections/],
  ["free-text maxLength 0", (p: any) => { p.slides[2].interaction.config.maxLength = 0; }, /maxLength/],
  ["free-text maxLength 2001", (p: any) => { p.slides[2].interaction.config.maxLength = 2001; }, /maxLength/],
  ["escala con paso desalineado", (p: any) => { p.slides[3].interaction.config.step = 3; }, /step/],
  ["revealPolicy distinta", (p: any) => { p.slides[1].interaction.revealPolicy = "auto"; }, /revealPolicy/],
  ["ID inseguro", (p: any) => { p.slides[0].id = "../x"; }, /id/i],
])("rechaza %s", (_n, mutate, msg) => {
  const p = structuredClone(demo);
  mutate(p);
  const r = parsePresentation(p);
  expect(r.ok).toBe(false);
  if (!r.ok) expect(r.issues.join("\n")).toMatch(msg);
});

test("rechaza entrada que no es objeto", () => expect(parsePresentation("hola").ok).toBe(false));

test("reporta la ruta de la opción duplicada", () => {
  const p = structuredClone(demo);
  p.slides[1].interaction.config.options[1].id = "a";
  const r = parsePresentation(p);
  if (!r.ok) expect(r.issues).toContain('slides[1].interaction.config.options[1].id: opción duplicada "a"');
  else throw new Error("debía fallar");
});

test("los mensajes de error están en español (campo ausente, tipo incorrecto, clave extra)", () => {
  const p = structuredClone(demo) as any;
  delete p.title;
  p.slides[0].h = "x";
  p.slides[1].extra = 1;
  p.slides[1].interaction.timeLimitSeconds = 7.5;
  p.slides[1].interaction.config.minSelections = 1.5;
  p.slides[2].interaction = "no es objeto";
  const r = parsePresentation(p);
  expect(r.ok).toBe(false);
  if (!r.ok) {
    expect(r.issues.length).toBeGreaterThanOrEqual(5);
    expect(r.issues.join("\n")).not.toMatch(/expected|invalid|required|unrecognized|must|received|number|string|object/i);
  }
});

test("rechaza una escala con más de 100 pasos y acepta exactamente 100", () => {
  const p = structuredClone(demo) as any;
  const scale = p.slides.find((s: any) => s.interaction?.type === "scale").interaction;
  scale.config.min = 0;
  scale.config.max = 10_000_000;
  scale.config.step = 1;
  const r = parsePresentation(p);
  expect(r.ok).toBe(false);
  if (!r.ok) expect(r.issues.join("\n")).toContain("como máximo 100 pasos");
  scale.config.max = 100;
  expect(parsePresentation(p).ok).toBe(true);
});

describe("campos nuevos de slide y equipos", () => {
  const minimal = () => ({
    schemaVersion: 1,
    presentationId: "min",
    versionId: "v1",
    title: "Mínima",
    slides: [{ id: "s1", h: 0, v: 0, title: "Uno", content: { type: "markdown", body: "x" }, interaction: null }],
  });
  const issues = (p: unknown) => {
    const r = parsePresentation(p);
    return r.ok ? [] : r.issues;
  };

  test("una presentación sin campos nuevos sigue siendo válida", () => {
    expect(parsePresentation(minimal()).ok).toBe(true);
  });

  test("acepta los campos opcionales nuevos", () => {
    const p: any = minimal();
    Object.assign(p.slides[0], {
      layout: "section",
      kicker: "Parte 1",
      plannedMinute: 35,
      timerSeconds: 300,
      phone: { body: "**Hola**", links: [{ label: "Jugar", url: "https://quickdraw.withgoogle.com/" }] },
    });
    const r = parsePresentation(p);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value.slides[0]!.phone?.links?.[0]?.label).toBe("Jugar");
  });

  test.each(["http://x.com", "javascript:alert(1)"])("rechaza enlaces que no son https (%s)", (url) => {
    const p: any = minimal();
    p.slides[0].phone = { links: [{ label: "x", url }] };
    expect(issues(p).join("\n")).toContain("slides[0].phone.links[0].url");
  });

  test("rechaza más de 6 enlaces, timerSeconds 4 y plannedMinute 1441", () => {
    const p: any = minimal();
    p.slides[0].phone = { links: Array.from({ length: 7 }, (_, i) => ({ label: `l${i}`, url: "https://a.com" })) };
    expect(issues(p).join("\n")).toContain("slides[0].phone.links");
    const q: any = minimal();
    q.slides[0].timerSeconds = 4;
    expect(issues(q).join("\n")).toContain("slides[0].timerSeconds");
    const r: any = minimal();
    r.slides[0].plannedMinute = 1441;
    expect(issues(r).join("\n")).toContain("slides[0].plannedMinute");
  });

  test("scoreboard con actividad es inválido", () => {
    const p: any = structuredClone(demo);
    p.slides[1].scoreboard = true;
    expect(issues(p).join("\n")).toContain("slides[1].scoreboard");
    const q: any = minimal();
    q.slides[0].scoreboard = true;
    expect(parsePresentation(q).ok).toBe(true);
  });

  test("settings.teams: 2–20, ids únicos", () => {
    const team = (id: string) => ({ id, name: `Equipo ${id}`, mission: "Misión" });
    const p: any = minimal();
    p.settings = { teams: [team("a")] };
    expect(issues(p).join("\n")).toContain("settings.teams");
    p.settings = { teams: [team("a"), team("a")] };
    expect(issues(p).join("\n")).toContain("equipo duplicado");
    p.settings = { teams: [team("a"), team("b")] };
    expect(parsePresentation(p).ok).toBe(true);
    p.settings = { teams: Array.from({ length: 21 }, (_, i) => team(`t${i}`)) };
    expect(issues(p).join("\n")).toContain("settings.teams");
  });
});

describe("word-cloud en el esquema", () => {
  const withWc = (config: unknown, resultMode = "word-cloud") => {
    const p = structuredClone(demo) as any;
    p.slides[2].interaction = { ...p.slides[2].interaction, type: "word-cloud", config, resultMode };
    return parsePresentation(p);
  };
  test("acepta configuración válida", () => {
    expect(withWc({ maxWords: 3, maxWordLength: 20 }).ok).toBe(true);
    expect(withWc({ maxWords: 1, maxWordLength: 1 }).ok).toBe(true);
    expect(withWc({ maxWords: 5, maxWordLength: 40 }).ok).toBe(true);
  });
  test.each([
    [{ maxWords: 0, maxWordLength: 20 }],
    [{ maxWords: 6, maxWordLength: 20 }],
    [{ maxWords: 2.5, maxWordLength: 20 }],
    [{ maxWords: 3, maxWordLength: 0 }],
    [{ maxWords: 3, maxWordLength: 41 }],
    [{ maxWords: 3, maxWordLength: 20, extra: 1 }],
  ])("rechaza %j", (config) => expect(withWc(config).ok).toBe(false));
  test("rechaza resultMode incompatible", () => {
    expect(withWc({ maxWords: 3, maxWordLength: 20 }, "bar-chart").ok).toBe(false);
  });
});

describe("quiz en el esquema", () => {
  const options = [{ id: "a", label: "A" }, { id: "b", label: "B" }];
  const withQuiz = (config: unknown, resultMode = "quiz") => {
    const p = structuredClone(demo) as any;
    p.slides[2].interaction = { ...p.slides[2].interaction, type: "quiz", config, resultMode };
    return parsePresentation(p);
  };
  test("acepta configuración válida", () => {
    expect(withQuiz({ options, correctOptionId: "b", points: 10 }).ok).toBe(true);
    expect(withQuiz({ options, correctOptionId: "a", points: 1000 }).ok).toBe(true);
  });
  test("el esquema exige que correctOptionId exista", () => {
    const r = withQuiz({ options, correctOptionId: "zz", points: 100 });
    expect(r.ok).toBe(false);
    expect(JSON.stringify(r)).toContain("correctOptionId");
  });
  test.each([
    [{ options: [options[0]], correctOptionId: "a", points: 100 }],
    [{ options: Array.from({ length: 7 }, (_, i) => ({ id: `o${i}`, label: "x" })), correctOptionId: "o0", points: 100 }],
    [{ options: [...options, { id: "a", label: "dup" }], correctOptionId: "a", points: 100 }],
    [{ options, correctOptionId: "a", points: 9 }],
    [{ options, correctOptionId: "a", points: 1001 }],
    [{ options, correctOptionId: "a", points: 10.5 }],
    [{ options, correctOptionId: "a", points: 100, extra: 1 }],
  ])("rechaza %j", (config) => expect(withQuiz(config).ok).toBe(false));
  test("rechaza resultMode incompatible", () => {
    expect(withQuiz({ options, correctOptionId: "a", points: 100 }, "bar-chart").ok).toBe(false);
  });
});

describe("pin en el esquema", () => {
  const labels = { xMinLabel: "a", xMaxLabel: "b", yMinLabel: "c", yMaxLabel: "d" };
  const withPin = (config: unknown, resultMode = "scatter") => {
    const p = structuredClone(demo) as any;
    p.slides[2].interaction = { ...p.slides[2].interaction, type: "pin", config, resultMode };
    return parsePresentation(p);
  };
  test("acepta etiquetas vacías y imageUrl https o null", () => {
    expect(withPin({ ...labels, imageUrl: null }).ok).toBe(true);
    expect(withPin({ xMinLabel: "", xMaxLabel: "", yMinLabel: "", yMaxLabel: "", imageUrl: "https://example.com/mapa.png" }).ok).toBe(true);
  });
  test("imageUrl debe ser https o null", () => {
    expect(withPin({ ...labels, imageUrl: "http://example.com/a.png" }).ok).toBe(false);
    expect(withPin({ ...labels, imageUrl: "javascript:alert(1)" }).ok).toBe(false);
    expect(withPin({ ...labels, imageUrl: "no es url" }).ok).toBe(false);
    expect(withPin({ ...labels, imageUrl: "https://example.com/" + "a".repeat(500) }).ok).toBe(false);
    expect(withPin(labels).ok).toBe(false);
  });
  test.each([
    [{ ...labels, xMinLabel: "x".repeat(41), imageUrl: null }],
    [{ ...labels, imageUrl: null, extra: 1 }],
  ])("rechaza %j", (config) => expect(withPin(config).ok).toBe(false));
  test("rechaza resultMode incompatible", () => {
    expect(withPin({ ...labels, imageUrl: null }, "bar-chart").ok).toBe(false);
  });
});

describe("compareWith y resultMode donut en el esquema", () => {
  const scale = (id: string, extra: Record<string, unknown> = {}, config: Record<string, unknown> = {}) => ({
    ...demo.slides[3].interaction, id, config: { min: 1, max: 5, step: 1, minLabel: "a", maxLabel: "b", ...config, ...extra },
  });
  // slide-02 (h=1) pasa a ser la escala «antes»; slide-04 (h=3) la «después».
  const build = (after: Record<string, unknown>, before: Record<string, unknown> = {}) => {
    const p = structuredClone(demo) as any;
    p.slides[1].interaction = scale("antes", {}, before);
    p.slides[3].interaction = scale("despues", after);
    return p;
  };
  test("acepta compareWith a una escala anterior compatible", () => {
    expect(parsePresentation(build({ compareWith: "antes" })).ok).toBe(true);
  });
  test("respeta el orden de proyección (h, luego v), no el del arreglo", () => {
    const p = build({ compareWith: "antes" });
    p.slides.reverse();
    expect(parsePresentation(p).ok).toBe(true);
  });
  test.each([
    ["inexistente", (p: any) => { p.slides[3].interaction.config.compareWith = "nada"; }, /compareWith.*no existe/],
    ["no es escala", (p: any) => { p.slides[3].interaction.config.compareWith = "activity-03"; }, /compareWith.*escala/],
    ["posterior", (p: any) => { p.slides[1].interaction.config.compareWith = "despues"; }, /compareWith.*anterior/],
    ["a sí misma", (p: any) => { p.slides[3].interaction.config.compareWith = "despues"; }, /compareWith.*anterior/],
    ["min distinto", (p: any) => { p.slides[1].interaction.config.min = 0; p.slides[3].interaction.config.compareWith = "antes"; }, /compareWith.*mismo/],
    ["max distinto", (p: any) => { p.slides[1].interaction.config.max = 10; p.slides[3].interaction.config.compareWith = "antes"; }, /compareWith.*mismo/],
    ["step distinto", (p: any) => { p.slides[1].interaction.config.step = 0.5; p.slides[3].interaction.config.compareWith = "antes"; }, /compareWith.*mismo/],
  ])("rechaza compareWith %s", (_n, mutate, re) => {
    const p = build({});
    mutate(p);
    const r = parsePresentation(p);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.issues.join("\n")).toMatch(re);
  });
  test("el issue apunta a slides[i].interaction.config.compareWith", () => {
    const r = parsePresentation(build({ compareWith: "nada" }));
    expect(!r.ok && r.issues[0]).toMatch(/^slides\[3\]\.interaction\.config\.compareWith: /);
  });
  test("multiple-choice acepta resultMode donut y bar-chart", () => {
    for (const m of ["donut", "bar-chart"]) {
      const p = structuredClone(demo) as any;
      p.slides[1].interaction.resultMode = m;
      expect(parsePresentation(p).ok).toBe(true);
    }
    const bad = structuredClone(demo) as any;
    bad.slides[1].interaction.resultMode = "pie";
    expect(parsePresentation(bad).ok).toBe(false);
  });
});

describe("team-vote y team-link en la presentación", () => {
  const team = (id: string) => ({ id, name: `Equipo ${id}`, mission: "Misión" });
  const build = (type: "team-vote" | "team-link", withTeams: boolean) => {
    const p = structuredClone(demo) as any;
    p.slides[1].interaction =
      type === "team-vote"
        ? { id: "tv", type, prompt: "¿Cuál?", revealPolicy: "presenter-controlled", allowUpdate: false, timeLimitSeconds: null, config: { allowOwnTeam: false }, resultMode: "bar-chart" }
        : { id: "tl", type, prompt: "Enlace", revealPolicy: "presenter-controlled", allowUpdate: true, timeLimitSeconds: null, config: { noteMaxLength: 100 }, resultMode: "gallery" };
    if (withTeams) p.settings = { teams: [team("a"), team("b")] };
    return p;
  };
  test.each(["team-vote", "team-link"] as const)("%s exige settings.teams", (type) => {
    expect(parsePresentation(build(type, true)).ok).toBe(true);
    const r = parsePresentation(build(type, false));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.issues.join("\n")).toMatch(/settings\.teams/);
  });
  test("valida config y resultMode", () => {
    const bad = build("team-link", true);
    bad.slides[1].interaction.config.noteMaxLength = 301;
    expect(parsePresentation(bad).ok).toBe(false);
    const bad2 = build("team-vote", true);
    bad2.slides[1].interaction.resultMode = "gallery";
    expect(parsePresentation(bad2).ok).toBe(false);
    const bad3 = build("team-vote", true);
    bad3.slides[1].interaction.config.allowOwnTeam = "si";
    expect(parsePresentation(bad3).ok).toBe(false);
  });
});

describe("campo geeky por slide", () => {
  /** La demo con `geeky` en el slide `index`; `undefined` lo deja sin el campo. */
  const withGeeky = (geeky: unknown, index = 0) => {
    const p = structuredClone(demo) as any;
    if (geeky === undefined) delete p.slides[index].geeky;
    else p.slides[index].geeky = geeky;
    return p;
  };
  const issues = (input: unknown): string[] => {
    const r = parsePresentation(input);
    if (r.ok) throw new Error("debía fallar");
    return r.issues;
  };

  it("geeky ausente, solo action y con say son válidos; vale en cualquier slide", () => {
    expect(parsePresentation(withGeeky(undefined)).ok).toBe(true);
    const onlyAction = parsePresentation(withGeeky({ action: "greet" }));
    expect(onlyAction.ok).toBe(true);
    if (onlyAction.ok) expect(onlyAction.value.slides[0]!.geeky).toEqual({ action: "greet" });
    const withSay = parsePresentation(withGeeky({ action: "idea", say: "¡Buena pregunta!" }));
    expect(withSay.ok).toBe(true);
    if (withSay.ok) expect(withSay.value.slides[0]!.geeky).toEqual({ action: "idea", say: "¡Buena pregunta!" });
    // Con actividad, con `scoreboard` y en un slide vertical.
    demo.slides.forEach((_s: unknown, i: number) => expect(parsePresentation(withGeeky({ action: "thinking", say: "Mmm…" }, i)).ok).toBe(true));
    const board = structuredClone(demo) as any;
    board.slides.push(
      { id: "tabla", h: 4, v: 0, title: "Puntos", content: { type: "markdown", body: "" }, interaction: null, scoreboard: true, geeky: { action: "celebrate" } },
      { id: "abajo", h: 4, v: 1, title: "Abajo", content: { type: "markdown", body: "" }, interaction: null, geeky: { action: "nod" } },
    );
    expect(parsePresentation(board).ok).toBe(true);
    // `action` es obligatoria y `geeky` es un objeto.
    expect(issues(withGeeky({ say: "Hola" })).join("\n")).toMatch(/^slides\[0\]\.geeky\.action: /m);
    expect(issues(withGeeky({})).join("\n")).toMatch(/^slides\[0\]\.geeky\.action: /m);
    expect(issues(withGeeky(null)).join("\n")).toMatch(/^slides\[0\]\.geeky: /m);
    expect(issues(withGeeky("greet")).join("\n")).toMatch(/^slides\[0\]\.geeky: /m);
    expect(issues(withGeeky({ action: "greet", say: 5 })).join("\n")).toMatch(/^slides\[0\]\.geeky\.say: /m);
  });

  it("geeky.say: 90 unidades pasa y 91 falla con «no puede superar 90 caracteres»", () => {
    expect(GEEKY_SAY_MAX).toBe(90);
    expect(parsePresentation(withGeeky({ action: "greet", say: "a".repeat(90) })).ok).toBe(true);
    expect(issues(withGeeky({ action: "greet", say: "a".repeat(91) }))).toEqual(["slides[0].geeky.say: no puede superar 90 caracteres"]);
    // Unidades UTF-16, no puntos de código (que es lo que cuenta `.max()` de Zod): 45 emoji de dos unidades caben; 46 no.
    expect(parsePresentation(withGeeky({ action: "greet", say: "🎉".repeat(45) })).ok).toBe(true);
    expect(issues(withGeeky({ action: "greet", say: "🎉".repeat(46) }))).toEqual(["slides[0].geeky.say: no puede superar 90 caracteres"]);
    expect(issues(withGeeky({ action: "greet", say: `${"a".repeat(89)}🎉` }))).toEqual(["slides[0].geeky.say: no puede superar 90 caracteres"]);
    expect(issues(withGeeky({ action: "greet", say: "🎉".repeat(91) }))).toEqual(["slides[0].geeky.say: no puede superar 90 caracteres"]);
    expect(issues(withGeeky({ action: "greet", say: "" }))).toContain("slides[0].geeky.say: debe tener al menos 1 carácter(es)");
  });

  it("geeky.say en blanco → «no puede estar en blanco»; con salto de línea, tabulador o U+2028 → «debe ser una sola línea, sin caracteres de control»", () => {
    expect(issues(withGeeky({ action: "greet", say: "   " }))).toEqual(["slides[0].geeky.say: no puede estar en blanco"]);
    const oneLine = "slides[0].geeky.say: debe ser una sola línea, sin caracteres de control";
    for (const say of ["Hola\nmundo", "Hola\tmundo", "Hola\u2028mundo", "Hola\u2029mundo", "Hola\rmundo", "Hola\u0000", "Hola\u007f", "Hola\u0085mundo"]) {
      expect(issues(withGeeky({ action: "greet", say }))).toEqual([oneLine]);
    }
    // Un salto de línea solo es las dos cosas a la vez.
    expect(issues(withGeeky({ action: "greet", say: "\n" })).sort()).toEqual(["slides[0].geeky.say: no puede estar en blanco", oneLine].sort());
    // Acentos, signos, emoji y espacios de no separación no son caracteres de control.
    expect(parsePresentation(withGeeky({ action: "greet", say: "¿Listos? ¡Vamos! 🎉 «sí» — ñ\u00a0ü" })).ok).toBe(true);
    // El texto se guarda tal cual: no se recorta.
    const padded = parsePresentation(withGeeky({ action: "greet", say: " Hola " }));
    expect(padded.ok).toBe(true);
    if (padded.ok) expect(padded.value.slides[0]!.geeky).toEqual({ action: "greet", say: " Hola " });
  });

  it("geeky.action desconocida → issue en slides[0].geeky.action con «acción de Geeky desconocida»", () => {
    for (const action of ["nope", "idle", "adjust", "polish", "sleep", "Greet", "", 3, null]) {
      expect(issues(withGeeky({ action }))).toEqual(["slides[0].geeky.action: acción de Geeky desconocida"]);
    }
    expect(issues(withGeeky({ action: "nope" }, 2))).toEqual(["slides[2].geeky.action: acción de Geeky desconocida"]);
  });

  it("geeky con una llave de más es inválido", () => {
    const found = issues(withGeeky({ action: "greet", mood: "happy" }));
    expect(found).toHaveLength(1);
    expect(found[0]).toMatch(/^slides\[0\]\.geeky: /);
    expect(found[0]).toContain("mood");
    expect(found[0]).not.toMatch(/unrecognized|invalid|expected/i);
    expect(parsePresentation(withGeeky({ action: "greet", say: "Hola", ttlMs: 1 })).ok).toBe(false);
  });

  it("los 38 ids de GEEKY_SLIDE_ACTIONS son válidos", () => {
    expect(GEEKY_SLIDE_ACTIONS).toHaveLength(38);
    expect(new Set(GEEKY_SLIDE_ACTIONS).size).toBe(38);
    for (const action of GEEKY_SLIDE_ACTIONS) {
      const r = parsePresentation(withGeeky({ action }));
      expect(r.ok, action).toBe(true);
      if (r.ok) expect(r.value.slides[0]!.geeky).toEqual({ action });
    }
  });
});
