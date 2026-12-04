import { describe, expect, it } from "vitest";
import type { CheerState, PublicState, SessionStatus } from "@geek-slides/shared";
import { cheerRunning, quickStatusActive, reactionsActive } from "../../../src/lib/roomFeatures";

function publicState(over: Partial<PublicState> = {}): PublicState {
  return {
    sessionId: "S1",
    status: "live",
    currentSlideId: "slide-01",
    horizontalIndex: 0,
    verticalIndex: 0,
    fragmentIndex: -1,
    activityId: null,
    activityPhase: "none",
    revision: 3,
    resultsVisible: false,
    liveResults: false,
    slide: null,
    timer: null,
    activityEndsAtMs: null,
    activity: null,
    results: null,
    teams: null,
    scoreboard: null,
    reactionsEnabled: true,
    cheer: null,
    effect: null,
    updatedAt: "2026-12-04T15:00:00.000Z",
    ...over,
  };
}

/** Un documento escrito por la versión anterior no trae el campo. */
function sinCampo(state: PublicState, campo: "reactionsEnabled" | "cheer" | "effect"): PublicState {
  const copia: Record<string, unknown> = { ...state };
  delete copia[campo];
  return copia as unknown as PublicState;
}

const STATUSES: SessionStatus[] = ["lobby", "live", "ended"];

describe("predicados de sala", () => {
  it("reactionsActive: en vivo y encendidas; sin el campo cuenta como encendidas; nunca en lobby ni ended", () => {
    expect(reactionsActive(publicState({ status: "live", reactionsEnabled: true }))).toBe(true);
    expect(reactionsActive(publicState({ status: "live", reactionsEnabled: false }))).toBe(false);
    expect(reactionsActive(sinCampo(publicState({ status: "live" }), "reactionsEnabled"))).toBe(true);
    for (const status of ["lobby", "ended"] as const) {
      expect(reactionsActive(publicState({ status, reactionsEnabled: true }))).toBe(false);
      expect(reactionsActive(publicState({ status, reactionsEnabled: false }))).toBe(false);
      expect(reactionsActive(sinCampo(publicState({ status }), "reactionsEnabled"))).toBe(false);
    }
    // No dependen de la actividad ni del medidor: eso lo decide cada pantalla.
    expect(reactionsActive(publicState({ activityId: "a1", activityPhase: "open" }))).toBe(true);
  });

  it("quickStatusActive solo en vivo", () => {
    expect(STATUSES.map((status) => quickStatusActive(publicState({ status })))).toEqual([false, true, false]);
    // No mira el interruptor de las reacciones.
    expect(quickStatusActive(publicState({ status: "live", reactionsEnabled: false }))).toBe(true);
    expect(quickStatusActive(sinCampo(publicState({ status: "live" }), "reactionsEnabled"))).toBe(true);
  });

  it("cheerRunning: falso con null o undefined; verdadero antes de endsAtMs; falso en endsAtMs exacto", () => {
    const cheer: CheerState = { id: 7, endsAtMs: 50_000, totalSec: 10 };
    expect(cheerRunning(null, 0)).toBe(false);
    expect(cheerRunning(undefined, 0)).toBe(false);
    expect(cheerRunning(sinCampo(publicState(), "cheer").cheer, 0)).toBe(false);
    expect(cheerRunning(cheer, 40_000)).toBe(true);
    expect(cheerRunning(cheer, 49_999)).toBe(true);
    expect(cheerRunning(cheer, 50_000)).toBe(false);
    expect(cheerRunning(cheer, 50_001)).toBe(false);
    // Un reloj de servidor anterior al lanzamiento (desfase aún sin corregir) sigue siendo «en curso».
    expect(cheerRunning(cheer, 39_000)).toBe(true);
  });
});
