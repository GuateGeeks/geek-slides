import { useEffect, useState } from "react";
import { onValue, ref } from "firebase/database";
import { rtdb } from "../../lib/firebase";

/** Los oyentes del anfitrión confirman al estado de React como mucho una vez por ventana (spec 14, regla 10). */
const COMMIT_MS = 500;

/**
 * Número de UIDs con al menos una conexión (aproximado). 0 hasta la primera instantánea y tras un error.
 * La última cuenta se guarda aparte y se confirma al estado como mucho cada `COMMIT_MS`: una sala entera
 * entrando a la vez no repinta a quien lo usa en cada conexión.
 */
export function usePresenceCount(sessionId: string): number {
  const [seen, setSeen] = useState({ sessionId, count: 0 });

  useEffect(() => {
    /** Lo que React tiene confirmado de esta suscripción y la última cuenta que llegó. */
    let committed = 0;
    let latest = 0;
    let cooling: ReturnType<typeof setTimeout> | null = null;
    let waiting = false;

    const commit = (): boolean => {
      if (committed === latest) return false;
      committed = latest;
      setSeen({ sessionId, count: latest });
      return true;
    };
    const afterWindow = () => {
      cooling = null;
      if (!waiting) return;
      waiting = false;
      if (commit()) cooling = setTimeout(afterWindow, COMMIT_MS);
    };

    const unsubscribe = onValue(
      ref(rtdb, `liveSessions/${sessionId}/presence`),
      (snap) => {
        let n = 0;
        snap.forEach((child) => {
          if (child.hasChildren()) n++;
        });
        latest = n;
        if (cooling !== null) waiting = true;
        else if (commit()) cooling = setTimeout(afterWindow, COMMIT_MS);
      },
      () => {
        // Sin permiso: 0 ya, sin esperar a la ventana.
        if (cooling !== null) clearTimeout(cooling);
        cooling = null;
        waiting = false;
        latest = 0;
        commit();
      },
    );
    return () => {
      unsubscribe();
      if (cooling !== null) clearTimeout(cooling);
      // Quien vuelva a escuchar (otra sesión, o esta misma más tarde) empieza de cero.
      setSeen((prev) => (prev.count === 0 ? prev : { sessionId, count: 0 }));
    };
  }, [sessionId]);

  // La cuenta de otra sesión no vale ni un pintado.
  return seen.sessionId === sessionId ? seen.count : 0;
}
