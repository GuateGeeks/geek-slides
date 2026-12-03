import { moderationText, type Moderation, type ResponseRecord } from "@geek-slides/shared";

export interface TextRecord {
  id: string;
  text: string;
  moderation: Moderation;
  updatedAtMs: number;
  teamId: string | null;
  /** URL de una entrega por equipo (texto de un asistente: comprobar con `isHttpsUrl` antes de enlazarla). */
  url: string | null;
}

/** Textos moderables (más recientes primero); ignora respuestas sin moderación o sin texto moderable. */
export function toTextRecords(records: ResponseRecord[]): TextRecord[] {
  const out: TextRecord[] = [];
  for (const r of records) {
    if (!r.moderation) continue;
    const text = moderationText(r.value);
    if (text === null) continue;
    const url = "url" in r.value ? r.value.url : null;
    out.push({ id: r.id, text, moderation: r.moderation, updatedAtMs: r.updatedAtMs, teamId: r.teamId ?? null, url });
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
