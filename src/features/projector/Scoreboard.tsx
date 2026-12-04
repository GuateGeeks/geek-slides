import type { CSSProperties } from "react";
import type { Scoreboard as ScoreboardData, Team } from "@geek-slides/shared";
import { teamColor } from "../../lib/teamColors";

const num = (n: number) => String(n).replace(".", ",");

// Entrada del podio (spec 8.5): las filas caen de la última a la primera. Solo en el escenario (teléfono y
// proyector); las herramientas del presentador no llevan entradas animadas (8.6).
const DROP_IN = "dark-ctx:motion-safe:animate-drop-in dark-ctx:motion-safe:stagger";

const RANK_CHIP = "numerals grid shrink-0 place-items-center font-extrabold leading-none";

/* Podio. El 1.º es una losa accent; 2.º y 3.º, filas surface-2; del 4.º en adelante, filas con solo borde. */
const PODIUM = {
  first: {
    row: "grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-[0.58em] rounded-[0.58em] border-(length:--stroke) border-edge bg-accent px-[0.5em] pt-[0.3em] pb-[0.4em] text-on-accent",
    rank: "row-span-2 size-[1.62em] rounded-[0.42em] bg-on-accent text-[1.37em] text-accent",
    name: "font-display text-[2.53em] leading-[1.1] font-extrabold tracking-[-0.02em] font-stretch-[78%]",
    points: "justify-self-start text-[1.47em]",
  },
  high: {
    row: "flex min-h-[2.53em] items-center gap-[0.58em] rounded-[0.58em] border-(length:--stroke-quiet) border-line-strong bg-surface-2 px-[0.5em] py-[0.2em] text-fg",
    rank: "size-[1.7em] rounded-[0.47em] bg-well text-[0.89em] text-fg",
    name: "flex-1 font-display text-[1.16em] leading-[1.15] font-bold font-stretch-[88%]",
    points: "text-[1.16em]",
  },
  rest: {
    row: "flex min-h-[2em] items-center gap-[0.58em] rounded-[0.58em] border-(length:--stroke-quiet) border-line px-[0.5em] py-[0.15em]",
    rank: "size-[1.7em] rounded-[0.47em] bg-well text-[0.89em] text-fg",
    name: "flex-1 font-display leading-[1.15] font-bold font-stretch-[88%]",
    points: "",
  },
} as const;

const podiumOf = (index: number) => (index === 0 ? PODIUM.first : index < 3 ? PODIUM.high : PODIUM.rest);

const HEADING = "mb-[0.55em] text-[max(0.84em,0.875rem)] font-bold text-muted";

/*
 * Dos disposiciones, según el ancho de la propia tabla (no el de la ventana) medido en em, para que no dependa de
 * dónde se monte:
 * - Estrecha (teléfono): una columna, individuales arriba y equipos debajo; cada equipo es una ficha con borde, con
 *   tecla del número, nombre y puntos en una línea y la barra debajo. Tamaños de la spec 7.2 sobre la base de 16 px
 *   (nombre 17 px, puntos 20 px, tecla de 36 px).
 * - Ancha, desde 30em (proyector, panel del presentador): dos columnas y cada equipo en una sola línea, sin marco,
 *   para que quepan los ocho. Tamaños sobre la base de 38 px del panel (nombre 35 px, puntos 44 px, tecla de 64 px).
 * El umbral queda entre lo más ancho que mide un teléfono (unos 26em) y un proyector de 1024 px (unos 32em).
 */
const COLUMNS = "@[30em]/board:grid-cols-[minmax(0,3fr)_minmax(0,5fr)]";
const TEAM_ROW = "grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-[0.5em] gap-y-[0.3em] @[30em]/board:grid-cols-[auto_minmax(0,1.3fr)_minmax(0,1fr)_auto]";
const TEAM_METER = "order-last col-span-full flex min-w-0 items-center gap-[0.5em] @[30em]/board:order-none @[30em]/board:col-span-1";
const TEAM_FRAME = "rounded-[0.9em] border-(length:--stroke) px-[0.55em] py-[0.5em]";
// Sin fila propia, el marco es solo de la disposición estrecha.
const TEAM_FRAME_NARROW_ONLY = "@[30em]/board:border-0 @[30em]/board:p-0";

/**
 * Tabla de puntos: podio de individuales y barras de promedio por equipo. La usan el proyector, el teléfono y el
 * panel del presentador; los colores salen de los tokens del contexto y las medidas van en em (crecen con el panel).
 * Los nombres son alias escritos por los asistentes: se pintan como texto plano y solo se recortan visualmente.
 *
 * `ownTeamId` lo pasa solo el teléfono (spec 10.7) y solo marca la fila propia: la de ese equipo lleva `data-own`,
 * el resalte y la etiqueta «Tu equipo». No hay fila individual propia: las filas solo traen el alias, que no es único.
 * No pasarla, pasar `null` o pasar un equipo que no está en la tabla pintan lo mismo. Cuando hay fila propia, todas
 * las filas de equipo conservan el marco a cualquier ancho, para que la propia no baile respecto a las demás.
 */
