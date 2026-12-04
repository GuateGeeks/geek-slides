import type { ComponentType } from "react";
import type { ActivityResults, PublicActivity, ResponseValue, Team } from "@geek-slides/shared";
import { MobileInput as MultipleChoiceInput } from "./multiple-choice/MobileInput";
import { ResultsBars } from "./multiple-choice/ResultsBars";
import { MobileInput as FreeTextInput } from "./free-text/MobileInput";
import { MobileInput as ScaleInput } from "./scale/MobileInput";
import { TextList } from "./free-text/TextList";
import { ScaleResults } from "./scale/ScaleResults";
import { MobileInput as WordCloudInput } from "./word-cloud/MobileInput";
import { MobileInput as QuizInput } from "./quiz/MobileInput";
import { QuizResults } from "./quiz/QuizResults";
import { MobileInput as PinInput } from "./pin/MobileInput";
import { PinResults } from "./pin/PinResults";
import { MobileInput as TeamVoteInput } from "./team-vote/MobileInput";
import { TeamVoteResults } from "./team-vote/TeamVoteResults";
import { MobileInput as TeamLinkInput } from "./team-link/MobileInput";
import { TeamGallery } from "./team-link/TeamGallery";
import { WordCloud } from "./word-cloud/WordCloud";

export interface MobileInputProps {
  activity: PublicActivity;
  disabled: boolean;
  onSubmit(value: ResponseValue): void;
  /** Equipos de la presentación (null hasta formarlos) y equipo propio. */
  teams?: Team[] | null;
  teamId?: string | null;
  /** La persona ya respondió esta actividad: la entrada deja de fijar «Enviar» abajo (`SubmitBar` pasa al flujo). */
  answered?: boolean;
  /**
   * Respuesta propia ya enviada (la de esta pestaña o la que trae el servidor tras recargar). Opción múltiple, quiz y
   * escala parten de ella mientras la persona no toque nada: tras recargar, lo marcado es lo enviado (C3).
   */
  own?: ResponseValue | null;
}

export interface InteractionUi {
  MobileInput?: ComponentType<MobileInputProps>;
  /**
   * `own`: respuesta del propio participante (solo en el teléfono). `stage`: se pinta en el proyector (nadie hace clic).
   * `caption`: la pregunta en pequeño, que el quiz pone entre el veredicto y las barras (los demás no la usan).
   */
  Results?: ComponentType<{ results: ActivityResults; activity: PublicActivity; own?: ResponseValue | null; teams?: Team[] | null; stage?: boolean; caption?: string }>;
  /** Los resultados piden un panel ancho. */
  wide?: boolean;
}

const UI: Record<string, InteractionUi> = {
  "multiple-choice": { MobileInput: MultipleChoiceInput, Results: ResultsBars },
  "free-text": { MobileInput: FreeTextInput, Results: TextList },
  scale: { MobileInput: ScaleInput, Results: ScaleResults },
  quiz: { MobileInput: QuizInput, Results: QuizResults },
  "word-cloud": { MobileInput: WordCloudInput, Results: WordCloud, wide: true },
  pin: { MobileInput: PinInput, Results: PinResults, wide: true },
  "team-vote": { MobileInput: TeamVoteInput, Results: TeamVoteResults },
  "team-link": { MobileInput: TeamLinkInput, Results: TeamGallery, wide: true },
};

export function getInteractionUi(type: string): InteractionUi | undefined {
  return UI[type];
}
