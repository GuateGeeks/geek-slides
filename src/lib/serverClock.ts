// Reloj de servidor (spec 10.2). Las marcas del estado público (`cheer.endsAtMs`, `effect.atMs`) y
// los sellos `at` de RTDB están en hora del servidor: se comparan con `serverNow()`, nunca con el
// reloj del dispositivo a secas.
import { onValue, ref } from "firebase/database";
import { rtdb } from "./firebase";

/** Sin desfase real tras este tiempo se da el reloj por asentado: vale el del dispositivo. */
const SETTLE_WITHOUT_OFFSET_MS = 3000;

let started = false;
let startedAtMs = 0;
/** `null` hasta el saludo de la conexión: `.info/serverTimeOffset` no tiene valor antes. */
let offsetMs: number | null = null;
let connected = false;

/** Idempotente. Dos oyentes `.info` que viven lo que la página: no se quitan nunca. */
export function startServerClock(): void {
  if (started) return;
  started = true;
  startedAtMs = Date.now();
  onValue(ref(rtdb, ".info/serverTimeOffset"), (snap) => {
    const value: unknown = snap.val();
    // Lo que no es un número finito no es un desfase; el último bueno se conserva.
    if (typeof value === "number" && Number.isFinite(value)) offsetMs = value;
  });
  onValue(ref(rtdb, ".info/connected"), (snap) => {
    connected = snap.val() === true;
  });
}

/** Hora estimada del servidor en ms: `Date.now()` + desfase (0 mientras no lo hay). Arranca el reloj si hace falta. */
export function serverNow(): number {
  startServerClock();
  return Date.now() + (offsetMs ?? 0);
}

/** Sigue `.info/connected`. Arranca el reloj si hace falta. */
export function isRealtimeConnected(): boolean {
  startServerClock();
  return connected;
}

/**
 * Ya hay desfase real, o pasaron 3 s desde el arranque sin conseguirlo (entonces vale el reloj del
 * dispositivo). Arranca el reloj si hace falta: quien solo pregunta esto no se queda esperando
 * a un reloj que nadie encendió.
 */
export function isServerClockSettled(): boolean {
  startServerClock();
  return offsetMs !== null || Date.now() - startedAtMs >= SETTLE_WITHOUT_OFFSET_MS;
}
