import type { ActivityResults, PinConfig, PublicActivity } from "@geek-slides/shared";
import { Plane } from "./Plane";

const pct = (n: number) => `${(n * 100).toFixed(1)}%`;

export function PinResults({ results, activity }: { results: ActivityResults; activity: PublicActivity }) {
  if (results.type !== "pin") return null;
  if (results.respondents === 0) return <p>Sin respuestas todavía</p>;
  const quadrants = { ur: 0, ul: 0, dr: 0, dl: 0 };
  for (const { x, y } of results.points) {
    quadrants[`${y >= 0.5 ? "u" : "d"}${x >= 0.5 ? "r" : "l"}` as keyof typeof quadrants] += 1;
  }
  const summary: [string, number][] = [
    ["Arriba a la derecha", quadrants.ur],
    ["Arriba a la izquierda", quadrants.ul],
    ["Abajo a la derecha", quadrants.dr],
    ["Abajo a la izquierda", quadrants.dl],
  ];
  return (
    <div className="mx-auto grid w-full max-w-[max(36rem,16em)] gap-[0.75em]">
      <Plane config={activity.config as PinConfig}>
        {results.points.map(({ x, y }, i) => (
          <span
            key={i}
            data-pin-point=""
            aria-hidden="true"
            className="absolute size-[max(1rem,0.55em)] -translate-x-1/2 translate-y-1/2 rounded-full bg-secondary/60 ring-1 ring-current"
            style={{ left: pct(x), bottom: pct(y) }}
          />
        ))}
      </Plane>
      <p className="numerals font-semibold">
        {results.respondents} {results.respondents === 1 ? "respuesta" : "respuestas"}
      </p>
      <ul aria-label="Resumen por cuadrantes" className="numerals grid grid-cols-2 gap-x-[1em] gap-y-[0.25em] text-[0.875em]">
        {summary.map(([label, n]) => (
          <li key={label}>
            {label}: {n}
          </li>
        ))}
      </ul>
    </div>
  );
}
