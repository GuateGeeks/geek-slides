import { useEffect, useState } from "react";
import { doc, onSnapshot } from "firebase/firestore";
import { db } from "../../lib/firebase";

export interface OwnMember {
  teamId: string | null;
  alias: string | null;
  /** Ya llegó una instantánea correcta de este miembro, exista o no el documento. */
  loaded: boolean;
}

const EMPTY: OwnMember = { teamId: null, alias: null, loaded: false };

/**
 * Documento de miembro propio: equipo asignado y alias (null mientras carga, si faltan o si la lectura falla).
 * `loaded` es `false` hasta la primera instantánea, tras un error del oyente, sin `uid` y al cambiar de `uid`:
 * quien compara «antes no tenía equipo» con «ahora sí» necesita saber que el «antes» era un dato y no un hueco.
 */
export function useOwnMember(sessionId: string, uid: string | null): OwnMember {
  const key = uid === null ? null : `${sessionId}/${uid}`;
  const [seen, setSeen] = useState<{ key: string; member: OwnMember } | null>(null);
  useEffect(() => {
    if (uid === null) return;
    const subscribed = `${sessionId}/${uid}`;
    const unsubscribe = onSnapshot(
      doc(db, "sessions", sessionId, "members", uid),
      (snap) => {
        const data = snap.exists() ? snap.data() : undefined;
        const teamId = typeof data?.teamId === "string" ? data.teamId : null;
        const alias = typeof data?.alias === "string" && data.alias !== "" ? data.alias : null;
        setSeen({ key: subscribed, member: { teamId, alias, loaded: true } });
      },
      () => setSeen(null),
    );
    return () => {
      unsubscribe();
      // Quien vuelva a escuchar a este mismo miembro empieza sin nada leído.
      setSeen(null);
    };
  }, [sessionId, uid]);
  // Lo leído de otra sesión u otra persona no vale ni un pintado.
  return seen !== null && seen.key === key ? seen.member : EMPTY;
}
