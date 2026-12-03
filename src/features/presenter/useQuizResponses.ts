import { useEffect, useState } from "react";
import { collection, onSnapshot, query, where } from "firebase/firestore";
import type { ResponseValue } from "@geek-slides/shared";
import { db } from "../../lib/firebase";
import { AppError } from "../../lib/errors";

export interface QuizResponseRow {
  uid: string;
  activityId: string;
  value: ResponseValue;
}

type Value = { responses: QuizResponseRow[]; error: AppError | null; loaded: boolean };
const EMPTY: Value = { responses: [], error: null, loaded: false };

/**
 * Respuestas en vivo de varios quiz (solo el propietario puede listarlas). Sin ids no se suscribe.
 * Firestore admite hasta 30 valores en `in`: de sobra para los quiz de una charla.
 */
export function useQuizResponses(sessionId: string, quizIds: string[]): Value & { retry: () => void } {
  const [attempt, setAttempt] = useState(0);
  const [value, setValue] = useState<Value>(EMPTY);
  // El efecto depende de la lista por contenido, no por identidad del arreglo.
  const idsKey = quizIds.join("\u0000");
  useEffect(() => {
    setValue(EMPTY);
    const ids = idsKey === "" ? [] : idsKey.split("\u0000");
    if (ids.length === 0) return;
    return onSnapshot(
      query(collection(db, "sessions", sessionId, "responses"), where("activityId", "in", ids)),
      (snap) =>
        setValue({
          responses: snap.docs.map((d) => {
            const data = d.data();
            return { uid: data.uid as string, activityId: data.activityId as string, value: data.value as ResponseValue };
          }),
          error: null,
          loaded: true,
        }),
      (err) =>
        setValue({
          responses: [],
          loaded: false,
          error: new AppError((err as { code?: string }).code === "permission-denied" ? "FORBIDDEN" : "UNAVAILABLE"),
        }),
    );
  }, [sessionId, idsKey, attempt]);
  return { ...value, retry: () => setAttempt((n) => n + 1) };
}
