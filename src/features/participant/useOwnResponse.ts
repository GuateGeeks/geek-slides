import { useEffect, useState } from "react";
import { doc, onSnapshot } from "firebase/firestore";
import type { ResponseValue } from "@geek-slides/shared";
import { db } from "../../lib/firebase";

/** Respuesta propia a la actividad (o null si no existe todavía). */
export function useOwnResponse(sessionId: string, activityId: string | null, uid: string | null): ResponseValue | null {
  const [value, setValue] = useState<ResponseValue | null>(null);
  useEffect(() => {
    setValue(null);
    if (!activityId || !uid) return;
    return onSnapshot(
      doc(db, "sessions", sessionId, "responses", `${activityId}__${uid}`),
      (snap) => setValue(snap.exists() ? ((snap.data()?.value as ResponseValue | undefined) ?? null) : null),
      () => setValue(null),
    );
  }, [sessionId, activityId, uid]);
  return value;
}
