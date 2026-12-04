// Textos y ritmos del cliente para lo efímero (spec 10.1). No viajan a las funciones: lo que el
// esquema y las reglas de RTDB reflejan vive en `shared/src/live.ts`.
import type { QuickStatus } from "@geek-slides/shared";

export const REACTIONS = [
  { emoji: "👏", label: "Aplauso" }, // U+1F44F
  { emoji: "❤️", label: "Me encanta" }, // U+2764 U+FE0F (el selector de variación es obligatorio para el color)
  { emoji: "😂", label: "Me da risa" }, // U+1F602
  { emoji: "🤯", label: "Me sorprende" }, // U+1F92F
  { emoji: "🔥", label: "Buenísimo" }, // U+1F525
] as const; // REACTIONS.length === REACTION_COUNT (prueba)
export type ReactionIndex = 0 | 1 | 2 | 3 | 4;
export const QUICK_STATUS_LABELS: Record<QuickStatus, string> = {
  pregunta: "Tengo una pregunta",
  perdido: "Me perdí",
  listo: "Listo",
};
export const REACTION_COOLDOWN_MS = 1000; // siempre más lento que la regla, para absorber la red
export const STATUS_DEBOUNCE_MS = 1500;
export const CLAP_FLUSH_MS = 500;
export const REACTION_MAX_AGE_MS = 5000;
export const CLAP_MAX_AGE_MS = 1500;
export const EFFECT_MAX_AGE_MS = 5000; // un «Celebrar» más viejo que esto (reloj de servidor) no se reproduce
export const MAX_FLOATERS = 24;
export const CHEER_WINDOW_MS = 2000;
export const CHEER_FULL_RATE = 5; // aplausos por segundo y persona que llenan el medidor
export const CHEER_UID_MAX_RATE = 5; // tope por persona: una cuenta nunca vale más que una persona entusiasta
export const CHEER_MIN_AUDIENCE = 4;
export const CHEER_GRACE_MS = 1000;
