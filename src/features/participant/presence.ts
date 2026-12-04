import { child, onDisconnect, onValue, ref, remove, serverTimestamp, set, type DatabaseReference } from "firebase/database";
import { rtdb } from "../../lib/firebase";

/** Dos caracteres hexadecimales en minúscula: la única forma de clave de conexión que aceptan las reglas (256 por persona). */
function hex2(): string {
  return Math.min(255, Math.floor(Math.random() * 256))
    .toString(16)
    .padStart(2, "0");
}

/** Tiradas antes de rendirse a un azar que repite: entonces se toma la clave siguiente. */
const MAX_ROLLS = 8;

/** Una clave distinta de `avoid`. */
function freshKey(avoid: string | null): string {
  let key = hex2();
  for (let roll = 1; key === avoid && roll < MAX_ROLLS; roll++) key = hex2();
  return key === avoid ? ((parseInt(key, 16) + 1) % 256).toString(16).padStart(2, "0") : key;
}

/*
 * La última clave de esta pestaña sobrevive a una recarga (sessionStorage, sin el uid): la página nueva no repite
 * la de la conexión anterior, cuyo `onDisconnect` puede ejecutarse tarde en el servidor y borraría el nodo nuevo.
 * Sin almacenamiento (modo privado, bloqueado) se sigue igual, solo dentro de la página.
 */
const storageKey = (sessionId: string) => `gs.presenceKey.${sessionId}`;

function readLastKey(sessionId: string): string | null {
  try {
    const value = sessionStorage.getItem(storageKey(sessionId));
    return value !== null && /^[0-9a-f]{2}$/.test(value) ? value : null;
  } catch {
    return null;
  }
}

function saveLastKey(sessionId: string, key: string): void {
  try {
    sessionStorage.setItem(storageKey(sessionId), key);
  } catch {
    // Sin almacenamiento la clave solo se evita dentro de esta página.
  }
}

/** Registra una conexión en presence/{uid}/{hh} mientras `.info/connected` sea true. Devuelve la función de limpieza. */
export function startPresence(sessionId: string, uid: string): () => void {
  let stopped = false;
  let connRef: DatabaseReference | null = null;
  let lastKey: string | null = readLastKey(sessionId);
  const drop = (r: DatabaseReference) => {
    void onDisconnect(r).cancel().catch(() => undefined);
    void remove(r).catch(() => undefined);
  };
  const unsub = onValue(ref(rtdb, ".info/connected"), (snap) => {
    if (stopped || snap.val() !== true) return;
    if (connRef) drop(connRef);
    // Cada reconexión estrena clave, también tras recargar: así soltar el nodo anterior nunca pisa al nuevo. Dos
    // pestañas de la misma persona pueden coincidir (1/256) y contar como una hasta reconectar: cabe en «aproximado».
    const key = freshKey(lastKey);
    lastKey = key;
    saveLastKey(sessionId, key);
    const mine = child(ref(rtdb, `liveSessions/${sessionId}/presence/${uid}`), key);
    connRef = mine;
    onDisconnect(mine)
      .remove()
      .then(() => {
        if (stopped || connRef !== mine) return;
        return set(mine, { connectedAt: serverTimestamp() });
      })
      .catch(() => undefined);
  });
  return () => {
    stopped = true;
    unsub();
    if (connRef) drop(connRef);
    connRef = null;
  };
}
