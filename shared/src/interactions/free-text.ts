import { z } from "zod";
import "../locale";
import type { ActivityResults, FreeTextConfig, InteractionModule } from "./types";

type R = { text: string };
type A = Extract<ActivityResults, { type: "free-text" }>;

const valueSchema = z.strictObject({ text: z.string() });

export const freeText: InteractionModule<FreeTextConfig, R, A> = {
  type: "free-text",
  validateResponse(config, value) {
    const p = valueSchema.safeParse(value);
    if (!p.success) return { ok: false, issues: p.error.issues.map((i) => `${i.path.join(".") || "(raíz)"}: ${i.message}`) };
    const text = p.data.text.trim();
    if (text.length === 0) return { ok: false, issues: ["text: no puede estar vacío"] };
    if (text.length > config.maxLength) return { ok: false, issues: [`text: no puede superar ${config.maxLength} caracteres`] };
    return { ok: true, value: { text } };
  },
  // Nunca expone los textos: solo el número de participantes.
  aggregate(_config, values) {
    return { type: "free-text", respondents: values.length };
  },
};
