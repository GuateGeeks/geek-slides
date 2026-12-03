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

  // Tamaños en em: crecen con el contexto (grandes en el proyector, como siempre en teléfono y panel).
  // Relleno de la paleta con contorno currentColor (≥ 3:1 sobre fondo claro y oscuro); pista currentColor atenuada.
  return (
    <ul className="grid gap-[0.75em]">
      {options.map((o, i) => {
        const count = results.counts[o.id] ?? 0;
        const pct = Math.round((count / results.respondents) * 100);
        const leader = o.id === leaderId;
        return (
          <li key={o.id}>
            <div className="flex items-baseline justify-between gap-[0.5em] font-medium">
              <span className="flex min-w-0 flex-wrap items-center gap-[0.5em]">
                {o.label}
                {leader ? <span className="rounded border border-current/60 px-[0.4em] py-[0.1em] text-[0.75em] font-semibold">{LEADER}</span> : null}
              </span>
              <span className="numerals shrink-0 font-semibold">
                {count} · {pct} %
              </span>
            </div>
            <div aria-hidden="true" data-track="" className="mt-[0.3em] h-[0.75em] overflow-hidden rounded-full border border-current/60 bg-current/10">
              <div
                data-bar=""
                className={`h-full rounded-full motion-safe:transition-[width] motion-safe:duration-500 ${pct > 0 && pct < 100 ? "border-r-2 border-current" : ""}`}
                style={{ width: `${pct}%`, backgroundColor: seriesColor(i) }}
              />
            </div>
          </li>
        );
      })}
    </ul>
  );
}
