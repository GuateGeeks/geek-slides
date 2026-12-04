import { useId } from "react";
import type { ActivityPhase, CheerState, SessionStatus } from "@geek-slides/shared";
import { Button } from "../../components/Button";
import { serverNow } from "../../lib/serverClock";
import { useCheerRunning } from "../../lib/useCheerRunning";
import { useNow } from "../../lib/useNow";

// «Terminar ahora» y «Quitar medidor» comparten fila en el ancho de la columna lateral. Las del Aplausómetro van a
// ancho completo y sin partir: en media columna «Aplausómetro 10 s» dejaba la «s» sola en otra línea.
const KEY = "px-2!";
const WIDE = `${KEY} col-span-2 whitespace-nowrap`;

/**
 * «Momentos» (spec 10.1 y 11.3): el Aplausómetro y «Celebrar». El panel no puede fiarse de los mensajes de fallo
 * (el cliente muestra el texto genérico del código), así que cada control se deshabilita cuando el servidor lo
 * rechazaría, y todos mientras hay un comando en vuelo (`pending`).
 *
 * Todas son teclas quietas: la acción principal del panel sigue siendo «Siguiente». La línea de estado del medidor
 * tiene su hueco reservado al pie, para que ninguna tecla se mueva bajo el dedo cuando empieza o termina una ronda.
 * Con la actividad abierta ese hueco explica por qué el Aplausómetro está apagado (si no hay un medidor que contar).
 */
export function MomentsControls({
  cheer,
  status,
  activityPhase,
  pending,
  run,
}: {
  cheer: CheerState | null;
  status: SessionStatus;
  activityPhase: ActivityPhase;
  pending: boolean;
  run: (command: string, params?: Record<string, unknown>) => void;
}) {
  const running = useCheerRunning(cheer);
  const live = status === "live";
  const canCheer = !pending && live && activityPhase !== "open";
  const hintId = useId();
  const hint = cheer === null && live && activityPhase === "open";
  const describedBy = hint ? hintId : undefined;

  return (
    <div className="grid gap-3">
      <div className="grid grid-cols-2 gap-2">
        <Button variant="ghost" className={WIDE} disabled={!canCheer} aria-describedby={describedBy} onClick={() => run("startCheer", { seconds: 10 })}>
          Aplausómetro 10 s
        </Button>
        <Button variant="ghost" className={WIDE} disabled={!canCheer} aria-describedby={describedBy} onClick={() => run("startCheer", { seconds: 20 })}>
          Aplausómetro 20 s
        </Button>
        <Button variant="ghost" className={KEY} disabled={pending || !running} onClick={() => run("stopCheer")}>
          Terminar ahora
        </Button>
        <Button variant="ghost" className={KEY} disabled={pending || cheer === null} onClick={() => run("clearCheer")}>
          Quitar medidor
        </Button>
        <Button variant="ghost" className={`${KEY} col-span-2`} disabled={pending || !live} onClick={() => run("celebrate")}>
          Celebrar
        </Button>
      </div>
      <div className="min-h-6">
        {cheer !== null && (running ? <CheerRemaining endsAtMs={cheer.endsAtMs} /> : <p className="leading-6 font-semibold">Aplausómetro en pantalla</p>)}
        {hint && (
          <p id={hintId} className="text-sm leading-6 text-muted">
            Cierra la actividad para usar el Aplausómetro.
          </p>
        )}
      </div>
    </div>
  );
}

/** Solo existe durante una ronda: el tic de 250 ms vuelve a pintar esta línea, no el panel (spec 10.5). */
function CheerRemaining({ endsAtMs }: { endsAtMs: number }) {
  useNow(250);
  const left = Math.max(0, Math.ceil((endsAtMs - serverNow()) / 1000));
  return <p className="numerals leading-6 font-semibold">{`Quedan ${left} s`}</p>;
}
