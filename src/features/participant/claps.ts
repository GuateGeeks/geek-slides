// Emisor de aplausos del teléfono (spec 10.5). Un nodo por persona; cada escritura lleva los toques
// acumulados desde la anterior, nunca más de `CLAP_MAX_PER_WRITE`.
import { ref, serverTimestamp, set } from "firebase/database";
import { CLAP_MAX_PER_WRITE } from "@geek-slides/shared";
import { rtdb } from "../../lib/firebase";
import { CLAP_FLUSH_MS } from "../../lib/live";
import { isRealtimeConnected, startServerClock } from "../../lib/serverClock";

/**
 * Un emisor por ronda (`cheerId`). El primer toque tras `CLAP_FLUSH_MS` sin escribir sale en el acto; los
 * siguientes esperan al resto de la ventana y salen juntos. Lo que pase del tope se descarta, no se arrastra.
 * Sin conexión RTDB los toques se descartan. `stop` cancela lo pendiente.
 */
export function createClapSender(sessionId: string, uid: string, cheerId: number): { tap(): void; stop(): void } {
  startServerClock();
  const node = ref(rtdb, `liveSessions/${sessionId}/claps/${uid}`);
  let stopped = false;
  let pending = 0;
  let lastWriteMs: number | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;

  const flush = () => {
    timer = null;
    const n = Math.min(pending, CLAP_MAX_PER_WRITE);
    pending = 0;
    if (stopped || n < 1 || !isRealtimeConnected()) return;
    lastWriteMs = Date.now();
    try {
      void set(node, { c: cheerId, n, at: serverTimestamp() }).catch(() => undefined);
    } catch {
      // Igual que un rechazo: se pierde.
    }
  };

  return {
    tap() {
      if (stopped || !isRealtimeConnected()) return;
      pending += 1;
      if (timer !== null) return;
      const sinceWrite = lastWriteMs === null ? Number.POSITIVE_INFINITY : Date.now() - lastWriteMs;
      // Un reloj que retrocede (sinceWrite negativo) se trata como ventana recién abierta: espera una entera.
      if (sinceWrite >= CLAP_FLUSH_MS) flush();
      else timer = setTimeout(flush, CLAP_FLUSH_MS - Math.max(0, sinceWrite));
    },
    stop() {
      stopped = true;
      pending = 0;
      if (timer !== null) clearTimeout(timer);
      timer = null;
    },
  };
}
