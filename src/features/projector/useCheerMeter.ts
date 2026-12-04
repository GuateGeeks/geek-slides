// Medidor del Aplausómetro en el proyector (spec 10.5): escucha los aplausos de la ronda, calcula el
// nivel a 10 Hz y recuerda el pico. El pico existe solo aquí: no se envía ni se guarda fuera de la pestaña.
import { useEffect, useRef, useState } from "react";
import { onChildAdded, onChildChanged, onValue, ref, type DataSnapshot } from "firebase/database";
import { CLAP_MAX_PER_WRITE, type CheerState } from "@geek-slides/shared";
import { cheerLevel } from "../../lib/cheerMeter";
import { rtdb } from "../../lib/firebase";
import { CHEER_GRACE_MS, CHEER_WINDOW_MS, CLAP_MAX_AGE_MS } from "../../lib/live";
import { isServerClockSettled, serverNow, startServerClock } from "../../lib/serverClock";

/** El medidor repinta a 10 Hz fijos (spec 14, regla 10). */
const TICK_MS = 100;
/** Sin audiencia conocida, el pico empieza a contar pasado este tiempo desde que se empezó a escuchar. */
const PEAK_WITHOUT_AUDIENCE_MS = 1000;

type Meter = { level: number; peak: number; running: boolean };
type View = { key: string; meter: Meter };

const peakKey = (sessionId: string, cheerId: number) => `gs.cheerPeak.${sessionId}.${cheerId}`;

/** Copia en memoria de los picos: lo que vale cuando `sessionStorage` no existe o lanza (modo privado). */
const memoryPeaks = new Map<string, number>();

function readPeak(key: string): number {
  let stored = 0;
  try {
    const raw = sessionStorage.getItem(key);
    const parsed = raw === null ? Number.NaN : Number(raw);
    if (Number.isInteger(parsed) && parsed >= 0 && parsed <= 100) stored = parsed;
  } catch {
    // Sin almacenamiento: queda la copia en memoria.
  }
  return Math.max(stored, memoryPeaks.get(key) ?? 0);
}

function writePeak(key: string, peak: number): void {
  memoryPeaks.set(key, peak);
  try {
    sessionStorage.setItem(key, String(peak));
  } catch {
    // Sin almacenamiento: queda la copia en memoria.
  }
}

/** Lo que se muestra antes del primer tic: el pico guardado (sobrevive a una recarga) y nivel 0. */
function firstView(key: string, cheer: CheerState): View {
  return { key, meter: { level: 0, peak: readPeak(key), running: isServerClockSettled() && serverNow() < cheer.endsAtMs } };
}

/**
 * `null` sin `cheer`. Con ronda en curso, `{ level, peak, running: true }`; terminada y aún sin quitar,
 * `{ level: 0, peak, running: false }`. Se suscribe a `claps` una vez por ronda (`cheer.id`) y se
 * desuscribe `CHEER_GRACE_MS` después de `endsAtMs`, cuando el pico queda congelado.
 * `audience` es la cuenta de presencia (0 mientras no se conoce).
 */
