import { useEffect, useState } from "react";
import { collection, onSnapshot, query, where } from "firebase/firestore";
import type { Moderation, ResponseRecord, ResponseValue } from "@geek-slides/shared";
import { db } from "../../lib/firebase";
import { AppError } from "../../lib/errors";

/** `loaded` indica que ya llegó el primer snapshot. Respuestas en vivo de una actividad (solo el propietario puede listarlas). Si la lectura falla, `error` se rellena y `retry()` re-suscribe. */
export function useResponses(
  sessionId: string,
  activityId: string | null,
): { records: ResponseRecord[]; error: AppError | null; loaded: boolean; retry: () => void } {
  const [attempt, setAttempt] = useState(0);
  const [value, setValue] = useState<{ records: ResponseRecord[]; error: AppError | null; loaded: boolean; key: string | null }>({ records: [], error: null, loaded: false, key: null });
  // Los datos se asocian a su actividad: en el render que cambia de actividad aún no se ha limpiado el estado
  // y las respuestas de la anterior no deben agregarse con la configuración de la nueva.
  const key = activityId ? `${sessionId}/${activityId}` : null;
  useEffect(() => {
    setValue({ records: [], error: null, loaded: false, key });
    if (!activityId) return;
    return onSnapshot(
      query(collection(db, "sessions", sessionId, "responses"), where("activityId", "==", activityId)),
      (snap) => setValue({
          key,
          records: snap.docs.map((d) => {
            const data = d.data();
            return {
              id: d.id,
              value: data.value as ResponseValue,
              moderation: (data.moderation as Moderation | undefined) ?? null,
              updatedAtMs: (data.updatedAt as { toMillis?: () => number } | undefined)?.toMillis?.() ?? 0,
              teamId: (data.teamId as string | null | undefined) ?? null,
            };
          }),
          error: null,
          loaded: true,
        }),
      (err) =>
        setValue({
          key,
          records: [],
          loaded: false,
          error: new AppError((err as { code?: string }).code === "permission-denied" ? "FORBIDDEN" : "UNAVAILABLE"),
        }),
    );
  }, [sessionId, activityId, attempt]);
  if (value.key !== key) return { records: [], error: null, loaded: false, retry: () => setAttempt((n) => n + 1) };
  const { records, error, loaded } = value;
  return { records, error, loaded, retry: () => setAttempt((n) => n + 1) };
}
