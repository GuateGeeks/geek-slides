import type { Scoreboard as ScoreboardData, Team } from "@geek-slides/shared";
import { teamColor } from "../../lib/teamColors";

const num = (n: number) => String(n).replace(".", ",");

/**
 * Tabla de puntos: podio de individuales y barras de promedio por equipo.
 * Hereda el color del texto (`currentColor`), así que sirve sobre fondo oscuro o claro.
 * Los nombres son alias escritos por los asistentes: se pintan como texto plano y solo se recortan visualmente.
 */
export function Scoreboard({ scoreboard, teams }: { scoreboard: ScoreboardData; teams: Team[] | null }) {
  if (scoreboard.individuals.length === 0) return <p className="text-2xl font-semibold">Aún no hay puntos</p>;

  // Las barras se miden contra los puntos posibles (maxPoints): un promedio de 3 sobre 30 se ve pequeño, no lleno.
  // Si no hubiera maxPoints, se escala contra el mejor promedio para que la barra mayor no quede vacía.
  const best = Math.max(0, ...(scoreboard.teams ?? []).map((t) => t.average));
  const scale = scoreboard.maxPoints > 0 ? Math.max(scoreboard.maxPoints, best) : best;

  return (
    <div className="grid gap-10 md:grid-cols-2">
      <section aria-labelledby="sb-individuals">
        <h3 id="sb-individuals" className="mb-4 text-2xl font-bold">
          Mejores puntajes
        </h3>
        <ol className="grid gap-3">
          {scoreboard.individuals.map((p, i) => (
            <li key={i} className="flex items-center gap-4 text-2xl">
              <span aria-hidden="true" className="w-8 shrink-0 text-right font-bold tabular-nums">
                {i + 1}
              </span>
              <span className="sr-only">Puesto {i + 1}: </span>
              <span className="min-w-0 flex-1 truncate font-semibold" title={p.name}>
                {p.name}
              </span>
              <span className="shrink-0 font-bold tabular-nums">{num(p.points)} pts</span>
            </li>
          ))}
        </ol>
      </section>

      {scoreboard.teams && scoreboard.teams.length > 0 ? (
        <section aria-labelledby="sb-teams">
          <h3 id="sb-teams" className="mb-4 text-2xl font-bold">
            Promedio por equipo
          </h3>
          <ul className="grid gap-4">
            {scoreboard.teams.map((t) => {
              const index = teams?.findIndex((x) => x.id === t.teamId) ?? -1;
              const team = index >= 0 ? teams?.[index] : undefined;
              const color = teamColor(Math.max(index, 0));
              const width = scale > 0 ? Math.min(100, (t.average / scale) * 100) : 0;
              return (
                <li key={t.teamId}>
                  <div className="flex items-baseline justify-between gap-3 text-xl">
                    <span className="min-w-0 truncate font-semibold" title={team?.name ?? t.teamId}>
                      {team ? `${index + 1}. ${team.name}` : t.teamId}
                    </span>
                    <span className="shrink-0 font-bold tabular-nums">{num(t.average)} pts</span>
                  </div>
                  <div aria-hidden="true" className="mt-1 h-4 overflow-hidden rounded border border-current/60">
                    <div
                      data-bar
                      className="h-full border-r border-current motion-safe:transition-[width] motion-safe:duration-700"
                      style={{ width: `${width}%`, backgroundColor: color.bg }}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
