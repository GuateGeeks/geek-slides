import { describe, expect, it } from "vitest";
import type { Slide } from "@geek-slides/shared";
import { buildExport, CSV_HEADER, type ExportInput } from "../../../functions/src/reports/buildExport";
import { toCsv } from "../../../functions/src/reports/csv";

const base = { revealPolicy: "presenter-controlled", allowUpdate: false, timeLimitSeconds: null };
const slides = [
  { id: "s1", h: 0, v: 0, interaction: { ...base, id: "wc", type: "word-cloud", prompt: "Palabras", resultMode: "word-cloud", config: { maxWords: 3, maxWordLength: 20 } } },
  { id: "s2", h: 1, v: 0, interaction: { ...base, id: "qz", type: "quiz", prompt: "Quiz", resultMode: "quiz", config: { options: [{ id: "a", label: "Uno" }, { id: "b", label: "Dos" }], correctOptionId: "a", points: 100 } } },
  { id: "s3", h: 2, v: 0, interaction: { ...base, id: "pn", type: "pin", prompt: "Pin", resultMode: "scatter", config: { xMinLabel: "", xMaxLabel: "", yMinLabel: "", yMaxLabel: "", imageUrl: null } } },
  { id: "s4", h: 3, v: 0, interaction: { ...base, id: "tv", type: "team-vote", prompt: "Voto", resultMode: "bar-chart", config: { allowOwnTeam: false } } },
  { id: "s5", h: 4, v: 0, interaction: { ...base, id: "tl", type: "team-link", prompt: "Entrega", resultMode: "gallery", config: { noteMaxLength: 100 } } },
  { id: "s6", h: 5, v: 0, interaction: { ...base, id: "sc1", type: "scale", prompt: "Antes", resultMode: "distribution", config: { min: 1, max: 5, step: 1, minLabel: "", maxLabel: "" } } },
  { id: "s7", h: 6, v: 0, interaction: { ...base, id: "sc2", type: "scale", prompt: "Después", resultMode: "distribution", config: { min: 1, max: 5, step: 1, minLabel: "", maxLabel: "", compareWith: "sc1" } } },
] as unknown as Slide[];

const teams = [
  { id: "t1", name: "Rojos", mission: "m" },
  { id: "t2", name: "=Azules", mission: "m" },
];
let n = 0;
const resp = (activityId: string, uid: string, value: unknown, extra: Record<string, unknown> = {}) => ({
  id: `${activityId}__${uid}`, uid, activityId, value, moderation: null, updatedAtMs: 2, createdAtMs: 1 + n++, teamId: null, ...extra,
});
const input = (responses: unknown[], t: typeof teams | null = teams): ExportInput => ({
  session: { id: "s", status: "ended", versionId: "v1", createdAtMs: 0 },
  presentationTitle: "T", versionLabel: "v1", slug: "d", slides,
  members: [{ uid: "u1", alias: "Ali", admittedAtMs: 1 }, { uid: "u2", alias: null, admittedAtMs: 2 }],
  responses: responses as ExportInput["responses"],
  teams: t,
});
const cells = (responses: unknown[], t: typeof teams | null = teams) => buildExport(input(responses, t)).rows.slice(1);

