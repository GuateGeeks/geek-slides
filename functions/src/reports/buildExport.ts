import {
  aggregate,
  isModerated,
  orderSlides,
  type ActivityResults,
  type Interaction,
  type ResponseRecord,
  type ResponseValue,
  type Slide,
  type Team,
} from "@geek-slides/shared";

export interface SessionDocLike {
  id: string;
  status: string;
  versionId: string;
  createdAtMs: number;
}

export interface ExportJson {
  session: { id: string; status: string; versionId: string; createdAt: string };
  presentation: { title: string; versionLabel: string };
  teams: Team[] | null;
  activities: {
    id: string;
    prompt: string;
    type: Interaction["type"];
    config: Interaction["config"];
    results: ActivityResults;
    responses: {
      participant: string;
      alias: string | null;
      value: ResponseValue;
      moderation: ResponseRecord["moderation"];
      teamId: string | null;
      createdAt: string;
      updatedAt: string;
    }[];
  }[];
}

export interface ExportInput {
  session: SessionDocLike;
  presentationTitle: string;
  versionLabel: string;
  slug: string;
  slides: Slide[];
  members: { uid: string; alias: string | null; admittedAtMs: number; teamId?: string | null }[];
  /** Equipos de la presentación; null si no tiene. */
  teams: Team[] | null;
  responses: (ResponseRecord & { uid: string; activityId: string; createdAtMs: number })[];
}

export const CSV_HEADER = [
  "actividad_id", "pregunta", "tipo", "participante", "alias", "valor", "moderacion", "creado", "actualizado", "equipo",
];

const UNKNOWN = "Participante ?";
const iso = (ms: number) => new Date(ms).toISOString();

function displayValue(interaction: Interaction, value: ResponseValue, teams: Team[] | null): string {
  if (interaction.type === "multiple-choice" || interaction.type === "quiz") {
    const ids = "optionIds" in value ? value.optionIds : [];
    const labels = interaction.config.options.filter((o) => ids.includes(o.id)).map((o) => o.label).join(" | ");
    if (interaction.type !== "quiz" || !labels) return labels;
    return `${labels} (${ids.includes(interaction.config.correctOptionId) ? "correcta" : "incorrecta"})`;
  }
  if (interaction.type === "free-text") return "text" in value ? value.text : "";
  if (interaction.type === "pin") return "x" in value ? `x=${value.x}; y=${value.y}` : "";
  if (interaction.type === "word-cloud") return "words" in value ? value.words.join(" | ") : "";
  if (interaction.type === "team-vote") {
    return "teamId" in value ? (teams?.find((t) => t.id === value.teamId)?.name ?? value.teamId) : "";
  }
  if (interaction.type === "team-link") {
    if (!("url" in value)) return "";
    return value.note ? `${value.url} — ${value.note}` : value.url;
  }
  return "value" in value ? String(value.value) : "";
}

/** Construye filas CSV y JSON de exportación. Pura: sin Firestore. Nunca incluye UIDs. */
export function buildExport(input: ExportInput): { rows: string[][]; json: ExportJson; baseName: string } {
  const sorted = [...input.members].sort((a, b) => a.admittedAtMs - b.admittedAtMs || a.uid.localeCompare(b.uid));
  const people = new Map(sorted.map((m, i) => [m.uid, { label: `Participante ${i + 1}`, alias: m.alias }]));
  const who = (uid: string) => people.get(uid) ?? { label: UNKNOWN, alias: null };

  const teamName = (id: string | null | undefined) => (id ? (input.teams?.find((t) => t.id === id)?.name ?? "") : "");
  const sortedResponses = (activityId: string) =>
    input.responses
      .filter((r) => r.activityId === activityId)
      .sort((a, b) => a.createdAtMs - b.createdAtMs || a.id.localeCompare(b.id));

  const rows: string[][] = [CSV_HEADER];
  const activities: ExportJson["activities"] = [];
  for (const slide of orderSlides(input.slides)) {
    const it = slide.interaction;
    if (!it) continue;
    const mine = sortedResponses(it.id);
    const compareWith = it.type === "scale" ? it.config.compareWith : undefined;
    const baseline = compareWith ? sortedResponses(compareWith) : undefined;
    for (const r of mine) {
      const p = who(r.uid);
      rows.push([
        it.id, it.prompt, it.type, p.label, p.alias ?? "", displayValue(it, r.value, input.teams),
        isModerated(it.type) ? (r.moderation ?? "") : "", iso(r.createdAtMs), iso(r.updatedAtMs), teamName(r.teamId),
      ]);
    }
    activities.push({
      id: it.id,
      prompt: it.prompt,
      type: it.type,
      config: it.config,
      results: aggregate(it, mine, { teams: input.teams ?? undefined, baseline }),
      responses: mine.map((r) => ({
        participant: who(r.uid).label,
        alias: who(r.uid).alias,
        value: r.value,
        moderation: r.moderation,
        teamId: r.teamId ?? null,
        createdAt: iso(r.createdAtMs),
        updatedAt: iso(r.updatedAtMs),
      })),
    });
  }

  const json: ExportJson = {
    session: {
      id: input.session.id,
      status: input.session.status,
      versionId: input.session.versionId,
      createdAt: iso(input.session.createdAtMs),
    },
    presentation: { title: input.presentationTitle, versionLabel: input.versionLabel },
    teams: input.teams,
    activities,
  };
  const baseName = `geek-slides-${input.slug}-${iso(input.session.createdAtMs).slice(0, 10)}`;
  return { rows, json, baseName };
}
