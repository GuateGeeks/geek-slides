export const SHARED_READY = true;
export { ERROR_CODES, type ErrorCode } from "./errors";
export { idSchema, requestIdSchema } from "./ids";
export type {
  MultipleChoiceConfig,
  FreeTextConfig,
  ScaleConfig,
  WordCloudConfig,
  QuizConfig,
  PinConfig,
  TeamVoteConfig,
  TeamLinkConfig,
  PublicQuizConfig,
  Interaction,
  ResponseValue,
  ResponseRecord,
  InteractionContext,
  Moderation,
  ActivityResults,
  PublicActivity,
} from "./interactions/types";
export {
  publicTextId,
  nextModeration,
  FREE_TEXT_PUBLIC_LIMIT,
  MODERATED_TYPES,
  isModerated,
  moderationText,
} from "./interactions/moderation";
export { isHttpsUrl } from "./https-url";
export { wordKey } from "./interactions/word-cloud";
export {
  validateResponse,
  sameResponse,
  aggregate,
  toPublicActivity,
  SUPPORTED_RESPONSE_TYPES,
} from "./interactions/registry";
export {
  interactionSchema,
  parsePresentation,
  MAX_PRESENTATION_BYTES,
  type Slide,
  type Layout,
  type PhoneContent,
  type PresentationFile,
  type ParseResult,
} from "./schema/presentation";
export { assignTeams, smallestTeam, teamSizes, type Team } from "./teams";
export type { SessionStatus, ActivityPhase, SessionState, CheerState, EffectState } from "./session/types";
export { initialSessionState } from "./session/types";
export { orderSlides, neighborSlideId } from "./session/slides";
export { commandSchema, applyCommand, isActivityOpen, type Command, type CommandResult } from "./session/commands";
export { buildPublicState, type PublicState } from "./session/public-state";
export { computeScoreboard, type Scoreboard } from "./session/scoreboard";
export { GEEKY_SLIDE_ACTIONS, GEEKY_SAY_MAX, type GeekySlideAction, type SlideGeeky } from "./geeky";
export * from "./live";
