import { useEffect, useRef, type KeyboardEvent, type MouseEvent } from "react";
import { GEEKY_SIZES, fitAction, type GeekyActionId, type GeekyMood, type GeekySize } from "./catalog";
import { GeekyController, type PlayCue } from "./controller";
import { GeekyBalloon } from "./GeekyBalloon";
import { GeekyStill } from "./GeekyStill";
import { geekyLiveOptions } from "./liveOptions";
import { isGeekyLiveLoaded, loadGeekyLive } from "./loadGeekyLive";
import { GEEKY_TIMING } from "./timing";

export type GeekyProps = {
  /** Tamaño de la caja cuadrada (tokens `--geeky-sm`… del tema). Por defecto "md". */
  size?: GeekySize;
  /** Acción de la señal actual; "idle" = reposo. */
  action?: GeekyActionId;
  /** Segunda acción encadenada tras una acción única. */
  then?: GeekyActionId;
  /** `angle` para "point" (0 derecha, 90 arriba). */
  params?: { angle?: number; dir?: 1 | -1 };
  /** Cambia para repetir la misma acción. */
  playKey?: string | number;
  /** `Date.now()` del evento que originó la señal y cuánto sigue valiendo (4000 ms): si Live llega tarde, no suena tarde. */
  cueAt?: number;
  ttlMs?: number;
  mood?: GeekyMood;
  /** Texto del globo, máx. 90 caracteres; `null` lo oculta. */
  say?: string | null;
  /**
   * `Date.now()` de cuando empezó la señal de la frase (`useGeekyDirector` lo da): al volver a montarse en otro
   * hueco, el globo solo muestra lo que le queda a la frase. Sin él, la frase vive entera desde que llega.
   */
  sayAt?: number;
  balloon?: "end" | "below" | "above" | "none";
  /**
   * Solo las salas de espera (proyector y teléfono): el globo queda a la vista en reposo hasta que la frase siguiente
   * lo sustituye, en vez de durar `balloonMs`. Un globo quieto no es movimiento.
   */
  balloonHold?: boolean;
  /** Que el lector de pantalla oiga el globo (solo la respuesta a un toque). */
  announce?: boolean;
  /** Nombre accesible. Sin él, Geeky es decorativo. */
  label?: string;
  /** Se puede tocar. */
  interactive?: boolean;
  /** Toques en los últimos 2.2 s, y total desde el montaje. */
  onPoke?: (count: number, total: number) => void;
  /** "calm": parpadeos y algún gesto durante 60 s tras la última señal; después, quieto. */
  ambient?: "none" | "calm";
  className?: string;
};

const SIZE_CLASS: Record<GeekySize, string> = {
  sm: "size-(--geeky-sm)",
  md: "size-(--geeky-md)",
  lg: "size-(--geeky-lg)",
  xl: "size-(--geeky-xl)",
  stage: "size-(--geeky-stage)",
};

const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";
/** Slide de Reveal que contiene a Geeky: solo se mueve si es el actual. */
const REVEAL_SLIDE = ".reveal .slides section[data-slide-id]";
/** Ventana en la que se cuentan toques seguidos. */
const POKE_WINDOW_MS = 2200;
/** Espera de tiempo libre antes de pedir el chunk: tope de `requestIdleCallback`, o retraso si no existe. */
const IDLE_TIMEOUT_MS = 1500;
const IDLE_FALLBACK_MS = 200;

/** Cede el hilo antes de pedir el chunk: primero se pinta la pantalla. Devuelve cómo cancelar la espera. */
function afterIdle(run: () => void): () => void {
  if (typeof window.requestIdleCallback === "function") {
    const handle = window.requestIdleCallback(() => run(), { timeout: IDLE_TIMEOUT_MS });
    return () => window.cancelIdleCallback?.(handle);
  }
  const handle = window.setTimeout(run, IDLE_FALLBACK_MS);
  return () => window.clearTimeout(handle);
}

/** Cuántos `<Geeky>` hay montados: debe haber uno por pantalla (aviso solo en desarrollo). */
let mountedCount = 0;

/**
 * Único punto de entrada de Geeky en la app (spec 9.4). Pinta al instante el SVG estático del paquete y,
 * la primera vez que se ve, carga Geeky Live en un chunk diferido y lo monta encima sin salto de layout.
 * Decorativo salvo que lleve `label` o `interactive`. Nunca lanza hacia la pantalla: si Live no llega o
 * falla, queda el estático.
 */
