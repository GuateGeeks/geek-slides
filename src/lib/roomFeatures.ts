// Única fuente de estas reglas para teléfono, proyector, panel y Geeky (spec 10.2).
import type { CheerState, PublicState } from "@geek-slides/shared";

/** Reacciones: en vivo y encendidas. Un estado público anterior a la Entrega 4 no trae el campo: cuenta como encendidas. */
export const reactionsActive = (state: PublicState): boolean =>
  state.status === "live" && (state.reactionsEnabled ?? true);

/** Estado rápido: solo en vivo. */
export const quickStatusActive = (state: PublicState): boolean => state.status === "live";

/** Ronda del Aplausómetro en curso. `serverNowMs` viene de `serverNow()`: `endsAtMs` es hora del servidor. */
export const cheerRunning = (cheer: CheerState | null | undefined, serverNowMs: number): boolean =>
  cheer != null && serverNowMs < cheer.endsAtMs;
