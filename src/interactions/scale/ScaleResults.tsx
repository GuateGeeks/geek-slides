import type { ActivityResults, PublicActivity, ScaleConfig } from "@geek-slides/shared";
import { Histogram } from "../charts/Histogram";
import { scaleValues } from "./values";

// Mismas claves que `shared/src/interactions/scale.ts`.
const key = (n: number) => String(Number(n.toFixed(10)));
const fmt = (n: number) => n.toLocaleString("es");

export function ScaleResults({ results, activity }: { results: ActivityResults; activity: PublicActivity }) {
  if (results.type !== "scale") return null;
  if (results.respondents === 0) return <p>Sin respuestas todavía</p>;
  const config = activity.config as ScaleConfig;
  const base = results.baseline;
  return (
    <div className="grid gap-[0.75em]">
      <Histogram
        bars={scaleValues(config).map((v) => ({
          label: fmt(v),
          count: results.distribution[key(v)] ?? 0,
          baseline: base ? (base.distribution[key(v)] ?? 0) : undefined,
        }))}
        mean={results.mean}
        baselineMean={base ? base.mean : undefined}
        min={config.min}
        step={config.step}
      />
      <p className="numerals font-semibold">
        {results.respondents} {results.respondents === 1 ? "respuesta" : "respuestas"} · media {results.mean === null ? "sin respuestas" : fmt(results.mean)}
      </p>
    </div>
  );
}
