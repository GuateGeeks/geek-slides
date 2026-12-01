import { onDisconnect, onValue, push, ref, remove, serverTimestamp, set, type DatabaseReference } from "firebase/database";
import { rtdb } from "../../lib/firebase";

/** Registra una conexión en presence/{uid}/{connId} mientras `.info/connected` sea true. Devuelve la función de limpieza. */
export function startPresence(sessionId: string, uid: string): () => void {
  let connRef: DatabaseReference | null = null;
  const unsub = onValue(ref(rtdb, ".info/connected"), (snap) => {
    if (snap.val() !== true) return;
    const mine = push(ref(rtdb, `liveSessions/${sessionId}/presence/${uid}`));
    connRef = mine;
    onDisconnect(mine)
      .remove()
      .then(() => set(mine, { connectedAt: serverTimestamp() }))
      .catch(() => undefined);
  });
  return () => {
    unsub();
    if (connRef) {
      void onDisconnect(connRef).cancel().catch(() => undefined);
      void remove(connRef).catch(() => undefined);
    }
  };
}
