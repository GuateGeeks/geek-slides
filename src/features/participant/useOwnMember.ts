import { useEffect, useState } from "react";
import { doc, onSnapshot } from "firebase/firestore";
import { db } from "../../lib/firebase";

/** Documento de miembro propio: el equipo asignado (null mientras carga, sin equipo o si la lectura falla). */
export function useOwnMember(sessionId: string, uid: string | null): { teamId: string | null } {
  const [teamId, setTeamId] = useState<string | null>(null);
  useEffect(() => {
    setTeamId(null);
    if (!uid) return;
    return onSnapshot(
      doc(db, "sessions", sessionId, "members", uid),
      (snap) => setTeamId(snap.exists() ? ((snap.data()?.teamId as string | undefined) ?? null) : null),
      () => setTeamId(null),
    );
  }, [sessionId, uid]);
  return { teamId };
}
