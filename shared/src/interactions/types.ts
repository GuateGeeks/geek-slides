export interface MultipleChoiceConfig {
  options: { id: string; label: string }[];
  multiple: boolean;
  minSelections: number;
  maxSelections: number;
}

export interface FreeTextConfig {
  maxLength: number;
}

export interface ScaleConfig {
  min: number;
  max: number;
  step: number;
  minLabel: string;
  maxLabel: string;
}

interface InteractionBase {
  id: string;
  prompt: string;
  revealPolicy: "presenter-controlled";
  allowUpdate: boolean;
  timeLimitSeconds: number | null;
}

export type Interaction =
  | (InteractionBase & { type: "multiple-choice"; config: MultipleChoiceConfig; resultMode: "bar-chart" })
  | (InteractionBase & { type: "free-text"; config: FreeTextConfig; resultMode: "moderated-list" })
  | (InteractionBase & { type: "scale"; config: ScaleConfig; resultMode: "distribution" });

export type ResponseValue = { optionIds: string[] } | { text: string } | { value: number };

export type Moderation = "pending" | "approved" | "hidden";

/** Una respuesta tal como está almacenada; `id` es el ID del documento `{activityId}__{uid}`. */
export interface ResponseRecord<V extends ResponseValue = ResponseValue> {
  id: string;
  value: V;
  moderation: Moderation | null;
  updatedAtMs: number;
}

export type ActivityResults =
  | { type: "multiple-choice"; respondents: number; counts: Record<string, number> }
  | { type: "free-text"; respondents: number; approvedCount: number; items: { id: string; text: string }[] }
  | { type: "scale"; respondents: number; distribution: Record<string, number>; mean: number | null };

export type PublicActivity = Pick<
  Interaction,
  "id" | "type" | "prompt" | "config" | "resultMode" | "revealPolicy" | "allowUpdate" | "timeLimitSeconds"
>;

export type ValidationResult<T> = { ok: true; value: T } | { ok: false; issues: string[] };

export interface InteractionModule<C, R extends ResponseValue, A extends ActivityResults> {
  type: Interaction["type"];
  validateResponse(config: C, value: unknown): ValidationResult<R>;
  aggregate(config: C, records: ResponseRecord<R>[]): A;
}
