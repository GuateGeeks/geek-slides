import type { Team } from "../teams";

export interface MultipleChoiceConfig {
  options: { id: string; label: string }[];
  multiple: boolean;
  minSelections: number;
  maxSelections: number;
}

export interface FreeTextConfig {
  maxLength: number;
}

export interface WordCloudConfig {
  maxWords: number;
  maxWordLength: number;
}

export interface QuizConfig {
  options: { id: string; label: string }[];
  correctOptionId: string;
  points: number;
}

/** Configuración pública del quiz: nunca incluye la respuesta correcta. */
export type PublicQuizConfig = Omit<QuizConfig, "correctOptionId">;

export interface ScaleConfig {
  min: number;
  max: number;
  step: number;
  minLabel: string;
  maxLabel: string;
  /** ID de otra actividad `scale` anterior (mismo min/max/step) cuyas respuestas se muestran como «antes». */
  compareWith?: string;
}

export interface TeamVoteConfig {
  allowOwnTeam: boolean;
}

export interface TeamLinkConfig {
  noteMaxLength: number;
}

export interface PinConfig {
  xMinLabel: string;
  xMaxLabel: string;
  yMinLabel: string;
  yMaxLabel: string;
  imageUrl: string | null;
}

interface InteractionBase {
  id: string;
  prompt: string;
  revealPolicy: "presenter-controlled";
  allowUpdate: boolean;
  timeLimitSeconds: number | null;
}

export type Interaction =
  | (InteractionBase & { type: "multiple-choice"; config: MultipleChoiceConfig; resultMode: "bar-chart" | "donut" })
  | (InteractionBase & { type: "free-text"; config: FreeTextConfig; resultMode: "moderated-list" })
  | (InteractionBase & { type: "scale"; config: ScaleConfig; resultMode: "distribution" })
  | (InteractionBase & { type: "word-cloud"; config: WordCloudConfig; resultMode: "word-cloud" })
  | (InteractionBase & { type: "quiz"; config: QuizConfig; resultMode: "quiz" })
  | (InteractionBase & { type: "pin"; config: PinConfig; resultMode: "scatter" })
  | (InteractionBase & { type: "team-vote"; config: TeamVoteConfig; resultMode: "bar-chart" })
  | (InteractionBase & { type: "team-link"; config: TeamLinkConfig; resultMode: "gallery" });

export type ResponseValue = { optionIds: string[] } | { text: string } | { value: number } | { words: string[] } | { x: number; y: number }
  | { teamId: string }
  | { url: string; note: string };

export type Moderation = "pending" | "approved" | "hidden";

/** Una respuesta tal como está almacenada; `id` es el ID del documento `{activityId}__{uid}`. */
export interface ResponseRecord<V extends ResponseValue = ResponseValue> {
  id: string;
  value: V;
  moderation: Moderation | null;
  updatedAtMs: number;
  /** Equipo del miembro al enviar; null o ausente si no tenía. */
  teamId?: string | null;
}

/** Contexto opcional de validación y agregación: equipos de la presentación, equipo de quien envía y respuestas de referencia. */
export interface InteractionContext {
  teams?: Team[];
  teamId?: string | null;
  baseline?: ResponseRecord[];
}

export interface ScaleDistribution {
  respondents: number;
  distribution: Record<string, number>;
  mean: number | null;
}

export type ActivityResults =
  | { type: "multiple-choice"; respondents: number; counts: Record<string, number> }
  | { type: "free-text"; respondents: number; approvedCount: number; items: { id: string; text: string }[] }
  | ({ type: "scale" } & ScaleDistribution & { baseline?: ScaleDistribution })
  | { type: "word-cloud"; respondents: number; approvedCount: number; words: { text: string; count: number }[] }
  | { type: "quiz"; respondents: number; counts: Record<string, number>; correctOptionId: string; correctCount: number }
  | { type: "pin"; respondents: number; points: { x: number; y: number }[] }
  | { type: "team-vote"; respondents: number; counts: Record<string, number> }
  | { type: "team-link"; respondents: number; entries: { teamId: string; url: string; note: string }[] };

type PublicKeys = "id" | "type" | "prompt" | "config" | "resultMode" | "revealPolicy" | "allowUpdate" | "timeLimitSeconds";

/** Lo que ven los teléfonos: unión por tipo; el quiz lleva `PublicQuizConfig` (sin `correctOptionId`). */
type PublicOf<I extends Interaction> = I extends { type: "quiz" }
  ? Omit<Pick<I, PublicKeys>, "config"> & { config: PublicQuizConfig }
  : Pick<I, PublicKeys>;

export type PublicActivity = Interaction extends infer I ? (I extends Interaction ? PublicOf<I> : never) : never;

export type ValidationResult<T> = { ok: true; value: T } | { ok: false; issues: string[] };

export interface InteractionModule<C, R extends ResponseValue, A extends ActivityResults> {
  type: Interaction["type"];
  validateResponse(config: C, value: unknown, ctx: InteractionContext): ValidationResult<R>;
  aggregate(config: C, records: ResponseRecord<R>[], ctx: InteractionContext): A;
}
