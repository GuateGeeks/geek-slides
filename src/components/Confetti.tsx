import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { canAnimate, motionMs, prefersReducedMotion } from "../lib/motion";

export type ConfettiPiece = {
  shape: "dot" | "ring" | "triangle" | "bar" | "cross";
  tone: "primary" | "accent" | "sky" | "success" | "pink";
  /** Sale de la esquina inferior izquierda (si no, de la derecha). */
  fromLeft: boolean;
  /** Posición final, en % de la ventana. */
  x: number;
  y: number;
  /** Lado en px, de 10 a 26 (antes de `--confetti-scale`). */
  size: number;
  /** Giro final en grados. */
  turn: number;
  /** Cae en la columna central, donde va el texto del slide: se pinta tenue (`SOFT_OPACITY`) para no taparlo. */
  soft: boolean;
};

const SHAPES = ["dot", "ring", "triangle", "bar", "cross"] as const;
const TONES = ["primary", "accent", "sky", "success", "pink"] as const;

/*
 * Lista fija de destinos: [alcance hacia el centro, altura], los dos de 0 a 1. Están repartidos para que ni
 * 24 ni 48 piezas se amontonen. El `effectId` solo decide por dónde se empieza a leerla y cómo se reparten
 * forma, tono, tamaño y giro: no hay azar al dibujar, así que un mismo efecto se ve igual en cada render.
 */
const SPOTS: readonly (readonly [number, number])[] = [
  [0.5, 0.33], [0.25, 0.67], [0.75, 0.11], [0.13, 0.44], [0.63, 0.78], [0.38, 0.22],
  [0.88, 0.56], [0.06, 0.89], [0.56, 0.04], [0.31, 0.37], [0.81, 0.7], [0.19, 0.15],
  [0.69, 0.48], [0.44, 0.81], [0.94, 0.26], [0.03, 0.59], [0.53, 0.93], [0.28, 0.07],
  [0.78, 0.41], [0.16, 0.74], [0.66, 0.19], [0.41, 0.52], [0.91, 0.85], [0.05, 0.3],
];

/*
 * Columna del texto (N4): a 26–68 px en el proyector, las piezas que caían sobre el título lo tapaban. Las de alcance
 * corto (el 62 % de la lista) caen en el margen de su lado, entre el 2 % y el 14 % del borde, y siguen opacas. Las de
 * alcance largo caen en la columna central (22–56 % desde la izquierda, 40–74 % desde la derecha) y van tenues.
 */
const MARGIN_SHARE = 0.62;
/** Opacidad de una pieza tenue: la de `opacity-50`, la clase con la que queda quieta. */
const SOFT_OPACITY = 0.5;

/** Mezcla de enteros de 32 bits (determinista; no es azar). */
function mix(n: number): number {
  let h = n | 0;
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
  return (h ^ (h >>> 16)) >>> 0;
}

const round1 = (n: number) => Math.round(n * 10) / 10;

/**
 * Piezas de un «Celebrar»: pura y determinista por `effectId`. `x`, `y` en % de la ventana; `size` de 10 a 26.
 * `soft` marca las que caen en la columna del texto.
 */
export function confettiPieces(effectId: number, count: number): ConfettiPiece[] {
  const id = Number.isFinite(effectId) ? Math.floor(effectId) : 0;
  // El id puede ser una marca de tiempo: se pliegan la parte alta y la baja.
  const seed = mix(mix(id % 0x100000000) + Math.floor(id / 0x100000000));
  const pieces: ConfettiPiece[] = [];
  for (let i = 0; i < count; i++) {
    const fromLeft = i % 2 === 0;
    const turnOfSide = Math.floor(i / 2);
    const [reach, height] = SPOTS[(seed + turnOfSide * 7 + (fromLeft ? 0 : 11)) % SPOTS.length] ?? [0.5, 0.5];
    const own = mix(seed + i * 0x9e3779b1);
    const soft = reach >= MARGIN_SHARE;
    const depth = soft ? 22 + ((reach - MARGIN_SHARE) / (1 - MARGIN_SHARE)) * 34 : 2 + (reach / MARGIN_SHARE) * 12;
    pieces.push({
      shape: SHAPES[(seed + i) % SHAPES.length] ?? "dot",
      tone: TONES[(seed + i + Math.floor(i / TONES.length)) % TONES.length] ?? "primary",
      fromLeft,
      x: round1(fromLeft ? depth : 96 - depth),
      y: round1(6 + height * 64),
      size: 10 + (own % 17),
      turn: ((own >>> 8) % 361) - 180,
      soft,
    });
  }
  return pieces;
}

const FILL: Record<ConfettiPiece["tone"], string> = {
  primary: "bg-primary",
  accent: "bg-accent",
  sky: "bg-sky",
  success: "bg-success",
  pink: "bg-pink",
};
const OUTLINE: Record<ConfettiPiece["tone"], string> = {
  primary: "border-primary",
  accent: "border-accent",
  sky: "border-sky",
  success: "border-success",
  pink: "border-pink",
};

