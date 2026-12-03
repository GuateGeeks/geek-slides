import type { ActivityResults, MultipleChoiceConfig, PublicActivity } from "@geek-slides/shared";
import { Donut } from "../charts/Donut";
import { seriesColor } from "../charts/palette";

const LEADER = "Más votada";

export function ResultsBars({ results, activity }: { results: ActivityResults; activity: PublicActivity }) {
  if (results.type !== "multiple-choice") return null;
  const options = (activity.config as MultipleChoiceConfig).options;
  if (results.respondents === 0) return <p>Sin respuestas todavía</p>;
  // «Más votada» solo si hay un único primer lugar con votos.
  const counts = options.map((o) => results.counts[o.id] ?? 0);
  const top = Math.max(...counts);
  const leaderId = top > 0 && counts.filter((c) => c === top).length === 1 ? options[counts.indexOf(top)]?.id : undefined;

  if (activity.type === "multiple-choice" && activity.resultMode === "donut") {
    return (
      <Donut
        total={results.respondents}
        segments={options.map((o, i) => ({
          label: o.label,
          value: results.counts[o.id] ?? 0,
          color: seriesColor(i),
          badge: o.id === leaderId ? LEADER : undefined,
        }))}
      />
    );
  }

  return (
    <ul className="grid gap-3">
      {options.map((o) => {
        const count = results.counts[o.id] ?? 0;
        const pct = Math.round((count / results.respondents) * 100);
        const leader = o.id === leaderId;
        return (
          <li key={o.id}>
            <div className="flex justify-between gap-2 font-medium">
              <span className="flex flex-wrap items-center gap-2">
                {o.label}
                {leader ? <span className="rounded bg-current/10 px-1.5 py-0.5 text-sm font-semibold">{LEADER}</span> : null}
              </span>
              <span>
                {count} · {pct} %
              </span>
            </div>
            <div aria-hidden="true" className="mt-1 h-3 overflow-hidden rounded bg-slate-200">
              <div
                className={`h-full bg-indigo-700 motion-safe:transition-[width] motion-safe:duration-500 ${leader ? "ring-2 ring-inset ring-indigo-300" : ""}`}
                style={{ width: `${pct}%` }}
              />
            </div>
          </li>
        );
      })}
    </ul>
  );
}
