import type { ReactNode } from "react";
import { Chip } from "../../components/Chip";
import { serverNow } from "../../lib/serverClock";
import { useNow } from "../../lib/useNow";

const CELLS = 24;
/** Las seis últimas celdas se encienden en `accent`: la sala está casi al máximo. */
const HOT_FROM = CELLS - 6;

/** 0 a 100, entero; lo que no es un número finito vale 0. */
const percent = (value: number) => (Number.isFinite(value) ? Math.min(100, Math.max(0, Math.round(value))) : 0);
/** Celdas que corresponden a un nivel: cualquier aplauso enciende ya la primera. */
const cellsFor = (value: number) => Math.ceil((value * CELLS) / 100);

const STATUS = "numerals [--chip-size:clamp(1.125rem,1.46vw,1.75rem)]";
const CELL = "rounded-[0.22vw] motion-safe:transition-[background-color] motion-safe:duration-(--duration-fast) motion-safe:ease-standard";

/** «Quedan N s»: hoja que solo existe durante una ronda; se repinta ella sola, con el reloj del servidor. */
function Remaining({ endsAtMs }: { endsAtMs: number }) {
  useNow(250);
  const seconds = Math.max(0, Math.ceil((endsAtMs - serverNow()) / 1000));
  return <Chip className={STATUS}>{`Quedan ${seconds} s`}</Chip>;
}

/**
 * Medidor del Aplausómetro (spec 10.5): franja opaca anclada al pie del área en vivo, sobre la barra de unión.
 * Tapa el quinto inferior del slide mientras hay ronda en el estado, también sobre un panel de resultados.
 * Solo pinta lo que recibe de `useCheerMeter`: el nivel llena 24 celdas de izquierda a derecha y el pico queda
 * marcado en una celda y escrito en número (el color nunca va solo). El pico es de esta ronda y de esta sala:
 * nunca se presenta como una clasificación.
 *
 * `mascot` es Geeky cuando le toca el hueco `meter` (M29): a la izquierda del título, con su globo. Es decorativo
 * (`aria-hidden`): el valor del medidor lo siguen diciendo `aria-valuenow` y `aria-valuetext`.
 */
export function CheerMeter({
  level,
  peak,
  running,
  endsAtMs,
  mascot,
}: {
  level: number;
  peak: number;
  running: boolean;
  endsAtMs: number;
  mascot?: ReactNode;
}) {
  const now = percent(level);
  const best = percent(peak);
  const lit = cellsFor(now);
  const peakCell = cellsFor(best) - 1;
  return (
    <div
      role="meter"
      aria-label="Aplausómetro"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={now}
      aria-valuetext={`${now} de 100; pico de esta ronda: ${best}`}
      data-peak={best}
      data-running={running}
      className="absolute inset-x-0 bottom-0 z-30 flex h-[clamp(9rem,20vh,14rem)] items-center gap-[2.5vw] border-t-(length:--stroke-quiet) border-line bg-surface ps-[max(var(--reaction-lane),5.83vw)] pe-[2.5vw] text-fg"
    >
      {mascot ? <div className="flex shrink-0 items-center [--geeky-md:clamp(6rem,8vw,9.5rem)]">{mascot}</div> : null}
      <div className="grid shrink-0 justify-items-start gap-[1.4vh]">
        <p className="font-display text-[clamp(2rem,3.3vw,4rem)] leading-none font-extrabold font-stretch-[88%]">Aplausómetro</p>
        {running ? <Remaining endsAtMs={endsAtMs} /> : <Chip className={STATUS}>Ronda terminada</Chip>}
      </div>
      <div className="grid min-w-0 flex-1 gap-[1.4vh]">
        {/* Pista en pozo. Decorativa: el valor lo lleva `aria-valuenow`. */}
        <div aria-hidden="true" className="grid h-[clamp(2.5rem,6.6vh,4.5rem)] grid-cols-24 gap-[0.3vw] rounded-[0.8vw] bg-well p-[0.4vw]">
          {Array.from({ length: CELLS }, (_, i) => {
            const on = i < lit;
            const isPeak = i === peakCell;
            const tone = isPeak ? "bg-inverse" : on ? (i >= HOT_FROM ? "bg-accent" : "bg-sky") : "bg-line";
            return <span key={i} data-cell="" data-on={on} data-peak-cell={isPeak ? "" : undefined} className={`${CELL} ${tone}`} />;
          })}
        </div>
        <p className="numerals text-[clamp(1.25rem,1.6vw,2rem)] leading-none font-bold text-muted">{`Pico de esta ronda: ${best}`}</p>
      </div>
    </div>
  );
}
