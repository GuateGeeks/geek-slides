export const SHARED_READY = true;
export { ERROR_CODES, type ErrorCode } from "./errors";
export { idSchema, requestIdSchema } from "./ids";
export type { MultipleChoiceConfig, FreeTextConfig, ScaleConfig, Interaction } from "./interactions/types";
export {
  interactionSchema,
  parsePresentation,
  MAX_PRESENTATION_BYTES,
  type Slide,
  type PresentationFile,
  type ParseResult,
} from "./schema/presentation";
