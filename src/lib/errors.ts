import type { ErrorCode } from "@geek-slides/shared";

export class AppError extends Error {
  code: ErrorCode;
  details?: Record<string, unknown>;
  constructor(code: ErrorCode, details?: Record<string, unknown>) {
    super(messageFor(code));
    this.name = "AppError";
    this.code = code;
    this.details = details;
  }
}

const MESSAGES: Record<ErrorCode, string> = {
  UNAUTHENTICATED: "Necesitas iniciar sesión para continuar.",
  FORBIDDEN: "No tienes permiso para hacer esto.",
  INVALID_ARGUMENT: "Los datos enviados no son válidos. Revísalos e inténtalo de nuevo.",
  INVALID_CODE: "Ese código no es válido o ya caducó.",
  SESSION_FULL: "La sesión está llena.",
  SESSION_ENDED: "La sesión ya terminó.",
  REVISION_CONFLICT: "La sesión cambió en otra pestaña. Actualizamos el panel.",
  STALE_ACTIVITY: "El presentador cambió de actividad. Te mostramos la nueva.",
  ACTIVITY_CLOSED: "La actividad ya se cerró.",
  ALREADY_SUBMITTED: "Ya enviaste tu respuesta.",
  RATE_LIMITED: "Demasiados intentos. Espera un momento e inténtalo de nuevo.",
  UNAVAILABLE: "No pudimos conectar con el servidor. Inténtalo de nuevo.",
};

export function messageFor(code: ErrorCode): string {
  return MESSAGES[code];
}
