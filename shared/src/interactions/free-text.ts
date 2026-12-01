import { z } from "zod";
import "../locale";
import { FREE_TEXT_PUBLIC_LIMIT, publicTextId } from "./moderation";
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
  // Solo expone textos aprobados (más recientes primero, con tope) con un id opaco; nunca alias ni UID.
  aggregate(_config, records) {
    const approved = records
      .filter((r) => r.moderation === "approved")
      .sort((a, b) => b.updatedAtMs - a.updatedAtMs || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
    return {
      type: "free-text",
      respondents: records.length,
      approvedCount: approved.length,
      items: approved.slice(0, FREE_TEXT_PUBLIC_LIMIT).map((r) => ({ id: publicTextId(r.id), text: r.value.text })),
    };
  },
};
