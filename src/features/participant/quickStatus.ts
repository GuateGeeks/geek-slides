// Estado rápido del teléfono (spec 10.4): emisor con freno y lectura del nodo propio.
import { useEffect, useState } from "react";
import { onValue, ref, serverTimestamp, set } from "firebase/database";
import { QUICK_STATUSES, type QuickStatusValue } from "@geek-slides/shared";
import { rtdb } from "../../lib/firebase";
import { STATUS_DEBOUNCE_MS } from "../../lib/live";
import { isRealtimeConnected, startServerClock } from "../../lib/serverClock";

/** Tope de las reglas para `h` y `v`. */
const MAX_SLIDE_INDEX = 199;

const isSlideIndex = (value: unknown): value is number =>
  typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= MAX_SLIDE_INDEX;
const isQuickStatusValue = (value: unknown): value is QuickStatusValue =>
  value === "ninguno" || (QUICK_STATUSES as readonly unknown[]).includes(value);

/**
 * Como mucho una escritura cada `STATUS_DEBOUNCE_MS`: la primera llamada abre la ventana y al cerrarse se
 * escribe el último valor recibido, con el `(h, v)` de esa llamada. «ninguno» se escribe, no se borra.
 * Sin conexión RTDB no se escribe: el último valor espera (se reintenta cada ventana) y sale una sola vez
 * al volver, sellado entonces. Una escritura rechazada se pierde en silencio. `stop` cancela lo pendiente.
 */
export function createQuickStatusSender(
  sessionId: string,
  uid: string,
): { set(value: QuickStatusValue, h: number, v: number): void; stop(): void } {
  startServerClock();
  const node = ref(rtdb, `liveSessions/${sessionId}/status/${uid}`);
  let stopped = false;
  let pending: { s: QuickStatusValue; h: number; v: number } | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;

  const flush = () => {
    timer = null;
    if (stopped || pending === null) return;
    if (!isRealtimeConnected()) {
      timer = setTimeout(flush, STATUS_DEBOUNCE_MS);
      return;
    }
    const { s, h, v } = pending;
    pending = null;
    try {
      void set(node, { s, h, v, at: serverTimestamp() }).catch(() => undefined);
    } catch {
      // Igual que un rechazo: se pierde.
    }
  };

  return {
    set(value, h, v) {
      if (stopped || !isQuickStatusValue(value) || !isSlideIndex(h) || !isSlideIndex(v)) return;
      pending = { s: value, h, v };
      if (timer === null) timer = setTimeout(flush, STATUS_DEBOUNCE_MS);
    },
    stop() {
      stopped = true;
      pending = null;
      if (timer !== null) clearTimeout(timer);
      timer = null;
    },
  };
}

type OwnQuickStatus = { s: QuickStatusValue; h: number; v: number };

function readOwnNode(value: unknown): OwnQuickStatus | null {
  if (typeof value !== "object" || value === null) return null;
  const { s, h, v } = value as { s?: unknown; h?: unknown; v?: unknown };
  if (!isQuickStatusValue(s) || !isSlideIndex(h) || !isSlideIndex(v)) return null;
  return { s, h, v };
}

/**
 * El nodo propio de estado rápido tal como está en el servidor (lo que cuenta el panel): `null` antes de la
 * primera instantánea, si no existe (nunca se puso, o el panel pulsó «Limpiar») o si llega mal formado.
 * Sin `uid` no se suscribe.
 */
export function useOwnQuickStatus(sessionId: string, uid: string | null): OwnQuickStatus | null {
  const key = uid === null ? null : `${sessionId}/status/${uid}`;
  const [seen, setSeen] = useState<{ key: string; node: OwnQuickStatus | null } | null>(null);
  useEffect(() => {
    if (key === null) return;
    // `undefined`: aún no llegó nada por esta suscripción.
    let last: OwnQuickStatus | null | undefined;
    const commit = (node: OwnQuickStatus | null) => {
      // Cada escritura llega dos veces (sello estimado y sello confirmado): el mismo estado no vuelve a pintar.
      if (last === node) return;
      if (last != null && node !== null && last.s === node.s && last.h === node.h && last.v === node.v) return;
      last = node;
      setSeen({ key, node });
    };
    const unsubscribe = onValue(
      ref(rtdb, `liveSessions/${key}`),
      (snap) => commit(readOwnNode(snap.val())),
      () => commit(null),
    );
    return () => {
      unsubscribe();
      // Quien vuelva a escuchar este mismo nodo empieza sin nada visto.
      setSeen(null);
    };
  }, [key]);
  // Lo visto de otra sesión u otra persona no vale ni un pintado.
  return seen !== null && seen.key === key ? seen.node : null;
}