function shapeClasses({ shape, tone }: ConfettiPiece): string {
  switch (shape) {
    case "dot":
      return `rounded-full ${FILL[tone]}`;
    case "ring":
      return `rounded-full border-(length:--stroke) ${OUTLINE[tone]}`;
    case "triangle":
      return `[clip-path:polygon(50%_0,100%_100%,0_100%)] ${FILL[tone]}`;
    case "bar":
      return `rounded-full ${FILL[tone]}`;
    case "cross":
      return `[clip-path:polygon(34%_0,66%_0,66%_34%,100%_34%,100%_66%,66%_66%,66%_100%,34%_100%,34%_66%,0_66%,0_34%,34%_34%)] ${FILL[tone]}`;
  }
}

/**
 * Lado en px multiplicado por `--confetti-scale`: 1 si nadie la fija (teléfono); `.projector-root` la sube para que
 * las piezas se lean desde el fondo de la sala. Solo cambia el tamaño: el número de piezas y los tiempos son los mismos.
 */
const scaled = (px: number) => `calc(${px}px * var(--confetti-scale, 1))`;

// Curvas `enter` y `exit` del tema (spec 8.1): la Web Animations API no lee las utilidades de CSS.
const EASE_ENTER = "cubic-bezier(0, 0, 0, 1)";
const EASE_EXIT = "cubic-bezier(0.3, 0, 1, 1)";

/**
 * Sube desde su esquina inferior girando (`epic` · enter) y se desvanece (`slow` · exit). Solo `transform` y `opacity`.
 * La animación manda sobre la clase: la pieza tenue vuela ya tenue, también al cruzar el centro.
 */
function flight(piece: ConfettiPiece, riseMs: number, fadeMs: number): Keyframe[] {
  const dx = round1(piece.fromLeft ? -piece.x : 100 - piece.x);
  const dy = round1(100 - piece.y);
  const landed = `rotate(${piece.turn}deg) scale(1)`;
  const opacity = piece.soft ? SOFT_OPACITY : 1;
  return [
    { transform: `translate(${dx}vw, ${dy}vh) rotate(0deg) scale(0.6)`, opacity, easing: EASE_ENTER },
    { transform: `translate(0vw, 0vh) ${landed}`, opacity, offset: riseMs / (riseMs + fadeMs), easing: EASE_EXIT },
    { transform: `translate(0vw, 3vh) ${landed}`, opacity: 0 },
  ];
}

/**
 * Confeti plano de «Celebrar» (spec 8.3): una capa fija, decorativa y sin eventos de puntero, con 24 piezas
 * en el teléfono y 48 en el proyector (allí, más grandes: `--confetti-scale`). Salen de las dos esquinas
 * inferiores hacia arriba: la mayoría caen en los márgenes y las que llegan a la columna del texto van tenues.
 * Se quita sola con un temporizador (`epic + slow + 100` ms; no depende de `animationend`) y avisa con `onDone`.
 * Con movimiento reducido, o sin Web Animations API, las piezas nacen quietas en su sitio; con movimiento
 * reducido duran 900 ms.
 */
export function Confetti({ effectId, pieces, onDone }: { effectId: number; pieces: 24 | 48; onDone(): void }) {
  const layer = useRef<HTMLDivElement>(null);
  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  });
  const [finished, setFinished] = useState<number | null>(null);
  const list = useMemo(() => confettiPieces(effectId, pieces), [effectId, pieces]);

  useLayoutEffect(() => {
    const reduced = prefersReducedMotion();
    const rise = motionMs("epic");
    const fade = motionMs("slow");
    const running: Animation[] = [];
    if (!reduced) {
      layer.current?.querySelectorAll("[data-piece]").forEach((el, i) => {
        const piece = list[i];
        if (!piece || !canAnimate(el)) return;
        try {
          // Hasta 100 ms de desfase entre piezas: lo que deja de margen el temporizador.
          running.push(el.animate(flight(piece, rise, fade), { duration: rise + fade, delay: (i % 6) * 20, fill: "both" }));
        } catch {
          /* un navegador que rechaza la animación deja la pieza quieta en su sitio */
        }
      });
    }
    const timer = setTimeout(
      () => {
        setFinished(effectId);
        done.current();
      },
      reduced ? rise : rise + fade + 100,
    );
    return () => {
      clearTimeout(timer);
      for (const animation of running) animation.cancel();
    };
  }, [effectId, list]);

  if (finished === effectId) return null;
  return (
    <div ref={layer} data-effect="confetti" aria-hidden="true" className="pointer-events-none fixed inset-0 z-50 overflow-clip">
      {list.map((piece, i) => (
        <span
          key={i}
          data-piece
          data-shape={piece.shape}
          className={`absolute block ${shapeClasses(piece)}${piece.soft ? " opacity-50" : ""}`}
          style={{
            left: `${piece.x}%`,
            top: `${piece.y}%`,
            width: scaled(piece.size),
            height: scaled(piece.shape === "bar" ? Math.round(piece.size * 0.4) : piece.size),
            transform: `rotate(${piece.turn}deg)`,
          }}
        />
      ))}
    </div>
  );
}
