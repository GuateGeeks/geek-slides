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
  return (
    <ul className="grid gap-3">
      {rows.map((r) => {
        const count = results.counts[r.id] ?? 0;
        const pct = Math.round((count / results.respondents) * 100);
        return (
          <li key={r.id}>
            <div className="flex justify-between gap-2 font-medium">
              <span className="flex flex-wrap items-center gap-2">
                {r.label}
                {r.id === leaderId ? <span className="rounded border border-current px-1.5 py-0.5 text-sm font-semibold">{LEADER}</span> : null}
              </span>
              <span>
                {count} · {pct} %
              </span>
            </div>
            <div aria-hidden="true" className="mt-1 h-4 overflow-hidden rounded border border-current/40">
              <div
                className="h-full border-r-2 border-current motion-safe:transition-[width] motion-safe:duration-500"
                style={{ width: `${pct}%`, backgroundColor: r.color }}
              />
            </div>
          </li>
        );
      })}
    </ul>
  );
}
