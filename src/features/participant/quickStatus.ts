// Estado rápido del teléfono (spec 10.4): emisor con freno y lectura del nodo propio.
import { useEffect, useState } from "react";
import { onValue, ref, serverTimestamp, set } from "firebase/database";
import { QUICK_STATUSES, type QuickStatusValue } from "@geek-slides/shared";
import { rtdb } from "../../lib/firebase";
import { STATUS_DEBOUNCE_MS } from "../../lib/live";
import { isRealtimeConnected, startServerClock } from "../../lib/serverClock";

/** Tope de las reglas para `h` y `v`. */
const MAX_SLIDE_INDEX = 199;
/**
 * Lo que espera una escritura desde el acuse de la anterior: la regla exige `at + 1000 <= now` y el acuse llega
 * después de que el servidor selló la anterior, así que contar desde él con un margen basta.
 */
const ACK_GAP_MS = 1100;

const isSlideIndex = (value: unknown): value is number =>
  typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= MAX_SLIDE_INDEX;
const isQuickStatusValue = (value: unknown): value is QuickStatusValue =>
  value === "ninguno" || (QUICK_STATUSES as readonly unknown[]).includes(value);

/**
 * Como mucho una escritura cada `STATUS_DEBOUNCE_MS`: la primera llamada abre la ventana y al cerrarse se
 * escribe el último valor recibido, con el `(h, v)` de esa llamada. «ninguno» se escribe, no se borra.
 * Sin conexión RTDB no se escribe: el último valor espera (se reintenta cada ventana) y sale una sola vez
 * al volver, sellado entonces. Las escrituras van encadenadas: mientras la anterior no tiene acuse (un corte de la
 * salida a internet que `.info/connected` no ve encola en el SDK), el último valor espera igual, y sale a más de
 * `ACK_GAP_MS` del acuse; si no, las dos llegarían juntas, la regla rechazaría la segunda y el SDK devolvería la
 * tecla sola al valor viejo. Una escritura rechazada se pierde en silencio. `cancel` descarta lo pendiente
 * («Limpiar» del panel) y `stop` además apaga el emisor.
 */
export function createQuickStatusSender(
  sessionId: string,
  uid: string,
): { set(value: QuickStatusValue, h: number, v: number): void; cancel(): void; stop(): void } {
  startServerClock();
  const node = ref(rtdb, `liveSessions/${sessionId}/status/${uid}`);
  let stopped = false;
  let pending: { s: QuickStatusValue; h: number; v: number } | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  /** Hay una escritura sin acuse (ni confirmada ni rechazada). */
  let inFlight = false;
  /** Cuándo llegó el último acuse (reloj del dispositivo). */
  let ackedAtMs: number | null = null;

  const settle = (acked: boolean) => {
    inFlight = false;
    if (acked) ackedAtMs = Date.now();
  };

  const flush = () => {
    timer = null;
    if (stopped || pending === null) return;
    if (!isRealtimeConnected() || inFlight) {
      timer = setTimeout(flush, STATUS_DEBOUNCE_MS);
      return;
    }
    // Un reloj que retrocede (transcurrido negativo) no frena: solo cuenta lo transcurrido hacia delante.
    const sinceAck = ackedAtMs === null ? Number.POSITIVE_INFINITY : Date.now() - ackedAtMs;
    if (sinceAck >= 0 && sinceAck < ACK_GAP_MS) {
      timer = setTimeout(flush, ACK_GAP_MS - sinceAck);
      return;
    }
    const { s, h, v } = pending;
    pending = null;
    inFlight = true;
    try {
      void set(node, { s, h, v, at: serverTimestamp() }).then(
        () => settle(true),
        () => settle(false),
      );
    } catch {
      // Igual que un rechazo: se pierde.
      settle(false);
    }
  };

  const clear = () => {
    pending = null;
    if (timer !== null) clearTimeout(timer);
    timer = null;
  };

  return {
    set(value, h, v) {
      if (stopped || !isQuickStatusValue(value) || !isSlideIndex(h) || !isSlideIndex(v)) return;
      pending = { s: value, h, v };
      if (timer === null) timer = setTimeout(flush, STATUS_DEBOUNCE_MS);
    },
    cancel() {
      clear();
    },
    stop() {
      stopped = true;
      clear();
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
