import { useEffect, useState } from "react";
import { collection, onSnapshot } from "firebase/firestore";
import type { Moderation, ResponseRecord, ResponseValue } from "@geek-slides/shared";
import { db } from "../../lib/firebase";
import { AppError } from "../../lib/errors";

export type ReportRecord = ResponseRecord & { activityId: string };

/** Todas las respuestas de la sesión (solo el propietario puede listarlas). `retry()` re-suscribe. */
export function useAllResponses(sessionId: string): { records: ReportRecord[]; error: AppError | null; loaded: boolean; retry: () => void } {
  const [attempt, setAttempt] = useState(0);
  const [value, setValue] = useState<{ records: ReportRecord[]; error: AppError | null; loaded: boolean }>({ records: [], error: null, loaded: false });
  useEffect(() => {
    setValue({ records: [], error: null, loaded: false });
    return onSnapshot(
      collection(db, "sessions", sessionId, "responses"),
      (snap) =>
        setValue({
          records: snap.docs.map((d) => {
            const data = d.data();
            return {
              id: d.id,
              activityId: data.activityId as string,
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
          records: [],
          loaded: false,
          error: new AppError((err as { code?: string }).code === "permission-denied" ? "FORBIDDEN" : "UNAVAILABLE"),
        }),
    );
  }, [sessionId, attempt]);
  return { ...value, retry: () => setAttempt((n) => n + 1) };
}
