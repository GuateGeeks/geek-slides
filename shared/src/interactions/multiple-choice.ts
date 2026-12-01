import { z } from "zod";
import "../locale";
import type { InteractionModule, MultipleChoiceConfig, ActivityResults } from "./types";

type R = { optionIds: string[] };
type A = Extract<ActivityResults, { type: "multiple-choice" }>;

const valueSchema = z.strictObject({ optionIds: z.array(z.string()) });

export const multipleChoice: InteractionModule<MultipleChoiceConfig, R, A> = {
  type: "multiple-choice",
  validateResponse(config, value) {
    const p = valueSchema.safeParse(value);
    if (!p.success) return { ok: false, issues: p.error.issues.map((i) => `${i.path.join(".") || "(raíz)"}: ${i.message}`) };
    const ids = p.data.optionIds;
    const issues: string[] = [];
    if (new Set(ids).size !== ids.length) issues.push("optionIds: hay opciones repetidas");
    const valid = new Set(config.options.map((o) => o.id));
    for (const id of ids) if (!valid.has(id)) issues.push(`optionIds: la opción "${id}" no existe`);
    if (ids.length < config.minSelections) issues.push(`optionIds: se requieren al menos ${config.minSelections} selección(es)`);
    if (ids.length > config.maxSelections) issues.push(`optionIds: se permiten como máximo ${config.maxSelections} selección(es)`);
    if (issues.length) return { ok: false, issues };
    return { ok: true, value: { optionIds: [...ids].sort() } };
  },
  aggregate(config, records) {
    const values = records.map((r) => r.value);
    const counts: Record<string, number> = Object.fromEntries(config.options.map((o) => [o.id, 0]));
    for (const v of values) for (const id of v.optionIds) if (id in counts) counts[id] = (counts[id] ?? 0) + 1;
    return { type: "multiple-choice", respondents: values.length, counts };
  },
};
