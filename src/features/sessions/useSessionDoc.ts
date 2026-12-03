import { useEffect, useState } from "react";
import { doc, onSnapshot } from "firebase/firestore";
import { db } from "../../lib/firebase";
import { AppError } from "../../lib/errors";

export interface SessionDoc {
  hostId: string;
  presentationId: string;
  versionId: string;
  status: "lobby" | "live" | "ended";
  currentSlideId: string | null;
  joinCode: string;
  liveResults: boolean;
  autoApproveText?: boolean;
  /** Campos de la Entrega 3: una sesión antigua no los trae (se normalizan al leer). */
  teamSizes?: Record<string, number>;
  teamsFormed?: boolean;
  startedAtMs?: number | null;
  timerEndsAtMs?: number | null;
  scoreboardNames?: boolean;
  createdAt?: { toMillis(): number };
  updatedAt?: { toMillis(): number };
}

/** Documento privado de la sesión (solo lo lee el propietario). `error` se limpia al reintentar o al recibir datos. */
export function useSessionDoc(sessionId: string): { session: SessionDoc | null; loaded: boolean; error: AppError | null; retry: () => void } {
  const [attempt, setAttempt] = useState(0);
  const [value, setValue] = useState<{ session: SessionDoc | null; loaded: boolean; error: AppError | null }>({ session: null, loaded: false, error: null });
  useEffect(() => {
    setValue({ session: null, loaded: false, error: null });
    return onSnapshot(
      doc(db, "sessions", sessionId),
      (snap) => setValue({ session: snap.exists() ? normalize(snap.data() as SessionDoc) : null, loaded: true, error: null }),
      (err) =>
        setValue({
          session: null,
          loaded: false,
          error: new AppError((err as { code?: string }).code === "permission-denied" ? "FORBIDDEN" : "UNAVAILABLE"),
        }),
    );
  }, [sessionId, attempt]);
  return { ...value, retry: () => setAttempt((n) => n + 1) };
}

function normalize(d: SessionDoc): SessionDoc {
  return {
    ...d,
    teamSizes: d.teamSizes ?? {},
    teamsFormed: d.teamsFormed ?? false,
    startedAtMs: d.startedAtMs ?? null,
    timerEndsAtMs: d.timerEndsAtMs ?? null,
    scoreboardNames: d.scoreboardNames ?? false,
  };
}
