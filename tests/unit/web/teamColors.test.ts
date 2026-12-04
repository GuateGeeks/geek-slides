import { describe, expect, it } from "vitest";
import { teamColor } from "../../../src/lib/teamColors";

function lum(hex: string): number {
  const [r = 0, g = 0, b = 0] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function ratio(a: string, b: string): number {
  const hi = Math.max(lum(a), lum(b));
  const lo = Math.min(lum(a), lum(b));
  return (hi + 0.05) / (lo + 0.05);
}

describe("teamColor", () => {
  it("8 colores distintos y cíclicos", () => {
    expect(new Set([...Array(8)].map((_, i) => teamColor(i).bg)).size).toBe(8);
    expect(teamColor(8)).toEqual(teamColor(0));
  });
  it("fg sobre bg cumple contraste AA", () => {
    for (let i = 0; i < 8; i++) expect(ratio(teamColor(i).fg, teamColor(i).bg)).toBeGreaterThanOrEqual(4.5);
  });
  it("índices negativos siguen siendo válidos", () => {
    expect(teamColor(-1)).toEqual(teamColor(7));
  });
  it("los ocho colores son los de la spec 7.3", () => {
    const bg = ["#ff7a4d", "#ffd23f", "#4be3ae", "#3fd0ff", "#b6e63a", "#b79cff", "#ff8fc0", "#7da2ff"];
    expect([...Array(8)].map((_, i) => teamColor(i))).toEqual(bg.map((color) => ({ bg: color, fg: "#1f0d2e" })));
  });
});
