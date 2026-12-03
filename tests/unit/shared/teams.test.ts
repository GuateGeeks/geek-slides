import { describe, expect, it } from "vitest";
import {
  assignTeams,
  buildPublicState,
  initialSessionState,
  smallestTeam,
  teamSizes,
  type Slide,
  type Team,
} from "../../../shared/src/index";

const TEAM_IDS = ["t1", "t2", "t3", "t4", "t5", "t6", "t7", "t8"];
const uids = (n: number) => Array.from({ length: n }, (_, i) => `u${String(i).padStart(2, "0")}`);

/** Generador congruencial: misma semilla, misma secuencia. */
function seeded(seed: number): () => number {
  let x = seed >>> 0;
  return () => {
    x = (Math.imul(x, 1664525) + 1013904223) >>> 0;
    return x / 2 ** 32;
  };
}

function spread(sizes: Record<string, number>): number {
  const values = Object.values(sizes);
  return Math.max(...values) - Math.min(...values);
}

describe("assignTeams", () => {
  it("reparte parejo: 40 personas en 8 equipos → 5 cada uno", () => {
    const people = uids(40);
    const assignment = assignTeams(people, TEAM_IDS, {}, seeded(1));
    expect(Object.keys(assignment).sort()).toEqual(people);
    expect(teamSizes(TEAM_IDS, assignment)).toEqual(Object.fromEntries(TEAM_IDS.map((t) => [t, 5])));
  });

  it("diferencia máxima de 1 con 43 personas", () => {
    const assignment = assignTeams(uids(43), TEAM_IDS, {}, seeded(7));
    expect(Object.keys(assignment)).toHaveLength(43);
    const sizes = teamSizes(TEAM_IDS, assignment);
    expect(spread(sizes)).toBe(1);
    expect(Object.values(sizes).reduce((a, b) => a + b, 0)).toBe(43);
    for (const teamId of Object.values(assignment)) expect(TEAM_IDS).toContain(teamId);
  });

  it("conserva asignaciones existentes y solo coloca a los nuevos", () => {
    const current = { u00: "t1", u01: "t1", u02: "t1", u03: "t2" };
    const assignment = assignTeams(uids(10), ["t1", "t2", "t3"], current, seeded(3));
    expect(assignment).toMatchObject(current);
    expect(Object.keys(assignment)).toHaveLength(10);
    // Los 6 nuevos llenan primero t3 y t2; el último empate (3/3/3) lo gana t1, el primero en orden.
    expect(teamSizes(["t1", "t2", "t3"], assignment)).toEqual({ t1: 4, t2: 3, t3: 3 });
  });

  it("determinista con el mismo rand", () => {
    const a = assignTeams(uids(23), TEAM_IDS, {}, seeded(42));
    const b = assignTeams(uids(23), TEAM_IDS, {}, seeded(42));
    expect(a).toEqual(b);
    // Otro rand baraja distinto (no es un reparto en orden fijo).
    expect(assignTeams(uids(23), TEAM_IDS, {}, seeded(99))).not.toEqual(a);
  });

  it("sin personas devuelve un mapa vacío", () => {
    expect(assignTeams([], TEAM_IDS, {}, seeded(1))).toEqual({});
  });
});

describe("teamSizes y smallestTeam", () => {
  it("teamSizes incluye equipos con 0", () => {
    expect(teamSizes(["a", "b", "c"], { u1: "a", u2: "a", u3: "c" })).toEqual({ a: 2, b: 0, c: 1 });
  });

  it("smallestTeam desempata por orden", () => {
    expect(smallestTeam(["a", "b"], { a: 2, b: 2 })).toBe("a");
    expect(smallestTeam(["a", "b", "c"], { a: 2, b: 1, c: 1 })).toBe("b");
    expect(smallestTeam(["a", "b"], {})).toBe("a");
  });
});

describe("buildPublicState con equipos", () => {
  const teams: Team[] = [
    { id: "t1", name: "Uno", mission: "M1" },
    { id: "t2", name: "Dos", mission: "M2" },
  ];
  const slides: Slide[] = [{ id: "s1", h: 0, v: 0, title: "S", content: { type: "markdown", body: "" }, interaction: null }];

  it("publica teams solo con teamsFormed", () => {
    const state = initialSessionState(false, false);
    expect(buildPublicState("x", state, slides, null, "t").teams).toBeNull();
    expect(buildPublicState("x", state, slides, null, "t", { teams }).teams).toBeNull();
    const formed = { ...state, teamsFormed: true };
    expect(buildPublicState("x", formed, slides, null, "t", { teams }).teams).toEqual(teams);
    expect(buildPublicState("x", formed, slides, null, "t").teams).toBeNull();
    expect(buildPublicState("x", formed, slides, null, "t", { teams: null }).teams).toBeNull();
  });
});