export function useCheerMeter(sessionId: string, cheer: CheerState | null, audience: number): Meter | null {
  const cheerId = cheer === null ? null : cheer.id;
  const key = cheerId === null ? null : peakKey(sessionId, cheerId);
  const [view, setView] = useState<View | null>(() => (key === null || cheer === null ? null : firstView(key, cheer)));
  // Otra ronda u otra sesión: lo que se veía de la anterior no vale ni un pintado.
  if ((view === null ? null : view.key) !== key) {
    setView(key === null || cheer === null ? null : firstView(key, cheer));
  }

  // `endsAtMs` y la audiencia se leen en cada tic: `stopCheer` no vuelve a suscribir ni vacía las muestras.
  const endsAtRef = useRef(0);
  const audienceRef = useRef(0);
  useEffect(() => {
    endsAtRef.current = cheer === null ? 0 : cheer.endsAtMs;
    audienceRef.current = Number.isFinite(audience) ? audience : 0;
  });

  useEffect(() => {
    if (cheerId === null) return;
    const storageKey = peakKey(sessionId, cheerId);
    startServerClock();
    let peak = readPeak(storageKey);
    let shown: Meter | null = null;
    const publish = (level: number, running: boolean) => {
      if (shown !== null && shown.level === level && shown.peak === peak && shown.running === running) return;
      const meter: Meter = { level, peak, running };
      shown = meter;
      setView((prev) => {
        // Lo que se ve ya es de otra ronda (o no hay medidor): un tic rezagado no lo pisa.
        if (prev === null || prev.key !== storageKey) return prev;
        const same =
          prev.meter.level === meter.level && prev.meter.peak === meter.peak && prev.meter.running === meter.running;
        return same ? prev : { key: storageKey, meter };
      });
    };

    // Recarga con la ronda ya cerrada: no hay nada que escuchar, solo el pico guardado.
    if (isServerClockSettled() && serverNow() >= endsAtRef.current + CHEER_GRACE_MS) {
      publish(0, false);
      return;
    }

    const startedMs = performance.now();
    /** Falso hasta el primer `value`: lo que llega antes ya estaba guardado al suscribirse. */
    let primed = false;
    /** Divisor del nivel: solo crece durante una ronda. */
    let room = 0;
    // La clave de cada hijo identifica a una persona: solo se usa como clave de estos mapas locales.
    const lastAt = new Map<string, number>();
    const clappers = new Set<string>();
    let samples: { uid: string; n: number; atMs: number }[] = [];

    const handle = (snap: DataSnapshot) => {
      const clapper = snap.key;
      if (typeof clapper !== "string") return;
      const value: unknown = snap.val();
      if (typeof value !== "object" || value === null) return;
      const { c, n, at } = value as { c?: unknown; n?: unknown; at?: unknown };
      if (typeof at !== "number" || !Number.isFinite(at)) return;
      const isNew = lastAt.get(clapper) !== at;
      lastAt.set(clapper, at);
      if (!primed || !isNew) return;
      if (c !== cheerId) return;
      if (typeof n !== "number" || !Number.isInteger(n) || n < 1 || n > CLAP_MAX_PER_WRITE) return;
      const nowServerMs = serverNow();
      if (Math.abs(nowServerMs - at) > CLAP_MAX_AGE_MS) return;
      if (nowServerMs >= endsAtRef.current + CHEER_GRACE_MS) return;
      // El tiempo de la muestra es el de llegada al proyector, en el reloj monótono.
      samples.push({ uid: clapper, n, atMs: performance.now() });
      clappers.add(clapper);
    };
    // Un oyente cancelado (permiso retirado) deja el medidor en 0: no hay nada más que hacer.
    const ignore = () => undefined;

    const claps = ref(rtdb, `liveSessions/${sessionId}/claps`);
    // Los tres comparten una escucha; el `value` llega siempre después de los `child_added` iniciales.
    const offs = [
      onChildAdded(claps, handle, ignore),
      onChildChanged(claps, handle, ignore),
      onValue(claps, () => void (primed = true), ignore, { onlyOnce: true }),
    ];
    let interval: ReturnType<typeof setInterval> | null = null;
    const close = () => {
      for (const off of offs.splice(0)) off();
      if (interval !== null) clearInterval(interval);
      interval = null;
    };

    const tick = () => {
      const settled = isServerClockSettled();
      const nowServerMs = serverNow();
      const endsAtMs = endsAtRef.current;
      const nowMs = performance.now();
      samples = samples.filter((sample) => sample.atMs > nowMs - CHEER_WINDOW_MS);
      room = Math.max(room, audienceRef.current, clappers.size);
      const level = cheerLevel(samples, nowMs, room);
      const audienceKnown = audienceRef.current > 0 || nowMs - startedMs >= PEAK_WITHOUT_AUDIENCE_MS;
      if (settled && audienceKnown && level > peak) {
        peak = level;
        writePeak(storageKey, peak);
      }
      if (settled && nowServerMs >= endsAtMs + CHEER_GRACE_MS) {
        // El pico queda congelado: se deja de escuchar.
        close();
        publish(0, false);
        return;
      }
      const ended = settled && nowServerMs >= endsAtMs;
      publish(ended ? 0 : level, settled && nowServerMs < endsAtMs);
    };
    interval = setInterval(tick, TICK_MS);
    return close;
  }, [sessionId, cheerId]);

  return view !== null && view.key === key ? view.meter : null;
}
