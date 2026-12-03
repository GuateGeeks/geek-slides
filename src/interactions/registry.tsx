import type { ComponentType } from "react";
import type { ActivityResults, PublicActivity, ResponseValue } from "@geek-slides/shared";
import { MobileInput as MultipleChoiceInput } from "./multiple-choice/MobileInput";
import { ResultsBars } from "./multiple-choice/ResultsBars";
import { MobileInput as FreeTextInput } from "./free-text/MobileInput";
import { MobileInput as ScaleInput } from "./scale/MobileInput";
import { TextList } from "./free-text/TextList";
import { ScaleResults } from "./scale/ScaleResults";
import { MobileInput as WordCloudInput } from "./word-cloud/MobileInput";
import { WordCloud } from "./word-cloud/WordCloud";

export interface MobileInputProps {
  activity: PublicActivity;
  disabled: boolean;
  onSubmit(value: ResponseValue): void;
}

export interface InteractionUi {
  MobileInput?: ComponentType<MobileInputProps>;
  Results?: ComponentType<{ results: ActivityResults; activity: PublicActivity }>;
  /** Los resultados piden un panel ancho. */
  wide?: boolean;
}

const UI: Record<string, InteractionUi> = {
  "multiple-choice": { MobileInput: MultipleChoiceInput, Results: ResultsBars },
  "free-text": { MobileInput: FreeTextInput, Results: TextList },
  scale: { MobileInput: ScaleInput, Results: ScaleResults },
  "word-cloud": { MobileInput: WordCloudInput, Results: WordCloud, wide: true },
};

export function getInteractionUi(type: string): InteractionUi | undefined {
  return UI[type];
}
