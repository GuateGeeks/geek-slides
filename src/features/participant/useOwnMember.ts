import { useEffect, useState } from "react";
import { doc, onSnapshot } from "firebase/firestore";
import { db } from "../../lib/firebase";

export interface OwnMember {
  teamId: string | null;
  alias: string | null;
}

const EMPTY: OwnMember = { teamId: null, alias: null };

/** Documento de miembro propio: equipo asignado y alias (null mientras carga, si faltan o si la lectura falla). */
export function useOwnMember(sessionId: string, uid: string | null): OwnMember {
  const [member, setMember] = useState<OwnMember>(EMPTY);
  useEffect(() => {
    setMember(EMPTY);
    if (!uid) return;
    return onSnapshot(
      doc(db, "sessions", sessionId, "members", uid),
      (snap) => {
        const data = snap.exists() ? snap.data() : undefined;
        const teamId = typeof data?.teamId === "string" ? data.teamId : null;
        const alias = typeof data?.alias === "string" && data.alias !== "" ? data.alias : null;
        setMember({ teamId, alias });
      },
      () => setMember(EMPTY),
    );
  }, [sessionId, uid]);
  return member;
}
