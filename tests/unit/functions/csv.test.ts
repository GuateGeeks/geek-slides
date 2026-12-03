import { describe, expect, it } from "vitest";
import type { Slide } from "@geek-slides/shared";
import { csvCell, toCsv } from "../../../functions/src/reports/csv";
import { buildExport } from "../../../functions/src/reports/buildExport";

describe("csv", () => {
  it("prefija celdas que parecen fórmulas", () => {
    expect(csvCell("=SUM(A1)")).toBe("'=SUM(A1)");
    expect(csvCell("+1")).toBe("'+1");
    expect(csvCell("-1")).toBe("-1");
    expect(csvCell("-1.5")).toBe("-1.5");
    expect(csvCell("4")).toBe("4");
    for (const v of ["-1a", "-", "--1"]) expect(csvCell(v)).toBe(`'${v}`);
    expect(csvCell("@x")).toBe("'@x");
    expect(csvCell("\tx")).toBe("'\tx");
    expect(csvCell("\rx")).toBe("\"'\rx\"");
  });
  it("aplica RFC 4180", () => {
    expect(csvCell('di "hola", ok')).toBe('"di ""hola"", ok"');
    expect(csvCell("línea1\nlínea2")).toBe('"línea1\nlínea2"');
    expect(csvCell("simple")).toBe("simple");
    expect(csvCell("")).toBe("");
  });
  it("toCsv: BOM, coma y CRLF", () => {
    expect(toCsv([["a", "b"]])).toBe("﻿a,b\r\n");
    expect(toCsv([["a", "b"], ["c,d", "e"]])).toBe('﻿a,b\r\n"c,d",e\r\n');
  });
});

const slides = [
  {
    id: "s1", h: 0, v: 0,
    interaction: {
      id: "act1", type: "multiple-choice", prompt: "¿Cuál?", revealPolicy: "presenter-controlled", allowUpdate: false,
      timeLimitSeconds: null, resultMode: "bar-chart",
      config: { options: [{ id: "a", label: "Uno" }, { id: "b", label: "Dos" }], multiple: true, minSelections: 1, maxSelections: 2 },
    },
  },
  {
    id: "s2", h: 1, v: 0,
    interaction: {
      id: "act2", type: "free-text", prompt: "Di algo", revealPolicy: "presenter-controlled", allowUpdate: false,
      timeLimitSeconds: null, resultMode: "moderated-list", config: { maxLength: 100 },
    },
  },
] as unknown as Slide[];

function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], cell = "", q = false;
  const src = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < src.length; i++) {
    const c = src[i]!;
    if (q) {
      if (c === '"' && src[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') q = false;
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\r" && src[i + 1] === "\n") { row.push(cell); rows.push(row); row = []; cell = ""; i++; }
    else cell += c;
  }
  return rows;
}

describe("buildExport", () => {
  it("texto libre con comas, comillas, salto, emoji y 2000 caracteres queda en una fila", () => {
    const text = 'a, "b"\nlínea 😀 =x ' + "z".repeat(2000);
    const o = buildExport({
      session: { id: "s", status: "ended", versionId: "v1", createdAtMs: 0 },
      presentationTitle: "T", versionLabel: "v1", slug: "d", slides,
      members: [{ uid: "u1", alias: "A", admittedAtMs: 1 }],
      teams: null,
      responses: [{ id: "act2__u1", uid: "u1", activityId: "act2", value: { text }, moderation: "pending", updatedAtMs: 2, createdAtMs: 1 }],
    });
    const parsed = parseCsv(toCsv(o.rows));
    expect(parsed).toHaveLength(2);
    expect(parsed[1]).toHaveLength(10);
    expect(parsed[1]![5]).toBe(text);
  });
  it("escala negativa se exporta sin prefijo", () => {
    const scale = [{ id: "s3", h: 0, v: 0, interaction: { id: "act3", type: "scale", prompt: "P", revealPolicy: "presenter-controlled", allowUpdate: false, timeLimitSeconds: null, resultMode: "distribution", config: { min: -2, max: 2, step: 0.5, minLabel: "", maxLabel: "" } } }] as unknown as Slide[];
    const o = buildExport({
      session: { id: "s", status: "ended", versionId: "v1", createdAtMs: 0 },
      presentationTitle: "T", versionLabel: "v1", slug: "d", slides: scale,
      members: [{ uid: "u1", alias: null, admittedAtMs: 1 }],
      teams: null,
      responses: [{ id: "act3__u1", uid: "u1", activityId: "act3", value: { value: -1.5 }, moderation: null, updatedAtMs: 2, createdAtMs: 1 }],
    });
    expect(parseCsv(toCsv(o.rows))[1]![5]).toBe("-1.5");
  });

  const out = buildExport({
    session: { id: "sess", status: "ended", versionId: "v1", createdAtMs: Date.UTC(2026, 10, 30, 23, 59) },
    presentationTitle: "T", versionLabel: "v1", slug: "demo", slides,
    members: [
      { uid: "u2", alias: null, admittedAtMs: 2000 },
      { uid: "u1", alias: "Ali", admittedAtMs: 1000 },
      { uid: "u3", alias: "Cy", admittedAtMs: 3000 },
    ],
    teams: null,
    responses: [
      { id: "act1__u2", uid: "u2", activityId: "act1", value: { optionIds: ["b", "a"] }, moderation: null, updatedAtMs: 5000, createdAtMs: 4000 },
      { id: "act2__u1", uid: "u1", activityId: "act2", value: { text: "=1+1" }, moderation: "pending", updatedAtMs: 6000, createdAtMs: 6000 },
      { id: "act2__ghost", uid: "ghost", activityId: "act2", value: { text: "hola" }, moderation: "approved", updatedAtMs: 7000, createdAtMs: 7000 },
    ],
  });
  it("nombre base y cabecera", () => {
    expect(out.baseName).toBe("geek-slides-demo-2026-11-30");
    expect(out.rows[0]).toEqual(["actividad_id", "pregunta", "tipo", "participante", "alias", "valor", "moderacion", "creado", "actualizado", "equipo"]);
  });
  it("filas: sin UIDs, miembro desconocido y orden de opciones", () => {
    expect(out.rows).toHaveLength(4);
    expect(out.rows[1]).toEqual(["act1", "¿Cuál?", "multiple-choice", "Participante 2", "", "Uno | Dos", "", "1970-01-01T00:00:04.000Z", "1970-01-01T00:00:05.000Z", ""]);
    expect(out.rows[2]![3]).toBe("Participante 1");
    expect(out.rows[2]![4]).toBe("Ali");
    expect(out.rows[2]![6]).toBe("pending");
    expect(out.rows[3]![3]).toBe("Participante ?");
    expect(JSON.stringify(out)).not.toMatch(/u1|u2|ghost/);
  });
  it("JSON: resultados solo con aprobados y todas las respuestas", () => {
    const a2 = out.json.activities[1]!;
    expect(a2.results).toMatchObject({ type: "free-text", approvedCount: 1 });
    expect(a2.responses).toHaveLength(2);
    expect(a2.responses[0]).toMatchObject({ participant: "Participante 1", alias: "Ali", moderation: "pending" });
  });
});
