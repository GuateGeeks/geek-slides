import { useEffect, useState } from "react";
import { collection, onSnapshot, query, where } from "firebase/firestore";
import type { ResponseValue } from "@geek-slides/shared";
import { db } from "../../lib/firebase";
import { AppError } from "../../lib/errors";

/** `loaded` indica que ya llegó el primer snapshot. Respuestas en vivo de una actividad (solo el propietario puede listarlas). Si la lectura falla, `error` se rellena y `retry()` re-suscribe. */
export function useResponses(
  sessionId: string,
  activityId: string | null,
): { responses: ResponseValue[]; error: AppError | null; loaded: boolean; retry: () => void } {
  const [attempt, setAttempt] = useState(0);
  const [value, setValue] = useState<{ responses: ResponseValue[]; error: AppError | null; loaded: boolean }>({ responses: [], error: null, loaded: false });
  useEffect(() => {
    setValue({ responses: [], error: null, loaded: false });
    if (!activityId) return;
    return onSnapshot(
      query(collection(db, "sessions", sessionId, "responses"), where("activityId", "==", activityId)),
      (snap) => setValue({ responses: snap.docs.map((d) => d.data().value as ResponseValue), error: null, loaded: true }),
      (err) =>
        setValue({
          responses: [],
          loaded: false,
          error: new AppError((err as { code?: string }).code === "permission-denied" ? "FORBIDDEN" : "UNAVAILABLE"),
        }),
    );
  }, [sessionId, activityId, attempt]);
  return { ...value, retry: () => setAttempt((n) => n + 1) };
}
