import { z } from "zod";
import "../locale";
import type { ActivityResults, InteractionModule, QuizConfig } from "./types";

type R = { optionIds: string[] };
type A = Extract<ActivityResults, { type: "quiz" }>;

const valueSchema = z.strictObject({ optionIds: z.array(z.string()).length(1, "debes elegir exactamente una opción") });

export const quiz: InteractionModule<QuizConfig, R, A> = {
  type: "quiz",
  validateResponse(config, value) {
    const p = valueSchema.safeParse(value);
    if (!p.success) return { ok: false, issues: p.error.issues.map((i) => `${i.path.join(".") || "(raíz)"}: ${i.message}`) };
    const id = p.data.optionIds[0]!;
    if (!config.options.some((o) => o.id === id)) return { ok: false, issues: [`optionIds: la opción "${id}" no existe`] };
    return { ok: true, value: { optionIds: [id] } };
  },
  aggregate(config, records) {
    const counts: Record<string, number> = Object.fromEntries(config.options.map((o) => [o.id, 0]));
    for (const r of records) for (const id of r.value.optionIds) if (id in counts) counts[id] = (counts[id] ?? 0) + 1;
    return {
      type: "quiz",
      respondents: records.length,
      counts,
      correctOptionId: config.correctOptionId,
      correctCount: counts[config.correctOptionId] ?? 0,
    };
  },
};
