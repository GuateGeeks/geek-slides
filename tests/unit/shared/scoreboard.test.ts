import { describe, expect, it } from "vitest";
import { computeScoreboard, type Interaction } from "../../../shared/src/index";

type Quiz = Extract<Interaction, { type: "quiz" }>;
const quiz = (id: string, correct: string, points: number): Quiz => ({
  id,
  type: "quiz",
  prompt: id,
  config: { options: [{ id: "a", label: "A" }, { id: "b", label: "B" }], correctOptionId: correct, points },
  resultMode: "quiz",
  revealPolicy: "presenter-controlled",
  allowUpdate: false,
  timeLimitSeconds: null,
});
const answer = (uid: string, activityId: string, optionId: string) => ({ uid, activityId, value: { optionIds: [optionId] } });
const member = (uid: string, admittedAtMs: number, alias: string | null = null, teamId: string | null = null) => ({ uid, alias, admittedAtMs, teamId });

describe("computeScoreboard", () => {
  it("suma puntos de aciertos y ordena", () => {
    const sb = computeScoreboard({
      quizzes: [quiz("q1", "a", 10), quiz("q2", "b", 5)],
      responses: [answer("u1", "q1", "a"), answer("u1", "q2", "b"), answer("u2", "q1", "a"), answer("u2", "q2", "a"), answer("u3", "q1", "b")],
      members: [member("u1", 1, "Ana"), member("u2", 2, "Beto"), member("u3", 3, "Cris")],
      teams: null,
      showAliases: true,
    });
    expect(sb.individuals).toEqual([{ name: "Ana", points: 15 }, { name: "Beto", points: 10 }]);
    expect(sb.maxPoints).toBe(15);
    expect(sb.teams).toBeNull();
  });

  it("máximo 5 individuales, sin los de 0 puntos, empate por ingreso", () => {
    const uids = ["u1", "u2", "u3", "u4", "u5", "u6", "u7"];
    const sb = computeScoreboard({
      quizzes: [quiz("q1", "a", 3)],
      // u7 ingresó primero; u6 no acierta.
      responses: uids.map((u) => answer(u, "q1", u === "u6" ? "b" : "a")),
      members: uids.map((u, i) => member(u, u === "u7" ? 0 : i + 1, u)),
      teams: null,
      showAliases: true,
    });
    expect(sb.individuals.map((i) => i.name)).toEqual(["u7", "u1", "u2", "u3", "u4"]);
    expect(sb.individuals.every((i) => i.points === 3)).toBe(true);
  });

  it("con showAliases usa alias o Participante N", () => {
    const sb = computeScoreboard({
      quizzes: [quiz("q1", "a", 1)],
      responses: [answer("u1", "q1", "a"), answer("u2", "q1", "a"), answer("u3", "q1", "a")],
      // N sigue el orden de ingreso de todos los miembros (desempate por uid), igual que la exportación.
      members: [member("u3", 5), member("u1", 5, "Ana"), member("u2", 1)],
      teams: null,
      showAliases: true,
    });
    expect(sb.individuals.map((i) => i.name)).toEqual(["Participante 1", "Ana", "Participante 3"]);
  });

  it("sin showAliases todo nombre es Participante N, aunque haya alias", () => {
    const sb = computeScoreboard({
      quizzes: [quiz("q1", "a", 1)],
      responses: [answer("u1", "q1", "a"), answer("u2", "q1", "a"), answer("u3", "q1", "a")],
      members: [member("u3", 5, "Cris"), member("u1", 5, "Ana"), member("u2", 1)],
      teams: null,
      showAliases: false,
    });
    expect(sb.individuals.map((i) => i.name)).toEqual(["Participante 1", "Participante 2", "Participante 3"]);
    expect(JSON.stringify(sb)).not.toMatch(/Ana|Cris/);
  });

  it("ignora respuestas de quienes no son miembros y quizzes sin respuestas", () => {
    const sb = computeScoreboard({
      quizzes: [quiz("q1", "a", 4), quiz("q2", "a", 6)],
      responses: [answer("ghost", "q1", "a"), answer("u1", "q1", "a")],
      members: [member("u1", 1, "Ana")],
      teams: null,
      showAliases: true,
    });
    expect(sb.individuals).toEqual([{ name: "Ana", points: 4 }]);
    expect(sb.maxPoints).toBe(10);
  });

  it("sin quizzes la tabla existe vacía", () => {
    expect(computeScoreboard({ quizzes: [], responses: [], members: [member("u1", 1)], teams: null, showAliases: false })).toEqual({
      individuals: [],
      teams: null,
      maxPoints: 0,
    });
  });

  it("promedio por equipo con 2 decimales; null sin equipos", () => {
    const teams = [
      { id: "t1", name: "Uno", mission: "m" },
      { id: "t2", name: "Dos", mission: "m" },
      { id: "t3", name: "Tres", mission: "m" },
    ];
    const input = {
      quizzes: [quiz("q1", "a", 10)],
      responses: [answer("u1", "q1", "a"), answer("u2", "q1", "b"), answer("u3", "q1", "a"), answer("u4", "q1", "a")],
      members: [member("u1", 1, null, "t1"), member("u2", 2, null, "t1"), member("u5", 3, null, "t1"), member("u3", 4, null, "t2"), member("u4", 5, null, null)],
      teams,
      showAliases: false,
    };
    const sb = computeScoreboard(input);
    // t1: 10 puntos entre 3 miembros; t2: 10 entre 1; t3 sin miembros no aparece; u4 sin equipo no cuenta.
    expect(sb.teams).toEqual([
      { teamId: "t1", average: 3.33, members: 3 },
      { teamId: "t2", average: 10, members: 1 },
    ]);
    expect(computeScoreboard({ ...input, teams: null }).teams).toBeNull();
  });

  it("un equipo con miembros pero sin aciertos aparece con promedio 0", () => {
    const sb = computeScoreboard({
      quizzes: [quiz("q1", "a", 10)],
      responses: [answer("u1", "q1", "b")],
      members: [member("u1", 1, null, "t1")],
      teams: [{ id: "t1", name: "Uno", mission: "m" }],
      showAliases: false,
    });
    expect(sb.teams).toEqual([{ teamId: "t1", average: 0, members: 1 }]);
  });
});
