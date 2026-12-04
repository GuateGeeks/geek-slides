import { useEffect, useRef, useState } from "react";
import { REACTION_COOLDOWN_MS, REACTIONS, type ReactionIndex } from "../../lib/live";
import { createReactionSender } from "./reactions";

/*
 * Tecla de reacción: 56 × 48 px, quieta, con caída corta y el mismo recorrido que `Button`. Durante la espera
 * toma el aspecto deshabilitado (hundida, con caída de 2 px) por `aria-disabled`, no por `disabled`: conserva el foco.
 */
const KEY =
  "grid h-12 w-14 flex-none cursor-pointer touch-manipulation place-items-center rounded-[0.875rem] border-(length:--stroke-quiet) border-line-strong bg-surface-2 " +
  "text-[1.5625rem] leading-none shadow-key-sm select-none [font-family:var(--font-emoji)] [-webkit-tap-highlight-color:transparent] " +
  "focus-visible:focus-ring " +
  "active:translate-y-(--drop-sm) active:shadow-none " +
  "motion-safe:transition-[translate,box-shadow] motion-safe:duration-(--duration-fast) motion-safe:ease-spring " +
  "motion-safe:active:duration-(--duration-instant) motion-safe:active:ease-responsive " +
  "aria-disabled:translate-y-1 aria-disabled:cursor-not-allowed aria-disabled:shadow-[0_2px_0_var(--color-edge)]";

/**
 * Barra de reacciones del teléfono (spec 10.3): cinco teclas con emoji y nombre en texto. La página la monta al
 * final de la vista en vivo, solo cuando no compite con «Enviar» ni con el botón de aplauso.
 * - Pegada abajo y en flujo (nunca tapa el final del contenido); sangra contra el margen de `Layout` (`px-4 py-6`).
 *   Las cinco teclas caben en 360 px; por debajo (letra grande, zoom) bajan a una segunda fila centrada.
 * - Una reacción por segundo: durante la espera las cinco teclas llevan `aria-disabled` y un toque se ignora.
 * - El toque propio se ve en el acto (la tecla baja y su emoji se estampa); las reacciones de los demás solo
 *   están en la pantalla grande. Un toque que el emisor descarta (sin conexión) no abre la espera.
 */
export function ReactionBar({ sessionId, uid }: { sessionId: string; uid: string }) {
  const sender = useRef<ReturnType<typeof createReactionSender> | null>(null);
  const [sent, setSent] = useState<{ index: number; turn: number } | null>(null);
  const [cooling, setCooling] = useState(false);

  useEffect(() => {
    const next = createReactionSender(sessionId, uid);
    sender.current = next;
    return () => {
      next.stop();
      if (sender.current === next) sender.current = null;
    };
  }, [sessionId, uid]);

  useEffect(() => {
    if (!cooling) return;
    const timer = setTimeout(() => setCooling(false), REACTION_COOLDOWN_MS);
    return () => clearTimeout(timer);
  }, [cooling]);

  const react = (index: ReactionIndex) => {
    if (cooling || !sender.current?.send(index)) return;
    setSent((prev) => ({ index, turn: (prev?.turn ?? 0) + 1 }));
    setCooling(true);
  };

  return (
    <nav
      aria-label="Reacciones"
      aria-live="off"
      className="sticky bottom-0 z-10 -mx-4 mt-auto -mb-6 flex flex-wrap justify-center gap-3 border-t-(length:--stroke-quiet) border-line bg-surface px-4 pt-3 pb-[calc(0.875rem+var(--drop-sm))]"
    >
      {REACTIONS.map((reaction, index) => {
        const own = sent?.index === index;
        return (
          <button
            key={reaction.label}
            type="button"
            aria-label={`Enviar reacción: ${reaction.label}`}
            aria-disabled={cooling}
            onClick={() => react(index as ReactionIndex)}
            className={KEY}
          >
            {/* La llave cambia con cada envío propio: el estampado vuelve a empezar. */}
            <span key={own ? sent.turn : 0} aria-hidden="true" className={own ? "block motion-safe:animate-stamp" : "block"}>
              {reaction.emoji}
            </span>
          </button>
        );
      })}
    </nav>
  );
}
