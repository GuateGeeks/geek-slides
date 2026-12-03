import { useEffect, useState } from "react";
import { collection, onSnapshot } from "firebase/firestore";
import { db } from "../../lib/firebase";
import { AppError } from "../../lib/errors";

export interface MemberRow {
  uid: string;
  alias: string | null;
  admittedAtMs: number;
  teamId: string | null;
}

type Value = { members: MemberRow[]; error: AppError | null; loaded: boolean };
const EMPTY: Value = { members: [], error: null, loaded: false };

/**
 * Miembros de la sesión en vivo (solo el propietario puede listarlos). Con `enabled` en falso no se suscribe.
 * Los alias son texto sin moderar: solo para vistas privadas del panel.
 */
export function useMembers(sessionId: string, enabled: boolean): Value & { retry: () => void } {
  const [attempt, setAttempt] = useState(0);
  const [value, setValue] = useState<Value>(EMPTY);
  useEffect(() => {
    setValue(EMPTY);
    if (!enabled) return;
    return onSnapshot(
      collection(db, "sessions", sessionId, "members"),
      (snap) =>
        setValue({
          members: snap.docs.map((d) => {
            const data = d.data();
            return {
              uid: d.id,
              alias: typeof data.alias === "string" && data.alias !== "" ? data.alias : null,
              admittedAtMs: (data.admittedAt as { toMillis?: () => number } | undefined)?.toMillis?.() ?? 0,
              teamId: typeof data.teamId === "string" ? data.teamId : null,
            };
          }),
          error: null,
          loaded: true,
        }),
      (err) =>
        setValue({
          members: [],
          loaded: false,
          error: new AppError((err as { code?: string }).code === "permission-denied" ? "FORBIDDEN" : "UNAVAILABLE"),
        }),
    );
  }, [sessionId, enabled, attempt]);
  return { ...value, retry: () => setAttempt((n) => n + 1) };
}
