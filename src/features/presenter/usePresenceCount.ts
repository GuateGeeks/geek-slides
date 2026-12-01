import { useEffect, useState } from "react";
import { onValue, ref } from "firebase/database";
import { rtdb } from "../../lib/firebase";

/** Número de UIDs con al menos una conexión (aproximado). */
export function usePresenceCount(sessionId: string): number {
  const [count, setCount] = useState(0);
  useEffect(() => {
    setCount(0);
    return onValue(
      ref(rtdb, `liveSessions/${sessionId}/presence`),
      (snap) => {
        let n = 0;
        snap.forEach((child) => {
          if (child.hasChildren()) n++;
        });
        setCount(n);
      },
      () => setCount(0),
    );
  }, [sessionId]);
  return count;
}
