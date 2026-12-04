import type { ActivityResults, PublicActivity, Team } from "@geek-slides/shared";
import { teamColor } from "../../lib/teamColors";
import { BarList, BarRow, ResultTag, TeamKey } from "../multiple-choice/ResultsBars";

const LEADER = "Más votada";

/**
 * Votos por equipo: una barra por equipo con su color. Un equipo es siempre número + «Equipo N · Nombre»: el color
 * lo acompaña, nunca lo sustituye. Los rellenos de equipo llevan `border-2 border-edge` (spec 7.3): sobre blanco dan
 * el límite y en el escenario se funden con el pozo. Sin `teams`, el teamId hace de nombre y no hay tecla de número.
 * `stage` lo pasa el proyector.
 */
export function TeamVoteResults({ results, teams, stage = false }: { results: ActivityResults; activity: PublicActivity; teams?: Team[] | null; stage?: boolean }) {
  if (results.type !== "team-vote") return null;
  if (results.respondents === 0) return <p>Sin respuestas todavía</p>;
  const rows =
    teams && teams.length > 0
      ? teams.map((t, i) => ({ id: t.id, number: i + 1, label: `Equipo ${i + 1} · ${t.name}`, color: teamColor(i) }))
      : Object.keys(results.counts).map((id, i) => ({ id, number: null, label: id, color: teamColor(i) }));
  const counts = rows.map((r) => results.counts[r.id] ?? 0);
  const top = Math.max(...counts);
  const leaderId = top > 0 && counts.filter((c) => c === top).length === 1 ? rows[counts.indexOf(top)]?.id : undefined;
  return (
    <BarList stage={stage} rows={rows.length}>
      {rows.map((r, i) => {
        const count = results.counts[r.id] ?? 0;
        return (
          <BarRow
            key={r.id}
            stage={stage}
            index={i}
            keycap={r.number !== null ? <TeamKey number={r.number} stage={stage} bg={r.color.bg} fg={r.color.fg} /> : undefined}
            label={r.label}
            labelClassName="font-bold"
            tags={
              r.id === leaderId ? (
                <ResultTag tone="inverse" stage={stage} stamp>
                  {LEADER}
                </ResultTag>
              ) : null
            }
            count={count}
            pct={Math.round((count / results.respondents) * 100)}
            barClassName="border-2 border-edge"
            barColor={r.color.bg}
          />
        );
      })}
    </BarList>
  );
}
