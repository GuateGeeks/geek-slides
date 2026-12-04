// Emisor de reacciones del teléfono (spec 10.3). Un nodo por persona, sobrescrito entero en cada envío.
import { ref, serverTimestamp, set } from "firebase/database";
import { REACTION_COUNT } from "@geek-slides/shared";
import { rtdb } from "../../lib/firebase";
import { REACTION_COOLDOWN_MS, type ReactionIndex } from "../../lib/live";
import { isRealtimeConnected, startServerClock } from "../../lib/serverClock";

/**
 * `send` devuelve `true` si la reacción salió y `false` si se ignoró: dentro del segundo de espera, sin
 * conexión RTDB (se descarta, no se encola: llegaría sellada «ahora» mucho después) o tras `stop`.
 * Una escritura que el servidor rechaza se pierde en silencio.
 */
export function createReactionSender(sessionId: string, uid: string): { send(e: ReactionIndex): boolean; stop(): void } {
  startServerClock();
  const node = ref(rtdb, `liveSessions/${sessionId}/reactions/${uid}`);
  let stopped = false;
  let lastSentMs: number | null = null;
  return {
    send(e) {
      if (stopped) return false;
      if (!Number.isInteger(e) || e < 0 || e >= REACTION_COUNT) return false;
      if (!isRealtimeConnected()) return false;
      const nowMs = Date.now();
      // Un reloj del dispositivo que retrocede no deja las teclas bloqueadas: solo cuenta lo transcurrido hacia delante.
      if (lastSentMs !== null && nowMs >= lastSentMs && nowMs - lastSentMs < REACTION_COOLDOWN_MS) return false;
      lastSentMs = nowMs;
      try {
        void set(node, { e, at: serverTimestamp() }).catch(() => undefined);
      } catch {
        // Igual que un rechazo: se pierde.
      }
      return true;
    },
    stop() {
      stopped = true;
    },
  };
}
