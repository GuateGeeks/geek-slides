import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { parsePresentation } from "../../../shared/src/index";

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
