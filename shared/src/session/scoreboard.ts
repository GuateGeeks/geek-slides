import type { Interaction, ResponseValue } from "../interactions/types";
import type { Team } from "../teams";

export interface Scoreboard {
  individuals: { name: string; points: number }[];
  /** null si los equipos no están formados. */
  teams: { teamId: string; average: number; members: number }[] | null;
  maxPoints: number;
}

type Quiz = Extract<Interaction, { type: "quiz" }>;

const TOP = 5;
const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * Tabla de puntos del quiz. Pura: no lee Firestore.
 * Solo cuentan respuestas de miembros; un uid cuenta una vez por quiz.
 * Sin `showAliases` todo nombre es «Participante N»: los alias son texto sin moderar y no se proyectan hasta que el presentador lo decide.
 */
export function computeScoreboard(input: {
  quizzes: Quiz[];
  responses: { uid: string; activityId: string; value: ResponseValue }[];
  members: { uid: string; alias: string | null; admittedAtMs: number; teamId: string | null }[];
  teams: Team[] | null;
  showAliases: boolean;
}): Scoreboard {
  // Mismo criterio que la exportación: «Participante N» por orden de ingreso, desempate por uid.
  const sorted = [...input.members].sort((a, b) => a.admittedAtMs - b.admittedAtMs || a.uid.localeCompare(b.uid));
  const byUid = new Map(sorted.map((m, i) => [m.uid, { ...m, order: i, points: 0 }]));
  const quizzes = new Map(input.quizzes.map((q) => [q.id, q]));

  const counted = new Set<string>();
  for (const r of input.responses) {
    const quiz = quizzes.get(r.activityId);
    const m = byUid.get(r.uid);
    const key = `${r.activityId}\u0000${r.uid}`;
    if (!quiz || !m || counted.has(key)) continue;
    counted.add(key);
    if ("optionIds" in r.value && r.value.optionIds.length === 1 && r.value.optionIds[0] === quiz.config.correctOptionId) {
      m.points += quiz.config.points;
    }
  }

  const individuals = [...byUid.values()]
    .filter((m) => m.points > 0)
    .sort((a, b) => b.points - a.points || a.order - b.order)
    .slice(0, TOP)
    .map((m) => ({ name: (input.showAliases ? m.alias : null) ?? `Participante ${m.order + 1}`, points: m.points }));

  const teams = input.teams
    ? input.teams.flatMap((t) => {
        const members = [...byUid.values()].filter((m) => m.teamId === t.id);
        if (members.length === 0) return [];
        const total = members.reduce((sum, m) => sum + m.points, 0);
        return [{ teamId: t.id, average: round2(total / members.length), members: members.length }];
      })
    : null;

  return { individuals, teams, maxPoints: input.quizzes.reduce((sum, q) => sum + q.config.points, 0) };
}
