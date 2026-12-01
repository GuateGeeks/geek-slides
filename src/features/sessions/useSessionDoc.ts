import { useEffect, useState } from "react";
import { doc, onSnapshot } from "firebase/firestore";
import { db } from "../../lib/firebase";

export interface SessionDoc {
  hostId: string;
  presentationId: string;
  versionId: string;
  status: "lobby" | "live" | "ended";
  currentSlideId: string | null;
  joinCode: string;
  liveResults: boolean;
}

/** Documento privado de la sesión (solo lo lee el propietario). */
export function useSessionDoc(sessionId: string): SessionDoc | null {
  const [value, setValue] = useState<SessionDoc | null>(null);
  useEffect(() => {
    setValue(null);
    return onSnapshot(
      doc(db, "sessions", sessionId),
      (snap) => setValue(snap.exists() ? (snap.data() as SessionDoc) : null),
      () => setValue(null),
    );
  }, [sessionId]);
  return value;
}
