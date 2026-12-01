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
