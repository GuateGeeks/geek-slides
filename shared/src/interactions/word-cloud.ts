import { z } from "zod";
import "../locale";
import type { ActivityResults, InteractionModule, WordCloudConfig } from "./types";

type R = { words: string[] };
type A = Extract<ActivityResults, { type: "word-cloud" }>;

const valueSchema = z.strictObject({ words: z.array(z.string()) });

/** Máximo de palabras distintas que se publican. */
const WORD_CLOUD_PUBLIC_LIMIT = 60;

const clean = (s: string) => s.trim().replace(/\s+/g, " ");

/** Clave de comparación: minúsculas, sin tildes y con espacios colapsados. */
export function wordKey(s: string): string {
  return clean(s).normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

const es = (a: string, b: string) => a.localeCompare(b, "es");

export const wordCloud: InteractionModule<WordCloudConfig, R, A> = {
  type: "word-cloud",
  validateResponse(config, value) {
    const p = valueSchema.safeParse(value);
    if (!p.success) return { ok: false, issues: p.error.issues.map((i) => `${i.path.join(".") || "(raíz)"}: ${i.message}`) };
    const seen = new Set<string>();
    const words: string[] = [];
    for (const raw of p.data.words) {
      const w = clean(raw);
      const key = wordKey(w);
      if (key === "" || seen.has(key)) continue;
      seen.add(key);
      words.push(w);
    }
    if (words.length === 0) return { ok: false, issues: ["words: debe incluir al menos una palabra"] };
    if (words.length > config.maxWords) return { ok: false, issues: [`words: no puede superar ${config.maxWords} palabras`] };
    if (words.some((w) => w.length > config.maxWordLength)) {
      return { ok: false, issues: [`words: cada palabra no puede superar ${config.maxWordLength} caracteres`] };
    }
    return { ok: true, value: { words } };
  },
  // Solo cuenta respuestas aprobadas; cada una suma 1 por palabra distinta (por clave).
  aggregate(_config, records) {
    const approved = records.filter((r) => r.moderation === "approved");
    const byKey = new Map<string, { count: number; forms: Map<string, number> }>();
    for (const r of approved) {
      const inThis = new Set<string>();
      for (const raw of r.value.words) {
        const w = clean(raw);
        const key = wordKey(w);
        if (key === "" || inThis.has(key)) continue;
        inThis.add(key);
        const entry = byKey.get(key) ?? { count: 0, forms: new Map<string, number>() };
        entry.count += 1;
        entry.forms.set(w, (entry.forms.get(w) ?? 0) + 1);
        byKey.set(key, entry);
      }
    }
    const words = [...byKey.values()].map(({ count, forms }) => {
      const text = [...forms.entries()].sort((a, b) => b[1] - a[1] || es(a[0], b[0]))[0]![0];
      return { text, count };
    });
    words.sort((a, b) => b.count - a.count || es(a.text, b.text));
    return { type: "word-cloud", respondents: records.length, approvedCount: approved.length, words: words.slice(0, WORD_CLOUD_PUBLIC_LIMIT) };
  },
};
