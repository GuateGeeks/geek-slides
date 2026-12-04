// Borrados que hace el panel sobre lo efímero de RTDB (spec 10.4 y 10.9). Las reglas solo dejan al
// anfitrión borrar el nodo padre entero; nunca escribir valores.
import { ref, remove } from "firebase/database";
import { rtdb } from "../../lib/firebase";

const LIVE_NODES = ["status", "reactions", "claps"] as const;

/**
 * «Limpiar»: borra el estado rápido de toda la sala. Cada teléfono recibe `null` en su oyente y se
 * reinicia. El rechazo se propaga (siempre como promesa rechazada) para que el botón lo muestre.
 */
export async function clearQuickStatus(sessionId: string): Promise<void> {
  await remove(ref(rtdb, `liveSessions/${sessionId}/status`));
}

/**
 * Limpieza al terminar la sesión: borra `status`, `reactions` y `claps`. No espera ni bloquea, y los
 * fallos se tragan: lo que quede se va con la sesión (borrado manual o retención).
 */
export function clearLiveNodes(sessionId: string): void {
  for (const node of LIVE_NODES) {
    try {
      void remove(ref(rtdb, `liveSessions/${sessionId}/${node}`)).catch(() => undefined);
    } catch {
      // Igual que un rechazo: se traga.
    }
  }
}
