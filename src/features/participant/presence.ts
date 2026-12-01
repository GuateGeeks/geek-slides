import { onDisconnect, onValue, push, ref, remove, serverTimestamp, set, type DatabaseReference } from "firebase/database";
import { rtdb } from "../../lib/firebase";

/** Registra una conexión en presence/{uid}/{connId} mientras `.info/connected` sea true. Devuelve la función de limpieza. */
export function startPresence(sessionId: string, uid: string): () => void {
  let stopped = false;
  let connRef: DatabaseReference | null = null;
  const drop = (r: DatabaseReference) => {
    void onDisconnect(r).cancel().catch(() => undefined);
    void remove(r).catch(() => undefined);
  };
  const unsub = onValue(ref(rtdb, ".info/connected"), (snap) => {
    if (stopped || snap.val() !== true) return;
    if (connRef) drop(connRef);
    const mine = push(ref(rtdb, `liveSessions/${sessionId}/presence/${uid}`));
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
