import { ERROR_CODES, type ErrorCode } from "@geek-slides/shared";
import { AppError } from "./errors";
import { newRequestId } from "./requestId";

type CallFn = (name: string, payload: unknown) => Promise<{ data: unknown }>;

export interface CallOptions {
  requestId?: string;
  retries?: number;
  call?: CallFn;
}

const RETRYABLE = new Set(["functions/unavailable", "functions/deadline-exceeded"]);

const defaultCall: CallFn = async (name, payload) => {
  // Import diferido: las pruebas unitarias no inicializan Firebase.
  const [{ httpsCallable }, { functions }] = await Promise.all([import("firebase/functions"), import("./firebase")]);
  return httpsCallable(functions, name)(payload);
};

function isErrorCode(v: unknown): v is ErrorCode {
  return typeof v === "string" && (ERROR_CODES as readonly string[]).includes(v);
}

function isRetryable(err: unknown): boolean {
  if (err instanceof AppError) return false;
  const code = (err as { code?: unknown } | null)?.code;
  if (typeof code !== "string") return true; // error de red sin código
  // Una conexión caída llega como functions/internal (status 0) sin details.code.
  if (code === "functions/internal") return true;
  return RETRYABLE.has(code);
}

function toAppError(err: unknown): AppError {
  if (err instanceof AppError) return err;
  const e = err as { details?: Record<string, unknown> } | null;
  const code = e?.details?.code;
  if (isErrorCode(code)) return new AppError(code, e?.details);
  return new AppError("UNAVAILABLE");
}

export async function callFunction<TIn extends object, TOut>(name: string, data: TIn, opts: CallOptions = {}): Promise<TOut> {
  const call = opts.call ?? defaultCall;
  const retries = opts.retries ?? 2;
  const requestId = opts.requestId ?? newRequestId();
  const payload = { ...data, requestId };
  for (let attempt = 0; ; attempt++) {
    try {
      const res = await call(name, payload);
      return res.data as TOut;
    } catch (err) {
      const hasAppCode = isErrorCode((err as { details?: { code?: unknown } } | null)?.details?.code);
      if (attempt < retries && !hasAppCode && isRetryable(err)) {
        await new Promise((r) => setTimeout(r, 200 * 2 ** attempt));
        continue;
      }
      throw toAppError(err);
    }
  }
}
