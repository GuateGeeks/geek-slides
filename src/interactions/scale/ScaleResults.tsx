import type { ActivityResults, PublicActivity, ScaleConfig } from "@geek-slides/shared";

// Mismas claves que `shared/src/interactions/scale.ts`.
const key = (n: number) => String(Number(n.toFixed(10)));
const fmt = (n: number) => n.toLocaleString("es");

export function ScaleResults({ results, activity }: { results: ActivityResults; activity: PublicActivity }) {
  if (results.type !== "scale") return null;
  if (results.respondents === 0) return <p>Sin respuestas todavía</p>;
  const { min, max, step } = activity.config as ScaleConfig;
  const n = Math.round((max - min) / step);
  const values = Array.from({ length: n + 1 }, (_, i) => Number((min + i * step).toFixed(10)));
  return (
    <div className="grid gap-3">
      <ul className="grid gap-2">
        {values.map((v) => {
          const count = results.distribution[key(v)] ?? 0;
          const pct = Math.round((count / results.respondents) * 100);
          return (
            <li key={key(v)}>
              <div className="flex justify-between gap-2 font-medium">
                <span>{fmt(v)}</span>
                <span>
                  {count} · {pct} %
                </span>
              </div>
              <div aria-hidden="true" className="mt-1 h-3 overflow-hidden rounded bg-slate-200">
                <div className="h-full bg-indigo-700 transition-[width] duration-500 motion-reduce:transition-none" style={{ width: `${pct}%` }} />
              </div>
            </li>
          );
        })}
      </ul>
      <p className="font-semibold">
        {results.respondents} respuestas · media {results.mean === null ? "sin respuestas" : fmt(results.mean)}
      </p>
    </div>
  );
}
