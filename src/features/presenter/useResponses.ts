import { useEffect, useState } from "react";
import { collection, onSnapshot, query, where } from "firebase/firestore";
import type { ResponseValue } from "@geek-slides/shared";
import { db } from "../../lib/firebase";

/** Respuestas en vivo de una actividad (solo el propietario puede listarlas). */
export function useResponses(sessionId: string, activityId: string | null): ResponseValue[] {
  const [values, setValues] = useState<ResponseValue[]>([]);
  useEffect(() => {
    setValues([]);
    if (!activityId) return;
    return onSnapshot(
      query(collection(db, "sessions", sessionId, "responses"), where("activityId", "==", activityId)),
      (snap) => setValues(snap.docs.map((d) => d.data().value as ResponseValue)),
      () => setValues([]),
    );
  }, [sessionId, activityId]);
  return values;
}
