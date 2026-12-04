import { child, onDisconnect, onValue, ref, remove, serverTimestamp, set, type DatabaseReference } from "firebase/database";
import { rtdb } from "../../lib/firebase";

/** Dos caracteres hexadecimales en minúscula: la única forma de clave de conexión que aceptan las reglas (256 por persona). */
function hex2(): string {
  return Math.min(255, Math.floor(Math.random() * 256))
    .toString(16)
    .padStart(2, "0");
}

/** Registra una conexión en presence/{uid}/{hh} mientras `.info/connected` sea true. Devuelve la función de limpieza. */
export function startPresence(sessionId: string, uid: string): () => void {
  let stopped = false;
  let connRef: DatabaseReference | null = null;
  let lastKey: string | null = null;
  const drop = (r: DatabaseReference) => {
    void onDisconnect(r).cancel().catch(() => undefined);
    void remove(r).catch(() => undefined);
  };
  const unsub = onValue(ref(rtdb, ".info/connected"), (snap) => {
    if (stopped || snap.val() !== true) return;
    if (connRef) drop(connRef);
    // Cada reconexión estrena clave: así soltar el nodo anterior nunca pisa al nuevo. Dos pestañas de la
    // misma persona pueden coincidir (1/256) y contar como una hasta reconectar: cabe en «aproximado».
    let key = hex2();
    while (key === lastKey) key = hex2();
    lastKey = key;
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
