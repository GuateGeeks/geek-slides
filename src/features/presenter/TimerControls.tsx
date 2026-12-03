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
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2">
          <Countdown endsAtMs={timer.endsAtMs} totalSec={timer.totalSec} />
          <Button variant="secondary" disabled={disabled} onClick={onStop}>
            Detener
          </Button>
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        {suggested !== null && suggestedSeconds !== null && (
          <Button disabled={disabled} aria-label={`Iniciar cronómetro de ${suggested}`} onClick={() => onStart(suggestedSeconds)}>
            Iniciar <span className="numerals ml-1.5">{suggested}</span>
          </Button>
        )}
        {PRESETS.map((m) => (
          <Button key={m} variant="secondary" disabled={disabled} onClick={() => onStart(m * 60)} className="numerals px-3">
            {m} min
          </Button>
        ))}
      </div>
    </div>
  );
}
