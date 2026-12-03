import { z } from "zod";
import "../locale";
import type { ActivityResults, InteractionModule, ResponseRecord, ScaleConfig, ScaleDistribution } from "./types";

type R = { value: number };
type A = Extract<ActivityResults, { type: "scale" }>;

const valueSchema = z.strictObject({ value: z.number().finite() });
const key = (n: number) => String(Number(n.toFixed(10)));

function distributionOf(config: ScaleConfig, records: ResponseRecord<R>[]): ScaleDistribution {
  const values = records.map((r) => r.value);
  const distribution: Record<string, number> = {};
  const n = Math.round((config.max - config.min) / config.step);
  for (let i = 0; i <= n; i++) distribution[key(config.min + i * config.step)] = 0;
  let sum = 0;
  for (const { value } of values) {
    const k = key(value);
    if (k in distribution) distribution[k] = (distribution[k] ?? 0) + 1;
    sum += value;
  }
  const mean = values.length ? Math.round((sum / values.length) * 100) / 100 : null;
  return { respondents: values.length, distribution, mean };
}

export const scale: InteractionModule<ScaleConfig, R, A> = {
  type: "scale",
  validateResponse(config, value) {
    const p = valueSchema.safeParse(value);
    if (!p.success) return { ok: false, issues: p.error.issues.map((i) => `${i.path.join(".") || "(raíz)"}: ${i.message}`) };
    const v = p.data.value;
    if (v < config.min || v > config.max) return { ok: false, issues: [`value: debe estar entre ${config.min} y ${config.max}`] };
    const steps = (v - config.min) / config.step;
    if (Math.abs(steps - Math.round(steps)) > 1e-9) return { ok: false, issues: [`value: debe ser múltiplo de ${config.step} desde ${config.min}`] };
    return { ok: true, value: { value: v } };
  },
  aggregate(config, records, ctx) {
    const main = distributionOf(config, records);
    return ctx.baseline ? { type: "scale", ...main, baseline: distributionOf(config, ctx.baseline as ResponseRecord<R>[]) } : { type: "scale", ...main };
  },
};
