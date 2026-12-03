import type { Scoreboard as ScoreboardData, Team } from "@geek-slides/shared";
import { teamColor } from "../../lib/teamColors";

const num = (n: number) => String(n).replace(".", ",");

/** Podio: los tres primeros más grandes. Tamaños en em: crecen con el panel del proyector. */
const PODIUM = ["text-[1.5em]", "text-[1.25em]", "text-[1.25em]"];

/**
 * Tabla de puntos: podio de individuales y barras de promedio por equipo.
 * Hereda el color del texto (`currentColor`), así que sirve sobre fondo oscuro o claro.
 * Los nombres son alias escritos por los asistentes: se pintan como texto plano y solo se recortan visualmente.
 */
export function Scoreboard({ scoreboard, teams }: { scoreboard: ScoreboardData; teams: Team[] | null }) {
  if (scoreboard.individuals.length === 0) return <p className="text-[1.25em] font-semibold">Aún no hay puntos</p>;

  // Las barras se miden contra los puntos posibles (maxPoints): un promedio de 3 sobre 30 se ve pequeño, no lleno.
  // Si no hubiera maxPoints, se escala contra el mejor promedio para que la barra mayor no quede vacía.
  const best = Math.max(0, ...(scoreboard.teams ?? []).map((t) => t.average));
  const scale = scoreboard.maxPoints > 0 ? Math.max(scoreboard.maxPoints, best) : best;

  return (
    <div className="grid gap-x-[2em] gap-y-[1.25em] md:grid-cols-2">
      <section aria-labelledby="sb-individuals">
        <h3 id="sb-individuals" className="mb-[0.6em] text-[0.8em] font-semibold opacity-80">
          Mejores puntajes
        </h3>
        <ol className="grid gap-[0.45em]">
          {scoreboard.individuals.map((p, i) => (
            <li key={i} className="flex items-baseline gap-[0.6em]">
              {/* El puesto va al tamaño base para que los nombres queden alineados; el podio agranda nombre y puntos. */}
              <span aria-hidden="true" className="numerals w-[1.4em] shrink-0 text-right font-bold opacity-80">
                {i + 1}
              </span>
              <span className="sr-only">Puesto {i + 1}: </span>
              <span className={`min-w-0 flex-1 truncate font-semibold ${PODIUM[i] ?? ""}`} title={p.name}>
                {p.name}
              </span>
              <span className={`numerals shrink-0 font-bold ${PODIUM[i] ?? ""}`}>{num(p.points)} pts</span>
            </li>
          ))}
        </ol>
      </section>

      {scoreboard.teams && scoreboard.teams.length > 0 ? (
        <section aria-labelledby="sb-teams">
          <h3 id="sb-teams" className="mb-[0.6em] text-[0.8em] font-semibold opacity-80">
            Promedio por equipo
          </h3>
          <ul className="grid gap-[0.8em]">
            {scoreboard.teams.map((t) => {
              const index = teams?.findIndex((x) => x.id === t.teamId) ?? -1;
              const team = index >= 0 ? teams?.[index] : undefined;
              const color = teamColor(Math.max(index, 0));
              const width = scale > 0 ? Math.min(100, (t.average / scale) * 100) : 0;
              return (
                <li key={t.teamId}>
                  <div className="flex items-baseline justify-between gap-[0.5em]">
                    <span className="min-w-0 truncate font-semibold" title={team?.name ?? t.teamId}>
                      {team ? `Equipo ${index + 1} · ${team.name}` : t.teamId}
                    </span>
                    <span className="numerals shrink-0 font-bold">{num(t.average)} pts</span>
                  </div>
                  <div aria-hidden="true" className="mt-[0.25em] h-[0.75em] overflow-hidden rounded-full border border-current/60 bg-current/10">
                    <div
                      data-bar
                      className="h-full rounded-full border-r-2 border-current motion-safe:transition-[width] motion-safe:duration-700"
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