describe("buildExport: tipos nuevos y equipos", () => {
  it("la cabecera termina en equipo y las filas tienen una celda más", () => {
    expect(CSV_HEADER.at(-1)).toBe("equipo");
    expect(CSV_HEADER).toHaveLength(10);
    const rows = cells([resp("sc1", "u1", { value: 3 })]);
    expect(rows[0]).toHaveLength(10);
    expect(rows[0]![9]).toBe("");
  });

  it("word-cloud: palabras unidas con ' | ' y moderación", () => {
    const [row] = cells([resp("wc", "u1", { words: ["uno", "dos"] }, { moderation: "approved" })]);
    expect(row![5]).toBe("uno | dos");
    expect(row![6]).toBe("approved");
  });

  it("quiz: etiqueta con (correcta) o (incorrecta); sin moderación", () => {
    const rows = cells([resp("qz", "u1", { optionIds: ["a"] }), resp("qz", "u2", { optionIds: ["b"] })]);
    expect(rows.map((r) => r[5])).toEqual(["Uno (correcta)", "Dos (incorrecta)"]);
    expect(rows[0]![6]).toBe("");
  });

  it("pin: x=0.123; y=0.456", () => {
    expect(cells([resp("pn", "u1", { x: 0.123, y: 0.456 })])[0]![5]).toBe("x=0.123; y=0.456");
  });

  it("team-vote: nombre del equipo votado, o el id si no existe", () => {
    const rows = cells([resp("tv", "u1", { teamId: "t1" }), resp("tv", "u2", { teamId: "zz" })]);
    expect(rows.map((r) => r[5])).toEqual(["Rojos", "zz"]);
  });

  it("team-link: url y ' — nota' si hay; moderación", () => {
    const rows = cells([
      resp("tl", "u1", { url: "https://a.dev", note: "Nuestra app" }, { moderation: "pending" }),
      resp("tl", "u2", { url: "https://b.dev", note: "" }, { moderation: "approved" }),
    ]);
    expect(rows.map((r) => r[5])).toEqual(["https://a.dev — Nuestra app", "https://b.dev"]);
    expect(rows.map((r) => r[6])).toEqual(["pending", "approved"]);
  });

  it("equipo: nombre del equipo de la respuesta; vacío sin equipo o si no existe", () => {
    const rows = cells([
      resp("sc1", "u1", { value: 3 }, { teamId: "t1" }),
      resp("sc1", "u2", { value: 3 }, { teamId: null }),
      resp("sc2", "u1", { value: 3 }, { teamId: "fantasma" }),
    ]);
    expect(rows.map((r) => r[9])).toEqual(["Rojos", "", ""]);
    expect(cells([resp("sc1", "u1", { value: 3 }, { teamId: "t1" })], null)[0]![9]).toBe("");
  });

  it("formula injection: palabra, nota y nombre de equipo con '=' salen con prefijo '", () => {
    const csv = toCsv([...cells([
      resp("wc", "u1", { words: ["=cmd"] }, { moderation: "approved" }),
      resp("tl", "u2", { url: "https://a.dev", note: "@x" }, { moderation: "approved" }),
      resp("tv", "u1", { teamId: "t2" }, { teamId: "t2" }),
    ])]);
    expect(csv).toContain(",'=cmd,");
    expect(csv).toContain("https://a.dev — @x"); // no empieza con carácter peligroso
    const wordOnly = toCsv(cells([resp("wc", "u1", { words: ["+1", "x"] })]));
    expect(wordOnly).toContain(",'+1 | x,");
    const noteFirst = toCsv(cells([resp("tv", "u1", { teamId: "t2" }, { teamId: "t2" })]));
    expect(noteFirst).toContain(",'=Azules,");
    expect(noteFirst.trim().split("\r\n")[0]!.split(",").at(-1)).toBe("'=Azules");
  });

  it("pin no se marca como fórmula", () => {
    expect(toCsv(cells([resp("pn", "u1", { x: 0.1, y: 0.2 })]))).toContain(",x=0.1; y=0.2,");
  });

  it("JSON: teams en la raíz, teamId por respuesta, sin UIDs", () => {
    const out = buildExport(input([resp("tv", "u1", { teamId: "t1" }, { teamId: "t1" }), resp("tv", "u2", { teamId: "t2" })]));
    expect(out.json.teams).toEqual(teams);
    expect(out.json.activities.find((a) => a.id === "tv")!.responses.map((r) => r.teamId)).toEqual(["t1", null]);
    expect(buildExport(input([], null)).json.teams).toBeNull();
    expect(JSON.stringify(out.json)).not.toMatch(/"u1"|"u2"/);
  });

  it("JSON: resultados de los tipos nuevos y baseline de la escala con compareWith", () => {
    const out = buildExport(input([
      resp("wc", "u1", { words: ["a"] }, { moderation: "approved" }),
      resp("qz", "u1", { optionIds: ["a"] }),
      resp("sc1", "u1", { value: 2 }),
      resp("sc2", "u1", { value: 4 }),
    ]));
    const by = (id: string) => out.json.activities.find((a) => a.id === id)!.results;
    expect(by("wc")).toMatchObject({ type: "word-cloud", words: [{ text: "a", count: 1 }] });
    expect(by("qz")).toMatchObject({ type: "quiz", correctCount: 1 });
    expect(by("sc2")).toMatchObject({ type: "scale", mean: 4, baseline: { respondents: 1, mean: 2 } });
    expect(by("sc1")).not.toHaveProperty("baseline");
  });
});
