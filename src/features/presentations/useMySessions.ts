import { useEffect, useState } from "react";
import { collection, limit, onSnapshot, orderBy, query, where } from "firebase/firestore";
import type { SessionStatus } from "@geek-slides/shared";
import { db } from "../../lib/firebase";
import { AppError } from "../../lib/errors";

export interface MySession {
  id: string;
  presentationId: string;
  joinCode: string;
  status: SessionStatus;
  createdAtMs: number;
}

/** Sesiones del presentador, más recientes primero. Sin suscripción si `uid` es null. `retry()` re-suscribe. */
export function useMySessions(uid: string | null): { sessions: MySession[]; error: AppError | null; loaded: boolean; retry: () => void } {
  const [attempt, setAttempt] = useState(0);
  const [value, setValue] = useState<{ sessions: MySession[]; error: AppError | null; loaded: boolean }>({ sessions: [], error: null, loaded: false });
  useEffect(() => {
    setValue({ sessions: [], error: null, loaded: false });
    if (!uid) return;
    return onSnapshot(
      query(collection(db, "sessions"), where("hostId", "==", uid), orderBy("createdAt", "desc"), limit(50)),
      (snap) =>
        setValue({
          sessions: snap.docs.map((d) => {
            const data = d.data();
            return {
              id: d.id,
              presentationId: String(data.presentationId ?? ""),
              joinCode: String(data.joinCode ?? ""),
              status: data.status as SessionStatus,
              createdAtMs: (data.createdAt as { toMillis?: () => number } | undefined)?.toMillis?.() ?? 0,
            };
          }),
          error: null,
          loaded: true,
        }),
      (err) =>
        setValue({
          sessions: [],
          loaded: false,
          error: new AppError((err as { code?: string }).code === "permission-denied" ? "FORBIDDEN" : "UNAVAILABLE"),
        }),
    );
  }, [uid, attempt]);
  return { ...value, retry: () => setAttempt((n) => n + 1) };
}
