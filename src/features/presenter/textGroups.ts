import type { Moderation, ResponseRecord } from "@geek-slides/shared";

export interface TextRecord {
  id: string;
  text: string;
  moderation: Moderation;
  updatedAtMs: number;
}

/** Textos moderables (más recientes primero); ignora respuestas sin moderación o sin texto. */
export function toTextRecords(records: ResponseRecord[]): TextRecord[] {
  const out: TextRecord[] = [];
  for (const r of records) {
    if (r.moderation && "text" in r.value) out.push({ id: r.id, text: r.value.text, moderation: r.moderation, updatedAtMs: r.updatedAtMs });
  }
  return out.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
}

export function groupTexts(records: ResponseRecord[]): { pending: TextRecord[]; approved: TextRecord[]; hidden: TextRecord[] } {
  const items = toTextRecords(records);
  return {
    pending: items.filter((i) => i.moderation === "pending"),
    approved: items.filter((i) => i.moderation === "approved"),
    hidden: items.filter((i) => i.moderation === "hidden"),
  };
}
