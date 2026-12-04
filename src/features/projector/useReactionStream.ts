// Flujo de reacciones del proyector (spec 10.3). Filtra antes de avisar: quien lo usa solo recibe el índice.
import { useEffect, useRef } from "react";
import { onChildAdded, onChildChanged, ref, type DataSnapshot } from "firebase/database";
import { REACTION_COUNT } from "@geek-slides/shared";
import { rtdb } from "../../lib/firebase";
import { REACTION_MAX_AGE_MS, type ReactionIndex } from "../../lib/live";
import { serverNow, startServerClock } from "../../lib/serverClock";

/** Por persona: separación mínima entre dos reacciones pintadas. */
const SENDER_MIN_GAP_MS = 600;
/** Por persona: fichas de la ráfaga y lo que tarda en recuperarse cada una (después, 30 por minuto). */
const SENDER_BURST = 5;
const SENDER_REFILL_MS = 2000;
/** Entre todos: reacciones pintadas por segundo. */
const GLOBAL_MAX_PER_SECOND = 12;

type Sender = { lastMs: number; creditMs: number };

/**
 * Escucha `liveSessions/{sid}/reactions` solo con `active` y llama a `onReaction(e)` por cada reacción
 * que pasa los filtros: forma, antigüedad (reloj de servidor), pestaña visible, cubo por persona, tope
 * global y `isFull()`. Una reacción descartada no gasta el turno de quien la mandó.
 * La clave de cada hijo identifica a una persona: solo se usa como clave del mapa local; no se pasa,
 * no se pinta y no se registra.
 */
export function useReactionStream(
  sessionId: string,
  active: boolean,
  onReaction: (e: ReactionIndex) => void,
  isFull: () => boolean,
): void {
  const onReactionRef = useRef(onReaction);
  const isFullRef = useRef(isFull);
  useEffect(() => {
    onReactionRef.current = onReaction;
    isFullRef.current = isFull;
  });

  useEffect(() => {
    if (!active) return;
    startServerClock();
    const senders = new Map<string, Sender>();
    /** Horas (reloj monótono) de lo pintado en el último segundo. */
    let recent: number[] = [];

    const handle = (snap: DataSnapshot) => {
      const sender = snap.key;
      if (typeof sender !== "string") return;
      const value: unknown = snap.val();
      if (typeof value !== "object" || value === null) return;
      const { e, at } = value as { e?: unknown; at?: unknown };
      if (typeof e !== "number" || !Number.isInteger(e) || e < 0 || e >= REACTION_COUNT) return;
      if (typeof at !== "number" || !Number.isFinite(at)) return;
      // Cubre la repetición de `child_added` al suscribirse y lo acumulado tras una reconexión.
      if (Math.abs(serverNow() - at) > REACTION_MAX_AGE_MS) return;
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;

      const nowMs = performance.now();
      const known = senders.get(sender);
      let creditMs = SENDER_BURST * SENDER_REFILL_MS;
      if (known) {
        const sinceLast = nowMs - known.lastMs;
        if (sinceLast < SENDER_MIN_GAP_MS) return;
        creditMs = Math.min(creditMs, known.creditMs + sinceLast);
      }
      if (creditMs < SENDER_REFILL_MS) return;

      recent = recent.filter((ms) => ms > nowMs - 1000);
      if (recent.length >= GLOBAL_MAX_PER_SECOND) return;
      if (isFullRef.current()) return;

      senders.set(sender, { lastMs: nowMs, creditMs: creditMs - SENDER_REFILL_MS });
      recent.push(nowMs);
      onReactionRef.current(e as ReactionIndex);
    };
    // Un oyente cancelado (permiso retirado al terminar la sesión) no tiene nada que hacer: sin reacciones.
    const ignore = () => undefined;

    const reactions = ref(rtdb, `liveSessions/${sessionId}/reactions`);
    const offAdded = onChildAdded(reactions, handle, ignore);
    const offChanged = onChildChanged(reactions, handle, ignore);
    return () => {
      offAdded();
      offChanged();
    };
  }, [sessionId, active]);
}
