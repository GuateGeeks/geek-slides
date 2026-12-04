// Conteos de estado rápido del panel (spec 10.4). Vive en un componente hoja: confirma al estado de
// React como mucho cada `COMMIT_MS` (spec 14, regla 10) y solo cuando cambia algún número.
import { useEffect, useMemo, useState } from "react";
import { onValue, ref } from "firebase/database";
import { rtdb } from "../../lib/firebase";
import { tallyQuickStatus, totalsAt, type QuickStatusTally, type QuickStatusTotals } from "./quickStatusCounts";

const COMMIT_MS = 500;
const EMPTY: QuickStatusTally = new Map();

function sameTally(a: QuickStatusTally, b: QuickStatusTally): boolean {
  if (a === b) return true;
  if (a.size !== b.size) return false;
  for (const [slide, x] of a) {
    const y = b.get(slide);
    if (y === undefined || x.pregunta !== y.pregunta || x.perdido !== y.perdido || x.listo !== y.listo) return false;
  }
  return true;
}

/**
 * Cuántas personas marcaron cada estado en el slide `(h, v)`. Se suscribe a `liveSessions/{sid}/status`
 * solo con `active`; inactivo devuelve ceros. Cada instantánea se resume dentro del callback en conteos
 * por slide (nunca se guarda el nodo crudo ni quién marcó qué): por eso cambiar de slide recalcula con la
 * última instantánea sin volver a suscribirse, y volver a un slide ya visitado vuelve a contar los suyos.
 */
export function useQuickStatusCounts(sessionId: string, h: number, v: number, active: boolean): QuickStatusTotals {
  const [seen, setSeen] = useState<{ sessionId: string; tally: QuickStatusTally }>({ sessionId, tally: EMPTY });

  useEffect(() => {
    if (!active) return;
    /** Lo que React tiene confirmado de esta suscripción y lo último que llegó. */
    let committed = EMPTY;
    let latest = EMPTY;
    let cooling: ReturnType<typeof setTimeout> | null = null;
    let waiting = false;

    const commit = (): boolean => {
      if (sameTally(committed, latest)) return false;
      committed = latest;
      setSeen({ sessionId, tally: latest });
      return true;
    };
    const afterWindow = () => {
      cooling = null;
      if (!waiting) return;
      waiting = false;
      if (commit()) cooling = setTimeout(afterWindow, COMMIT_MS);
    };
    const offer = (tally: QuickStatusTally) => {
      latest = tally;
      if (cooling !== null) waiting = true;
      else if (commit()) cooling = setTimeout(afterWindow, COMMIT_MS);
    };

    const unsubscribe = onValue(
      ref(rtdb, `liveSessions/${sessionId}/status`),
      (snap) => offer(tallyQuickStatus(snap.val())),
      () => {
        // Sin permiso (la sesión se fue): ceros ya, sin esperar a la ventana.
        if (cooling !== null) clearTimeout(cooling);
        cooling = null;
        waiting = false;
        latest = EMPTY;
        commit();
      },
    );
    return () => {
      unsubscribe();
      if (cooling !== null) clearTimeout(cooling);
      // Quien vuelva a escuchar (otra sesión, o esta misma tras apagarse) no hereda lo que quedó.
      setSeen((prev) => (prev.tally === EMPTY ? prev : { sessionId, tally: EMPTY }));
    };
  }, [sessionId, active]);

  const tally = active && seen.sessionId === sessionId ? seen.tally : EMPTY;
  const { pregunta, perdido, listo } = totalsAt(tally, h, v);
  // El mismo objeto mientras no cambie ningún número: quien lo recibe puede compararlo por identidad.
  return useMemo(() => ({ pregunta, perdido, listo }), [pregunta, perdido, listo]);
}
