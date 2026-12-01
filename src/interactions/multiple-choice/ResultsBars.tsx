import type { ActivityResults, MultipleChoiceConfig, PublicActivity } from "@geek-slides/shared";

export function ResultsBars({ results, activity }: { results: ActivityResults; activity: PublicActivity }) {
  if (results.type !== "multiple-choice") return null;
  const options = (activity.config as MultipleChoiceConfig).options;
  if (results.respondents === 0) return <p>Sin respuestas todavía</p>;
  return (
    <ul className="grid gap-3">
      {options.map((o) => {
        const count = results.counts[o.id] ?? 0;
        const pct = Math.round((count / results.respondents) * 100);
        return (
          <li key={o.id}>
            <div className="flex justify-between gap-2 font-medium">
              <span>{o.label}</span>
              <span>
                {count} · {pct} %
              </span>
            </div>
            <div aria-hidden="true" className="mt-1 h-3 overflow-hidden rounded bg-slate-200">
              <div
                className="h-full bg-indigo-700 transition-[width] duration-500 motion-reduce:transition-none"
                style={{ width: `${pct}%` }}
              />
            </div>
          </li>
        );
      })}
    </ul>
  );
}
