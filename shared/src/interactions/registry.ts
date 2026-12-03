import type { ParseResult } from "../schema/presentation";
import { freeText } from "./free-text";
import { quiz } from "./quiz";
import { multipleChoice } from "./multiple-choice";
import { pin } from "./pin";
import { scale } from "./scale";
import { teamLink } from "./team-link";
import { teamVote } from "./team-vote";
import { wordCloud } from "./word-cloud";
import type {
  ActivityResults,
  Interaction,
  InteractionContext,
  InteractionModule,
  PublicActivity,
  ResponseRecord,
  ResponseValue,
} from "./types";

// Módulos con tipos concretos; el registro los trata de forma uniforme.
type AnyModule = InteractionModule<any, any, ActivityResults>;

const registry: Record<Interaction["type"], AnyModule> = {
  "multiple-choice": multipleChoice,
  "free-text": freeText,
  scale,
  "word-cloud": wordCloud,
  quiz,
  pin,
  "team-vote": teamVote,
  "team-link": teamLink,
};

/** Tipos que aceptan envíos en esta entrega. */
export const SUPPORTED_RESPONSE_TYPES = ["multiple-choice", "free-text", "scale", "word-cloud", "quiz", "pin", "team-vote", "team-link"] as const;

const UNKNOWN = "tipo de actividad desconocido";

function moduleFor(interaction: Interaction): AnyModule | undefined {
  return Object.hasOwn(registry, interaction.type) ? registry[interaction.type] : undefined;
}

export function validateResponse(
  interaction: Interaction,
  value: unknown,
  ctx?: InteractionContext,
): ParseResult<ResponseValue> {
  const m = moduleFor(interaction);
  if (!m) return { ok: false, issues: [UNKNOWN] };
  return m.validateResponse(interaction.config, value, ctx ?? {});
}

export function aggregate(interaction: Interaction, records: ResponseRecord[], ctx?: InteractionContext): ActivityResults {
  const m = moduleFor(interaction);
  if (!m) throw new Error(UNKNOWN);
  return m.aggregate(interaction.config, records, ctx ?? {});
}

export function sameResponse(a: ResponseValue, b: ResponseValue): boolean {
  if ("optionIds" in a && "optionIds" in b) {
    return a.optionIds.length === b.optionIds.length && a.optionIds.every((id, i) => id === b.optionIds[i]);
  }
  if ("text" in a && "text" in b) return a.text === b.text;
  if ("words" in a && "words" in b) {
    return a.words.length === b.words.length && a.words.every((w, i) => w === b.words[i]);
  }
  if ("value" in a && "value" in b) return a.value === b.value;
  if ("x" in a && "x" in b) return a.x === b.x && a.y === b.y;
  if ("teamId" in a && "teamId" in b) return a.teamId === b.teamId;
  if ("url" in a && "url" in b) return a.url === b.url && a.note === b.note;
  return false;
}

export function toPublicActivity(i: Interaction): PublicActivity {
  // El quiz nunca publica la respuesta correcta: solo viaja en los resultados publicados.
  const config = i.type === "quiz" ? { options: i.config.options, points: i.config.points } : i.config;
  return {
    id: i.id,
    type: i.type,
    prompt: i.prompt,
    config,
    resultMode: i.resultMode,
    revealPolicy: i.revealPolicy,
    allowUpdate: i.allowUpdate,
    timeLimitSeconds: i.timeLimitSeconds,
  } as PublicActivity;
}
