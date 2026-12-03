import type { ActivityResults, PublicActivity, Team } from "@geek-slides/shared";
import { teamColor } from "../../lib/teamColors";

const LEADER = "Más votada";

/** Hereda el color del contexto (currentColor): sirve sobre fondo oscuro y claro. Sin `teams`, el teamId hace de nombre. */
export function TeamVoteResults({ results, teams }: { results: ActivityResults; activity: PublicActivity; teams?: Team[] | null }) {
  if (results.type !== "team-vote") return null;
  if (results.respondents === 0) return <p>Sin respuestas todavía</p>;
  const rows = teams && teams.length > 0
    ? teams.map((t, i) => ({ id: t.id, label: `Equipo ${i + 1} · ${t.name}`, color: teamColor(i).bg }))
    : Object.keys(results.counts).map((id, i) => ({ id, label: id, color: teamColor(i).bg }));
  const counts = rows.map((r) => results.counts[r.id] ?? 0);
  const top = Math.max(...counts);
  const leaderId = top > 0 && counts.filter((c) => c === top).length === 1 ? rows[counts.indexOf(top)]?.id : undefined;
  // Tamaños en em: crecen con el contexto (grandes en el proyector).
  return (
    <ul className="grid gap-[0.75em]">
      {rows.map((r) => {
        const count = results.counts[r.id] ?? 0;
        const pct = Math.round((count / results.respondents) * 100);
        return (
          <li key={r.id}>
            <div className="flex items-baseline justify-between gap-[0.5em] font-medium">
              <span className="flex min-w-0 flex-wrap items-center gap-[0.5em]">
                {r.label}
                {r.id === leaderId ? <span className="rounded border border-current px-[0.4em] py-[0.1em] text-[0.75em] font-semibold">{LEADER}</span> : null}
              </span>
              <span className="numerals shrink-0 font-semibold">
                {count} · {pct} %
              </span>
            </div>
            <div aria-hidden="true" data-track="" className="mt-[0.3em] h-[0.75em] overflow-hidden rounded-full border border-current/60 bg-current/10">
              <div
                className={`h-full rounded-full motion-safe:transition-[width] motion-safe:duration-500 ${pct > 0 && pct < 100 ? "border-r-2 border-current" : ""}`}
                style={{ width: `${pct}%`, backgroundColor: r.color }}
              />
            </div>
          </li>
        );
      })}
    </ul>
  );
}
