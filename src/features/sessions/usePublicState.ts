import { useCallback, useEffect, useState } from "react";
import { doc, onSnapshot } from "firebase/firestore";
import type { PublicState } from "@geek-slides/shared";
import { db } from "../../lib/firebase";
import { AppError } from "../../lib/errors";

export type Connection = "connecting" | "live" | "offline";

/** Aplica un snapshot solo si es el primero o su revisión es mayor que la última aplicada. */
export function reducePublicState(prev: PublicState | null, next: PublicState): PublicState {
  return prev === null || next.revision > prev.revision ? next : prev;
}

export function usePublicState(sessionId: string): {
  state: PublicState | null;
  connection: Connection;
  error: AppError | null;
  retry: () => void;
  /** Aplica un estado conocido (p. ej. la respuesta de controlSession); solo avanza si su revisión es mayor. */
  apply: (next: PublicState) => void;
} {
  const [attempt, setAttempt] = useState(0);
  const [value, setValue] = useState<{ state: PublicState | null; connection: Connection; error: AppError | null }>({
    state: null,
    connection: "connecting",
    error: null,
  });
  useEffect(() => {
    setValue((prev) => ({ state: prev.state, connection: "connecting", error: null }));
    return onSnapshot(
      doc(db, "sessions", sessionId, "public", "state"),
      { includeMetadataChanges: true },
      (snap) => {
        const connection: Connection = snap.metadata.fromCache ? "offline" : "live";
        if (!snap.exists() && !snap.metadata.fromCache) {
          // Documento inexistente confirmado por el servidor: la sesión se borró.
          setValue({ state: null, connection, error: new AppError("SESSION_ENDED") });
          return;
        }
        setValue((prev) => ({
          state: snap.exists() ? reducePublicState(prev.state, snap.data() as PublicState) : prev.state,
          connection,
          error: null,
        }));
      },
      (err) => {
        const forbidden = (err as { code?: string }).code === "permission-denied";
        // Las reglas dependen del documento de sesión/miembro: si ya habíamos leído el estado y ahora se deniega,
        // lo que cambió fue que la sesión se borró (un acceso ajeno nunca llega a leer un estado).
        setValue((prev) => ({
          ...prev,
          connection: "offline",
          error: new AppError(forbidden ? (prev.state ? "SESSION_ENDED" : "FORBIDDEN") : "UNAVAILABLE"),
        }));
      },
    );
  }, [sessionId, attempt]);
  const apply = useCallback((next: PublicState) => {
    setValue((prev) => ({ ...prev, state: reducePublicState(prev.state, next) }));
  }, []);
  return { ...value, retry: () => setAttempt((n) => n + 1), apply };
}