export function Geeky({
  size = "md",
  action = "idle",
  then,
  params,
  playKey,
  cueAt,
  ttlMs = GEEKY_TIMING.cueTtlMs,
  mood = "neutral",
  say = null,
  sayAt,
  balloon = "end",
  balloonHold = false,
  announce = false,
  label,
  interactive = false,
  onPoke,
  ambient = "none",
  className = "",
}: GeekyProps) {
  const rootRef = useRef<HTMLSpanElement>(null);
  const hostRef = useRef<HTMLSpanElement>(null);
  const controller = useRef<GeekyController | null>(null);
  /** Última señal real recibida sin controlador, con su clave: su vigencia decide si suena cuando llegue Live. */
  const pendingCue = useRef<{ cue: PlayCue; playKey: string | number | undefined } | null>(null);
  const latest = useRef({ mood, ambient });
  latest.current = { mood, ambient };
  const pokes = useRef<{ recent: number[]; total: number }>({ recent: [], total: 0 });

  const shownAction = fitAction(action, size);
  const shownThen = then ? fitAction(then, size) : undefined;

  // Uno por pantalla.
  useEffect(() => {
    mountedCount += 1;
    if (import.meta.env.DEV && mountedCount > 1) {
      console.warn("Geeky: hay más de un <Geeky> montado; debe haber uno por pantalla.");
    }
    return () => {
      mountedCount -= 1;
    };
  }, []);

  // Montaje: vigila las puertas y carga Geeky Live la primera vez que Geeky se ve.
  useEffect(() => {
    const el = rootRef.current;
    const host = hostRef.current;
    // Sin IntersectionObserver (jsdom, navegadores antiguos) no hay Live: queda el estático.
    if (!el || !host || typeof IntersectionObserver === "undefined") return;

    let cancelled = false;
    let inView = false;
    /** Ya se pidió el chunk (o se intentó montar): solo un fallo de carga lo devuelve a `false`. */
    let requested = false;
    let cancelIdle: (() => void) | null = null;
    const media = window.matchMedia?.(REDUCED_MOTION_QUERY) ?? null;
    const section = el.closest<HTMLElement>(REVEAL_SLIDE);

    const readGates = () => ({
      visible: inView && !document.hidden && (!section || section.classList.contains("present")),
      reduced: media?.matches ?? false,
    });

    const mount = ({ createGeekyLive }: Awaited<ReturnType<typeof loadGeekyLive>>) => {
      if (cancelled || controller.current) return;
      let destroy: (() => void) | null = null;
      try {
        // Pinta la primera pose de forma síncrona: con `data-live` en la misma tarea no hay fotograma doble ni vacío.
        const actor = createGeekyLive(host, geekyLiveOptions(size));
        destroy = () => actor.destroy();
        const next = new GeekyController(actor, undefined, (awake) => el.toggleAttribute("data-awake", awake));
        destroy = () => next.dispose();
        el.setAttribute("data-live", "");
        next.setGates(readGates());
        next.setMood(latest.current.mood);
        next.setAmbient(latest.current.ambient);
        const saved = pendingCue.current;
        pendingCue.current = null;
        if (saved) next.perform(saved.cue);
        controller.current = next;
      } catch {
        // Geeky nunca lanza hacia la pantalla: se destruye el actor y queda el estático. No se reintenta
        // (`requested` sigue en `true`): un actor que falló al nacer volvería a fallar.
        controller.current = null;
        try {
          destroy?.();
        } catch {
          /* ya no hay nada que salvar */
        }
        host.textContent = "";
        el.removeAttribute("data-live");
        el.removeAttribute("data-awake");
      }
    };

    const request = () => {
      requested = true;
      const load = () => {
        cancelIdle = null;
        if (cancelled) return;
        const retryLater = () => {
          // Sin red queda el estático; se reintenta en el siguiente cambio de visibilidad.
          requested = false;
        };
        try {
          loadGeekyLive().then(mount, retryLater).catch(retryLater);
        } catch {
          retryLater();
        }
      };
      // Solo se espera tiempo libre si el chunk aún no está cargado.
      if (isGeekyLiveLoaded()) load();
      else cancelIdle = afterIdle(load);
    };

    const sync = () => {
      if (cancelled) return;
      const gates = readGates();
      controller.current?.setGates(gates);
      if (gates.visible && !requested && !controller.current) request();
    };

    const io = new IntersectionObserver((entries) => {
      inView = entries[entries.length - 1]?.isIntersecting ?? false;
      sync();
    });
    io.observe(el);
    document.addEventListener("visibilitychange", sync);
    media?.addEventListener?.("change", sync);
    // La sección actual de Reveal lleva la clase `present`: se observa la clase, sin pedirle eventos a Reveal.
    const mo = section && typeof MutationObserver !== "undefined" ? new MutationObserver(sync) : null;
    if (section) mo?.observe(section, { attributes: true, attributeFilter: ["class"] });

    return () => {
      cancelled = true;
      cancelIdle?.();
      io.disconnect();
      mo?.disconnect();
      document.removeEventListener("visibilitychange", sync);
      media?.removeEventListener?.("change", sync);
      controller.current?.dispose();
      controller.current = null;
      el.removeAttribute("data-live");
      el.removeAttribute("data-awake");
    };
  }, [size]);

  // Señal: cambia con la acción (ya ajustada al tamaño) o con `playKey`.
  useEffect(() => {
    const cue: PlayCue = { action: shownAction, at: cueAt ?? Date.now(), ttlMs };
    if (shownThen) cue.then = shownThen;
    if (params) cue.params = params;
    if (controller.current) {
      pendingCue.current = null;
      controller.current.perform(cue);
    } else if (cue.action !== "idle") {
      pendingCue.current = { cue, playKey };
    } else if (pendingCue.current && pendingCue.current.playKey !== playKey) {
      // Un `idle` con otra clave es una cancelación; con la misma, la señal solo terminó su tiempo nominal
      // y aún puede sonar si Live llega dentro de su `ttlMs`.
      pendingCue.current = null;
    }
    // `then`, `params`, `cueAt` y `ttlMs` viajan con la señal: no la disparan por sí solos.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shownAction, playKey]);

  useEffect(() => {
    controller.current?.setMood(mood);
  }, [mood]);

  useEffect(() => {
    controller.current?.setAmbient(ambient);
  }, [ambient]);

  // El envoltorio es dueño de todos los toques: toda la caja responde, antes y después de que llegue el chunk.
  const poke = (side: -1 | 0 | 1) => {
    const now = Date.now();
    const state = pokes.current;
    state.recent = [...state.recent.filter((at) => now - at < POKE_WINDOW_MS), now];
    state.total += 1;
    controller.current?.poke(side);
    onPoke?.(state.recent.length, state.total);
  };
  const onClick = (event: MouseEvent<HTMLSpanElement>) => {
    // `detail === 0`: clic sintético (lector de pantalla, teclado): sin lado.
    if (event.detail === 0) {
      poke(0);
      return;
    }
    const rect = event.currentTarget.getBoundingClientRect();
    poke(Math.sign(event.clientX - (rect.left + rect.width / 2)) as -1 | 0 | 1);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLSpanElement>) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    if (event.repeat) return;
    poke(0);
  };

  // Decorativo salvo que lleve nombre; tocable = botón con nombre. El actor nunca lleva etiqueta: hay un solo nombre accesible.
  const stageProps = interactive
    ? ({
        role: "button",
        tabIndex: 0,
        "aria-label": label ?? "Saludar a Geeky",
        onClick,
        onKeyDown,
        className: `geeky-stage ${SIZE_CLASS[size]} cursor-pointer select-none [-webkit-tap-highlight-color:transparent] focus-visible:focus-ring`,
      } as const)
    : label
      ? ({ role: "img", "aria-label": label, className: `geeky-stage ${SIZE_CLASS[size]}` } as const)
      : ({ "aria-hidden": true, className: `geeky-stage ${SIZE_CLASS[size]}` } as const);

  return (
    <span
      ref={rootRef}
      data-geeky=""
      data-size={size}
      data-action={shownAction}
      data-mood={mood}
      className={["geeky text-geeky", interactive ? "" : "pointer-events-none", className].filter(Boolean).join(" ")}
    >
      <span {...stageProps}>
        <GeekyStill zoom={GEEKY_SIZES[size].zoom} className="geeky-still" />
        {/* El actor añade aquí su <svg>; React no pinta hijos. */}
        <span ref={hostRef} className="geeky-live" />
      </span>
      {balloon !== "none" ? <GeekyBalloon text={say} turn={playKey} at={sayAt} side={balloon} announce={announce} hold={balloonHold} /> : null}
    </span>
  );
}
