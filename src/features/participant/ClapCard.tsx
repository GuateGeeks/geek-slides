import { useEffect, useRef, type ReactNode } from "react";
import type { CheerState } from "@geek-slides/shared";
import { Chip } from "../../components/Chip";
import { prefersReducedMotion } from "../../lib/motion";
import { serverNow } from "../../lib/serverClock";
import { useNow } from "../../lib/useNow";
import { createClapSender } from "./claps";

/*
 * Botón gigante: círculo de min(72vw, 18rem) en `primary`, con una caída más honda que la de una tecla
 * (10 px, la de la maqueta) y el mismo recorrido: baja lo que mide la caída y la pierde.
 */
const BUTTON =
  "mb-2.5 grid size-[min(72vw,18rem)] cursor-pointer touch-manipulation place-items-center rounded-full border-(length:--stroke) border-edge bg-primary text-on-primary " +
  "shadow-[0_0.625rem_0_var(--color-edge)] select-none [-webkit-tap-highlight-color:transparent] " +
  "focus-visible:focus-ring " +
  "active:translate-y-2.5 active:shadow-none " +
  "motion-safe:transition-[translate,box-shadow] motion-safe:duration-(--duration-fast) motion-safe:ease-spring " +
  "motion-safe:active:duration-(--duration-instant) motion-safe:active:ease-responsive";

/**
 * Tarjeta del aplauso (spec 10.5). La página la monta solo mientras corre una ronda del Aplausómetro, encima
 * de todo lo demás; `mascot` es la fila del aplauso de Geeky (el único `<Geeky>` de la página).
 * - Un emisor por ronda (`cheer.id`): «Terminar ahora» cambia `endsAtMs`, no la ronda.
 * - Al empezar cada ronda (y al recargar durante una) la tarjeta se trae a la vista: quien estaba desplazado
 *   leyendo su misión no se queda sin botón. `scroll-mt-20` la deja bajo la cabecera fija.
 * - «Quedan N s» sigue al reloj de servidor. No es un cronómetro (`role="timer"`) ni dice «¡Tiempo!»: el de la
 *   sala puede seguir en pantalla. Cambia cada segundo dentro de una región viva: por eso `aria-live="off"`.
 */
export function ClapCard({ sessionId, uid, cheer, mascot }: { sessionId: string; uid: string; cheer: CheerState; mascot?: ReactNode }) {
  const sender = useRef<ReturnType<typeof createClapSender> | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const cheerId = cheer.id;

  // Una vez por ronda. Con movimiento reducido el salto es instantáneo; donde no existe (jsdom) no se hace nada.
  useEffect(() => {
    root.current?.scrollIntoView?.({ block: "start", behavior: prefersReducedMotion() ? "auto" : "smooth" });
  }, [cheerId]);

  useEffect(() => {
    const next = createClapSender(sessionId, uid, cheerId);
    sender.current = next;
    return () => {
      next.stop();
      if (sender.current === next) sender.current = null;
    };
  }, [sessionId, uid, cheerId]);

  // Esta hoja solo existe durante una ronda: su reloj no vuelve a pintar el resto de la vista.
  useNow(250);
  const secondsLeft = Math.max(0, Math.ceil((cheer.endsAtMs - serverNow()) / 1000));

  return (
    <div ref={root} aria-live="off" className="grid scroll-mt-20 justify-items-center gap-4 rounded-card border-(length:--stroke-quiet) border-line bg-surface p-5 text-fg">
      {mascot ? <div className="w-full">{mascot}</div> : null}
      <button type="button" aria-label="Aplaudir" onClick={() => sender.current?.tap()} className={BUTTON}>
        <span aria-hidden="true" className="text-[min(30vw,7.5rem)] leading-none [font-family:var(--font-emoji)]">
          👏
        </span>
      </button>
      <p className="font-display text-3xl leading-none font-extrabold font-stretch-[90%]">¡Aplaude!</p>
      <Chip className="numerals [--chip-size:1.125rem]">{`Quedan ${secondsLeft} s`}</Chip>
    </div>
  );
}
