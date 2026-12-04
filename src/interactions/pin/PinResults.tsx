import type { ActivityResults, PinConfig, PublicActivity } from "@geek-slides/shared";
import { Plane } from "./Plane";

const pct = (n: number) => `${(n * 100).toFixed(1)}%`;

/**
 * Pines de todos sobre el plano (un pozo con retícula, spec 11.2): discos `accent` con contorno `edge`, sin
 * transparencias; donde se amontonan, el contorno los separa. El plano nunca se anima. El conteo y el resumen por
 * cuadrantes dicen en texto lo que el dibujo enseña.
 * Con `stage` (panel ancho del proyector) el plano y el resumen van lado a lado, para que quepan en el alto de la
 * pantalla; en teléfono, panel y reportes van uno debajo del otro.
 */
export function PinResults({ results, activity, stage = false }: { results: ActivityResults; activity: PublicActivity; stage?: boolean }) {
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
  const plane = (
    <Plane config={activity.config as PinConfig}>
      {results.points.map(({ x, y }, i) => (
        <span
          key={i}
          data-pin-point=""
          aria-hidden="true"
          className="absolute size-[max(1rem,0.55em)] -translate-x-1/2 translate-y-1/2 rounded-full border-(length:--stroke-quiet) border-edge bg-accent"
          style={{ left: pct(x), bottom: pct(y) }}
        />
      ))}
    </Plane>
  );
  const count = (
    <p className={`numerals font-semibold ${stage ? "text-[1.25em] leading-none font-extrabold" : ""}`.trim()}>
      {results.respondents} {results.respondents === 1 ? "respuesta" : "respuestas"}
    </p>
  );
  const quadrantList = (
    <ul
      aria-label="Resumen por cuadrantes"
      className={`numerals grid gap-x-[1em] font-semibold text-muted ${stage ? "gap-y-[0.4em] text-[0.8em] whitespace-nowrap" : "grid-cols-2 gap-y-[0.25em] text-[0.875em]"}`}
    >
      {summary.map(([label, n]) => (
        <li key={label}>
          {label}: {n}
        </li>
      ))}
    </ul>
  );
  if (stage) {
    return (
      <div data-layout="side" className="mx-auto grid w-full max-w-[36em] grid-cols-[minmax(0,22em)_auto] items-center gap-x-[1.5em]">
        {plane}
        <div className="grid gap-[0.6em]">
          {count}
          {quadrantList}
        </div>
      </div>
    );
  }
  return (
    <div className="mx-auto grid w-full max-w-[max(36rem,16em)] gap-[0.75em]">
      {plane}
      {count}
      {quadrantList}
    </div>
  );
}
