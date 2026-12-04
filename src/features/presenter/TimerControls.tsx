import { Button } from "../../components/Button";
import { Countdown, formatRemaining } from "../../components/Countdown";

const PRESETS = [1, 2, 5, 10] as const;

/** Cronómetro de la sala: el sugerido por el slide, preajustes y detener. Iniciar uno nuevo reemplaza al que corre. */
export function TimerControls({
  suggestedSeconds,
  timer,
  disabled,
  onStart,
  onStop,
}: {
  suggestedSeconds: number | null;
  timer: { endsAtMs: number; totalSec: number } | null;
  disabled: boolean;
  onStart: (seconds: number) => void;
  onStop: () => void;
}) {
  const suggested = suggestedSeconds !== null ? formatRemaining(suggestedSeconds * 1000) : null;
  return (
    <div className="grid gap-3">
      {timer && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* La ficha la pone quien aloja el reloj (spec 8.4) y solo se pinta en el estado `ok`, cuando el reloj dibuja
              nada más que la cifra: en los demás estados él mismo es la pastilla y la ficha sobraría alrededor. */}
          <div className="inline-flex rounded-full border-(length:--stroke-quiet) border-transparent has-[[data-state=ok]]:border-line-strong has-[[data-state=ok]]:bg-surface-2">
            <Countdown endsAtMs={timer.endsAtMs} />
          </div>
          <Button variant="ghost" disabled={disabled} onClick={onStop}>
            Detener
          </Button>
        </div>
      )}
      {/* Tecla quieta: la acción principal del panel es «Siguiente» o la de la actividad, no el cronómetro. */}
      {suggested !== null && suggestedSeconds !== null && (
        <Button variant="ghost" disabled={disabled} aria-label={`Iniciar cronómetro de ${suggested}`} onClick={() => onStart(suggestedSeconds)} className="w-full">
          Iniciar <span className="numerals ml-1.5">{suggested}</span>
        </Button>
      )}
      {/* Los cuatro preajustes en una fila: sin «10 min» huérfano en una segunda línea. */}
      <div className="grid grid-cols-4 gap-2">
        {PRESETS.map((m) => (
          <Button key={m} variant="ghost" disabled={disabled} onClick={() => onStart(m * 60)} className="numerals px-1! whitespace-nowrap">
            {m} min
          </Button>
        ))}
      </div>
    </div>
  );
}
