import type { ErrorCode } from "@geek-slides/shared";
import { logger } from "firebase-functions/v2";
import { HttpsError, onCall, type FunctionsErrorCode } from "firebase-functions/v2/https";
import type { z, ZodType } from "zod";

export interface CallContext {
  uid: string;
  isAnonymous: boolean;
}

export class AppFailure extends Error {
  constructor(
    public readonly code: ErrorCode,
    message: string,
    public readonly details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = "AppFailure";
  }
}

export function fail(code: ErrorCode, message: string, details?: Record<string, unknown>): never {
  throw new AppFailure(code, message, details);
}

const HTTPS_CODE: Record<ErrorCode, FunctionsErrorCode> = {
  UNAUTHENTICATED: "unauthenticated",
  FORBIDDEN: "permission-denied",
  INVALID_ARGUMENT: "invalid-argument",
  INVALID_CODE: "invalid-argument",
  SESSION_FULL: "resource-exhausted",
  RATE_LIMITED: "resource-exhausted",
  SESSION_ENDED: "failed-precondition",
  REVISION_CONFLICT: "failed-precondition",
  STALE_ACTIVITY: "failed-precondition",
  ACTIVITY_CLOSED: "failed-precondition",
  ALREADY_SUBMITTED: "failed-precondition",
  UNAVAILABLE: "unavailable",
};

export function toHttpsError(e: unknown): HttpsError {
  if (e instanceof AppFailure) {
    return new HttpsError(HTTPS_CODE[e.code], e.message, { ...e.details, code: e.code });
  }
  return new HttpsError("internal", "Error interno. Inténtalo de nuevo.", { code: "UNAVAILABLE" });
}

export const DEFAULT_MAX_BYTES = 16_384;

interface RequestLike {
  auth?: { uid: string; token: { firebase?: { sign_in_provider?: string } } } | undefined;
  data?: unknown;
}

/** Comprobaciones puras: autenticación, tamaño y esquema. Lanza AppFailure. */
export function checkRequest<S extends ZodType>(
  request: RequestLike,
  schema: S,
  maxBytes: number,
): { ctx: CallContext; data: z.infer<S> } {
  if (!request.auth) fail("UNAUTHENTICATED", "Debes iniciar sesión.");
  if (Buffer.byteLength(JSON.stringify(request.data ?? null)) > maxBytes) {
    fail("INVALID_ARGUMENT", "La solicitud es demasiado grande.");
  }
  const parsed = schema.safeParse(request.data);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) =>
      i.path.length ? `${i.path.join(".")}: ${i.message}` : i.message,
    );
    fail("INVALID_ARGUMENT", "Datos inválidos.", { issues });
  }
  return {
    ctx: {
      uid: request.auth.uid,
      isAnonymous: request.auth.token.firebase?.sign_in_provider === "anonymous",
    },
    data: parsed.data,
  };
}

export function makeCallable<S extends ZodType, R>(
  schema: S,
  handler: (ctx: CallContext, data: z.infer<S>) => Promise<R>,
  opts?: { maxBytes?: number; name?: string },
) {
  return onCall(async (request) => {
    try {
      const { ctx, data } = checkRequest(request, schema, opts?.maxBytes ?? DEFAULT_MAX_BYTES);
      return await handler(ctx, data);
    } catch (e) {
      const err = toHttpsError(e);
      // Nunca se registra `data`: solo operación y código.
      if (!(e instanceof AppFailure)) {
        logger.error("callable_error", { op: opts?.name, code: "UNAVAILABLE" });
      }
      throw err;
    }
  });
}
