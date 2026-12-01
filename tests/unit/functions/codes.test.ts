import { describe, expect, it } from "vitest";
import {
  generateJoinCode,
  hashJoinCode,
  isWellFormedJoinCode,
  normalizeJoinCode,
} from "../../../functions/src/lib/codes";

describe("codes", () => {
  it("genera códigos de 6 caracteres del alfabeto, casi siempre distintos", () => {
    expect(generateJoinCode()).toMatch(/^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/);
    expect(new Set(Array.from({ length: 200 }, generateJoinCode)).size).toBeGreaterThan(195);
  });
  it("normaliza", () => {
    expect(normalizeJoinCode(" abc-12 3 ")).toBe("ABC123");
  });
  it("hash estable sobre el código normalizado", () => {
    expect(hashJoinCode("abc 123")).toBe(hashJoinCode("ABC123"));
    expect(hashJoinCode("ABC123")).toMatch(/^[0-9a-f]{64}$/);
  });
  it("valida forma", () => {
    expect(isWellFormedJoinCode("ABC234")).toBe(true);
    expect(isWellFormedJoinCode("ABC1O0")).toBe(false);
    expect(isWellFormedJoinCode("ABC12")).toBe(false);
  });
});