export function Scoreboard({ scoreboard, teams, ownTeamId }: { scoreboard: ScoreboardData; teams: Team[] | null; ownTeamId?: string | null }) {
  if (scoreboard.individuals.length === 0) return <p className="text-[1.25em] font-semibold text-muted">Aún no hay puntos</p>;

  // Las barras se miden contra los puntos posibles (maxPoints): un promedio de 3 sobre 30 se ve pequeño, no lleno.
  // Si no hubiera maxPoints, se escala contra el mejor promedio para que la barra mayor no quede vacía.
  const best = Math.max(0, ...(scoreboard.teams ?? []).map((t) => t.average));
  const scale = scoreboard.maxPoints > 0 ? Math.max(scoreboard.maxPoints, best) : best;
  const hasTeams = scoreboard.teams !== null && scoreboard.teams.length > 0;
  const hasOwn = ownTeamId != null && (scoreboard.teams ?? []).some((t) => t.teamId === ownTeamId);
  const places = scoreboard.individuals.length;

  return (
    <div className="@container/board w-full">
      <div className={`grid gap-x-[2em] gap-y-[1.25em] ${hasTeams ? COLUMNS : ""}`.trim()}>
        <section aria-labelledby="sb-individuals" className={hasTeams ? "min-w-0" : "mx-auto w-full max-w-[24em] min-w-0"}>
          <h3 id="sb-individuals" className={HEADING}>
            Mejores puntajes
          </h3>
          <ol className="grid gap-[0.42em]">
            {scoreboard.individuals.map((p, i) => {
              const look = podiumOf(i);
              return (
                <li key={i} className={`${look.row} ${DROP_IN}`} style={{ "--i": places - 1 - i } as CSSProperties}>
                  {/* El puesto visible es decorativo y neutro (nunca el color de un equipo); el que se lee es «Puesto N:». */}
                  <span aria-hidden="true" data-rank className={`${RANK_CHIP} ${look.rank}`}>
                    {i + 1}
                  </span>
                  <span className="sr-only">Puesto {i + 1}: </span>
                  <span className={`min-w-0 truncate ${look.name}`} title={p.name}>
                    {p.name}
                  </span>
                  <span className={`numerals shrink-0 leading-none font-extrabold whitespace-nowrap ${look.points}`.trim()}>{num(p.points)} pts</span>
                </li>
              );
            })}
          </ol>
        </section>

        {hasTeams ? (
          <section aria-labelledby="sb-teams" className="min-w-0">
            <h3 id="sb-teams" className={HEADING}>
              Promedio por equipo
            </h3>
            <ul className={`grid gap-[0.5em] ${hasOwn ? "" : "@[30em]/board:gap-[0.28em]"}`.trim()}>
              {(scoreboard.teams ?? []).map((t) => {
                const index = teams?.findIndex((x) => x.id === t.teamId) ?? -1;
                const team = index >= 0 ? teams?.[index] : undefined;
                const color = teamColor(Math.max(index, 0));
                const width = scale > 0 ? Math.min(100, (t.average / scale) * 100) : 0;
                const own = hasOwn && t.teamId === ownTeamId;
                const frame = `${TEAM_FRAME} ${own ? "border-inverse bg-surface-2 text-fg" : "border-line"} ${hasOwn ? "" : TEAM_FRAME_NARROW_ONLY}`.trim();
                return (
                  <li key={t.teamId} data-own={own ? "true" : undefined} className={`${TEAM_ROW} ${frame}`}>
                    {/* Tecla del número: decorativa (el número ya va en el nombre). Un equipo que no está en `teams` no la lleva. */}
                    {team ? (
                      <b
                        aria-hidden="true"
                        data-team-key
                        className="numerals grid size-[2.25em] shrink-0 place-items-center rounded-[0.47em] border-2 border-edge leading-none font-extrabold @[30em]/board:size-[1.68em]"
                        style={{ backgroundColor: color.bg, color: color.fg }}
                      >
                        {index + 1}
                      </b>
                    ) : null}
                    <span className={`min-w-0 truncate text-[1.0625em] font-bold @[30em]/board:text-[0.92em] ${team ? "" : "col-span-2"}`.trim()} title={team?.name ?? t.teamId}>
                      {team ? `Equipo ${index + 1} · ${team.name}` : t.teamId}
                    </span>
                    <span className={TEAM_METER}>
                      {own ? (
                        <span className="shrink-0 rounded-full border-(length:--stroke-quiet) border-line-strong px-[0.6em] py-[0.2em] text-[0.875em] leading-none font-bold whitespace-nowrap">
                          Tu equipo
                        </span>
                      ) : null}
                      {/* Pista = pozo de 1em con 0.12em de relleno (spec 7.2). El relleno del equipo lleva contorno edge: se ve sobre blanco y desaparece en el escenario. */}
                      <span aria-hidden="true" className="block h-[1em] min-w-0 flex-1 rounded-[0.37em] bg-well p-[0.12em]">
                        <span
                          data-bar
                          className={`block h-full rounded-[0.24em] border-2 border-edge motion-safe:transition-[width] motion-safe:duration-(--duration-slow) motion-safe:ease-standard ${width > 0 ? "" : "invisible"}`.trim()}
                          style={{ width: `${width}%`, backgroundColor: color.bg }}
                        />
                      </span>
                    </span>
                    <span className="numerals shrink-0 text-right text-[1.25em] leading-none font-extrabold whitespace-nowrap @[30em]/board:min-w-[3.6em] @[30em]/board:text-[1.16em]">{num(t.average)} pts</span>
                  </li>
                );
              })}
            </ul>
          </section>
        ) : null}
      </div>
    </div>
  );
}
