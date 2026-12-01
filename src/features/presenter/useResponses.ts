import { useEffect, useState } from "react";
import { collection, onSnapshot, query, where } from "firebase/firestore";
import type { ResponseValue } from "@geek-slides/shared";
import { db } from "../../lib/firebase";
import { AppError } from "../../lib/errors";

/** Respuestas en vivo de una actividad (solo el propietario puede listarlas). Si la lectura falla, `error` se rellena y `retry()` re-suscribe. */
export function useResponses(
  sessionId: string,
  activityId: string | null,
): { responses: ResponseValue[]; error: AppError | null; retry: () => void } {
  const [attempt, setAttempt] = useState(0);
  const [value, setValue] = useState<{ responses: ResponseValue[]; error: AppError | null }>({ responses: [], error: null });
  useEffect(() => {
    setValue({ responses: [], error: null });
    if (!activityId) return;
    return onSnapshot(
      query(collection(db, "sessions", sessionId, "responses"), where("activityId", "==", activityId)),
      (snap) => setValue({ responses: snap.docs.map((d) => d.data().value as ResponseValue), error: null }),
      (err) =>
        setValue({
          responses: [],
          error: new AppError((err as { code?: string }).code === "permission-denied" ? "FORBIDDEN" : "UNAVAILABLE"),
        }),
    );
  }, [sessionId, activityId, attempt]);
  return { ...value, retry: () => setAttempt((n) => n + 1) };
}
