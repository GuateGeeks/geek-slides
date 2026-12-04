import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { MAX_FLOATERS, REACTIONS, type ReactionIndex } from "../../lib/live";
import { canAnimate, motionMs, prefersReducedMotion } from "../../lib/motion";
import { useReactionStream } from "./useReactionStream";

type Floater = {
  id: number;
  e: ReactionIndex;
  /** 1 a 1.5: del diámetro menor al mayor. */
  scale: number;
  /** 0 a 1: posición dentro del ancho del carril y dentro de su 80 % inferior. */
  x: number;
  y: number;
  /** Con movimiento reducido el disco nace quieto. Se decide una vez, al llegar la reacción. */
  still: boolean;
};

// Curvas `enter` y `exit` del tema (spec 8.1): la Web Animations API no lee las utilidades de CSS.
const EASE_ENTER = "cubic-bezier(0, 0, 0, 1)";
const EASE_EXIT = "cubic-bezier(0.3, 0, 1, 1)";
/** Lo que sube un disco. */
const RISE = "calc(-1 * clamp(6rem, 16vh, 12rem))";

/*
 * Disco: `surface-2` con aro `inverse` y contorno `edge`. El diámetro va de `clamp(3rem, 3.2vw, 4rem)` a
 * `clamp(4.5rem, 4.8vw, 6rem)` (el segundo es 1.5 veces el primero: basta un factor) y nace en una altura
 * al azar del 80 % inferior del carril, sin salirse de su ancho. En horizontal guarda `--lane-pad` (15 px a 1920)
 * con los bordes del carril: con `--disc-x` = 0 tocaba el borde físico y el sobrebarrido del proyector lo cortaba
 * (V-proyector-9). Si el disco más grande no deja sitio para los dos rellenos, queda pegado al relleno izquierdo.
 */
const DISC =
  "absolute grid place-items-center rounded-full border-[0.2em] border-inverse bg-surface-2 leading-none shadow-[0_0_0_0.15em_var(--color-edge)] " +
  "font-(family-name:--font-emoji) [--lane-pad:0.75em] " +
  "size-(--disc) left-[calc(var(--lane-pad)_+_max(0px,100%_-_var(--disc)_-_2*var(--lane-pad))*var(--disc-x))] bottom-[calc((80%_-_var(--disc))*var(--disc-y))] " +
  "[--disc:calc(clamp(3rem,3.2vw,4rem)*var(--disc-scale))]";

/** «Flotar» (spec 8.2): entra con un `stamp` corto, sube (`epic` · enter) y se desvanece (`slow` · exit). */
function Disc({ floater }: { floater: Floater }) {
  const el = useRef<HTMLSpanElement>(null);
  const { still } = floater;
  useLayoutEffect(() => {
    const node = el.current;
    if (!node || still || !canAnimate(node)) return;
    const rise = motionMs("epic");
    const fade = motionMs("slow");
    const stamp = motionMs("base");
    const total = rise + fade;
    const running: Animation[] = [];
    try {
      running.push(
        node.animate([{ translate: "0 0" }, { translate: `0 ${RISE}` }], { duration: rise, easing: EASE_ENTER, fill: "both" }),
        node.animate([{ scale: 2.1 }, { scale: 0.94, offset: 0.7 }, { scale: 1 }], { duration: stamp, easing: EASE_ENTER, fill: "both" }),
        node.animate(
          [
            { opacity: 0, easing: EASE_ENTER },
            { opacity: 1, offset: stamp / total },
            { opacity: 1, offset: rise / total, easing: EASE_EXIT },
            { opacity: 0 },
          ],
          { duration: total, fill: "both" },
        ),
      );
    } catch {
      /* un navegador que rechaza la animación deja el disco quieto; el temporizador lo quita igual */
    }
    return () => {
      for (const animation of running) animation.cancel();
    };
  }, [still]);

  return (
    <span
      ref={el}
      data-reaction={floater.e}
      className={DISC}
      style={{ "--disc-scale": floater.scale, "--disc-x": floater.x, "--disc-y": floater.y } as CSSProperties}
    >
      {/* El emoji mide algo más de la mitad del disco, como en la maqueta. */}
      <span className="text-[length:calc(var(--disc)*0.54)]">{REACTIONS[floater.e].emoji}</span>
    </span>
  );
}

/**
 * Carril de reacciones del proyector (spec 10.3): franja vertical pegada al borde izquierdo del área en vivo,
 * decorativa y sin eventos de puntero. Cada reacción que deja pasar `useReactionStream` es un disco que flota;
 * como mucho `MAX_FLOATERS` a la vez. Un temporizador del componente quita cada disco (no depende de
 * `animationend`): a los `epic + slow + 100` ms, o a los 900 ms si nació quieto por movimiento reducido.
 * Con `active` en falso deja de escuchar; los discos que ya flotan terminan su tiempo.
 */
export function ReactionLane({ sessionId, active }: { sessionId: string; active: boolean }) {
  const [floaters, setFloaters] = useState<readonly Floater[]>([]);
  /** Discos vivos, contados fuera del estado: `isFull` debe valer entre dos reacciones de la misma tarea. */
  const alive = useRef(0);
  const nextId = useRef(0);
  const timers = useRef(new Map<number, ReturnType<typeof setTimeout>>());

  const isFull = useCallback(() => alive.current >= MAX_FLOATERS, []);
  const onReaction = useCallback((e: ReactionIndex) => {
    if (alive.current >= MAX_FLOATERS || !REACTIONS[e]) return;
    const id = nextId.current++;
    const still = prefersReducedMotion();
    // El azar se resuelve aquí, una vez por reacción, nunca al pintar.
    const floater: Floater = { id, e, scale: 1 + Math.random() * 0.5, x: Math.random(), y: Math.random(), still };
    alive.current += 1;
    setFloaters((list) => [...list, floater]);
    const lifeMs = still ? motionMs("epic") : motionMs("epic") + motionMs("slow") + 100;
    timers.current.set(
      id,
      setTimeout(() => {
        timers.current.delete(id);
        alive.current -= 1;
        setFloaters((list) => list.filter((other) => other.id !== id));
      }, lifeMs),
    );
  }, []);
  useReactionStream(sessionId, active, onReaction, isFull);

  useEffect(() => {
    const pending = timers.current;
    return () => {
      for (const timer of pending.values()) clearTimeout(timer);
      pending.clear();
      alive.current = 0;
    };
  }, []);

  return (
    <div
      data-reaction-lane=""
      aria-hidden="true"
      className="pointer-events-none absolute inset-y-0 left-0 z-40 w-(--reaction-lane) text-[clamp(1rem,1.04vw,1.25rem)]"
    >
      {floaters.map((floater) => (
        <Disc key={floater.id} floater={floater} />
      ))}
    </div>
  );
}
