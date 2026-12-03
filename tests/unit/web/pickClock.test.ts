import { describe, expect, it } from "vitest";
import { pickClock } from "../../../src/lib/pickClock";

const now = 1_000_000;
const timer = (endsAtMs: number) => ({ endsAtMs, totalSec: 60 });

describe("pickClock", () => {
  it("sin cronómetro ni actividad con límite: null", () => {
    expect(pickClock(null, null, now)).toBeNull();
  });
  it("la cuenta atrás de la actividad en el futuro gana, aunque haya cronómetro (en curso o vencido)", () => {
    expect(pickClock(timer(now + 90_000), now + 30_000, now)).toEqual({ kind: "activity", endsAtMs: now + 30_000 });
    expect(pickClock(timer(now - 1), now + 30_000, now)).toEqual({ kind: "activity", endsAtMs: now + 30_000 });
  });
  it("con la actividad vencida o sin ella, el cronómetro si existe", () => {
    expect(pickClock(timer(now + 90_000), now - 1, now)).toEqual({ kind: "timer", endsAtMs: now + 90_000 });
    expect(pickClock(timer(now + 90_000), now, now)).toEqual({ kind: "timer", endsAtMs: now + 90_000 });
    expect(pickClock(timer(now - 5), null, now)).toEqual({ kind: "timer", endsAtMs: now - 5 });
  });
  it("sin cronómetro, la actividad aunque haya vencido («¡Tiempo!»)", () => {
    expect(pickClock(null, now - 1, now)).toEqual({ kind: "activity", endsAtMs: now - 1 });
  });
});
