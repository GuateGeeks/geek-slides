import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import {
  aggregate,
  sameResponse,
  SUPPORTED_RESPONSE_TYPES,
  toPublicActivity,
  validateResponse,
  type Interaction,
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

describe("aggregate", () => {
  test("opción múltiple", () => {
    expect(aggregate(mc, [{ optionIds: ["a"] }, { optionIds: ["a"] }, { optionIds: ["c"] }])).toEqual({
      type: "multiple-choice", respondents: 3, counts: { a: 2, b: 0, c: 1 },
    });
    const r = aggregate(mcMulti, [{ optionIds: ["a", "b"] }, { optionIds: ["a"] }]);
    expect(r.type === "multiple-choice" && r.counts).toEqual({ a: 2, b: 1, c: 0 });
  });
  test("escala", () => {
    expect(aggregate(sc, [{ value: 1 }, { value: 5 }, { value: 3 }])).toEqual({
      type: "scale", respondents: 3, distribution: { "1": 1, "2": 0, "3": 1, "4": 0, "5": 1 }, mean: 3,
    });
    const empty = aggregate(sc, []);
    expect(empty.type === "scale" && empty.mean).toBeNull();
    const r = aggregate(sc, [{ value: 1 }, { value: 1 }, { value: 2 }]);
    expect(r.type === "scale" && r.mean).toBe(1.33);
  });
  test("texto libre nunca expone textos", () => {
    expect(aggregate(ft, [{ text: "a" }, { text: "b" }])).toEqual({ type: "free-text", respondents: 2 });
  });
});

test("toPublicActivity", () => {
  expect(Object.keys(toPublicActivity(mc)).sort()).toEqual(
    ["allowUpdate", "config", "id", "prompt", "resultMode", "revealPolicy", "timeLimitSeconds", "type"]);
  expect(SUPPORTED_RESPONSE_TYPES).toEqual(["multiple-choice", "free-text", "scale"]);
});
