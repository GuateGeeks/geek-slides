import { z } from "zod";
import "../locale";
import type { ActivityResults, InteractionModule, PinConfig } from "./types";

type R = { x: number; y: number };
type A = Extract<ActivityResults, { type: "pin" }>;

const unit = z.number().finite().min(0, "debe estar entre 0 y 1").max(1, "debe estar entre 0 y 1");
const valueSchema = z.strictObject({ x: unit, y: unit });

/** Máximo de puntos que se publican (los más recientes). */
const PIN_PUBLIC_LIMIT = 300;

const round3 = (n: number) => Math.round(n * 1000) / 1000;

export const pin: InteractionModule<PinConfig, R, A> = {
  type: "pin",
  validateResponse(_config, value) {
    const p = valueSchema.safeParse(value);
    if (!p.success) return { ok: false, issues: p.error.issues.map((i) => `${i.path.join(".") || "(raíz)"}: ${i.message}`) };
    return { ok: true, value: { x: round3(p.data.x), y: round3(p.data.y) } };
  },
  aggregate(_config, records) {
    const recent = [...records].sort((a, b) => a.updatedAtMs - b.updatedAtMs).slice(-PIN_PUBLIC_LIMIT);
    return { type: "pin", respondents: records.length, points: recent.map((r) => ({ x: r.value.x, y: r.value.y })) };
  },
};
