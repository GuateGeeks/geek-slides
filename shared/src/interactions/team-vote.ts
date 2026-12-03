import { z } from "zod";
import "../locale";
import type { ActivityResults, InteractionModule, TeamVoteConfig } from "./types";

type R = { teamId: string };
type A = Extract<ActivityResults, { type: "team-vote" }>;

const valueSchema = z.strictObject({ teamId: z.string() });

export const teamVote: InteractionModule<TeamVoteConfig, R, A> = {
  type: "team-vote",
  validateResponse(config, value, ctx) {
    const p = valueSchema.safeParse(value);
    if (!p.success) return { ok: false, issues: p.error.issues.map((i) => `${i.path.join(".") || "(raíz)"}: ${i.message}`) };
    const { teamId } = p.data;
    if (!ctx.teams?.some((t) => t.id === teamId)) return { ok: false, issues: ["teamId: el equipo no existe"] };
    if (!config.allowOwnTeam && teamId === ctx.teamId) return { ok: false, issues: ["No puedes votar por tu propio equipo."] };
    return { ok: true, value: { teamId } };
  },
  // Sin moderación: cuenta todos los equipos (0 incluido); sin `ctx.teams` solo los votados.
  aggregate(_config, records, ctx) {
    const counts: Record<string, number> = Object.fromEntries((ctx.teams ?? []).map((t) => [t.id, 0]));
    for (const r of records) counts[r.value.teamId] = (counts[r.value.teamId] ?? 0) + 1;
    return { type: "team-vote", respondents: records.length, counts };
  },
};
