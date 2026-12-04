import type { CSSProperties } from "react";
import type { Scoreboard as ScoreboardData, Team } from "@geek-slides/shared";
import { teamColor } from "../../lib/teamColors";

const num = (n: number) => String(n).replace(".", ",");

// Entrada del podio (spec 8.5): las filas caen de la última a la primera. Solo en el escenario (teléfono y
// proyector); las herramientas del presentador no llevan entradas animadas (8.6).
const DROP_IN = "dark-ctx:motion-safe:animate-drop-in dark-ctx:motion-safe:stagger";

const RANK_CHIP = "numerals grid shrink-0 place-items-center font-extrabold leading-none";

/*
 * Podio. El 1.º es una losa accent; 2.º y 3.º, filas surface-2; del 4.º en adelante, filas con solo borde. Un empate
 * arriba (lo normal tras el primer quiz, todos con 100) es éxito compartido: cada líder empatado lleva el sol en una
 * fila del tamaño de las demás (`shared`), todas iguales. Nadie lleva la losa grande: el orden entre iguales es azar.
 */
const PODIUM = {
  first: {
    row: "grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-[0.58em] rounded-[0.58em] border-(length:--stroke) border-edge bg-accent px-[0.5em] pt-[0.3em] pb-[0.4em] text-on-accent",
    rank: "row-span-2 size-[1.62em] rounded-[0.42em] bg-on-accent text-[1.37em] text-accent",
    // El tamaño va en línea (`firstNameEm`): baja con el largo del nombre.
    name: "font-display leading-[1.1] font-extrabold tracking-[-0.02em] font-stretch-[78%]",
    points: "justify-self-start text-[1.47em]",
  },
  shared: {
    row: "flex min-h-[2.53em] items-center gap-[0.58em] rounded-[0.58em] border-(length:--stroke) border-edge bg-accent px-[0.5em] py-[0.2em] text-on-accent",
    rank: "size-[1.7em] rounded-[0.47em] bg-on-accent text-[0.89em] text-accent",
    name: "flex-1 font-display text-[1.16em] leading-[1.15] font-bold font-stretch-[88%]",
    points: "text-[1.16em]",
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

/*
 * Puesto con empates (1, 1, 3): el de cada fila es 1 + cuántos tienen más puntos. La losa es del primer puesto solo si
 * es de una persona: con un empate arriba nadie la lleva, porque el orden entre iguales (el de ingreso) es azar; todos
 * los líderes llevan el sol por igual. Los demás empatados también comparten aspecto: 2.º y 3.º puesto, filas
 * surface-2; desde el 4.º, solo borde.
 */
function placesOf(points: readonly number[]): number[] {
  return points.map((p) => 1 + points.filter((other) => other > p).length);
}
function podiumOf(place: number, soleLeader: boolean) {
  if (place === 1) return soleLeader ? PODIUM.first : PODIUM.shared;
  return place <= 3 ? PODIUM.high : PODIUM.rest;
}

/*
 * Nombre de la losa: 2.53em (96 px sobre la base de 38) si es corto; si no, baja con su largo hasta 1.3em, para que
 * «Participante 12» (el nombre por defecto, los alias van ocultos) quepa entero en la columna del proyector. En esa
 * columna caben unos 11.7em de nombre y un carácter de la Bricolage condensada mide unos 0.44em. Pasado el mínimo, recorta.
 */
const FIRST_NAME_ROOM_EM = 11.7;
const firstNameEm = (name: string) => Math.round(Math.min(2.53, Math.max(1.3, FIRST_NAME_ROOM_EM / (Math.max(name.length, 1) * 0.44))) * 100) / 100;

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
/*
 * Nombre de equipo: en el teléfono parte en dos líneas antes de recortarse («Equipo 2 · Antiestafas» no cabe en una
 * a 360 px); desde el umbral, una sola línea con «…». `truncate` sigue siendo el recorte de base.
 */
const TEAM_NAME =
  "min-w-0 truncate whitespace-normal! line-clamp-2 text-[1.0625em] font-bold @[30em]/board:block @[30em]/board:whitespace-nowrap! @[30em]/board:text-[0.92em]";
// Sin fila propia, el marco es solo de la disposición estrecha.
const TEAM_FRAME_NARROW_ONLY = "@[30em]/board:border-0 @[30em]/board:p-0";

/*
 * Proyector (`stage`): con pocas filas la tarjeta dejaba vacía su mitad inferior (N1). La letra no puede crecer (los
 * nombres de equipo ya llenan su columna), así que crecen las filas: cada lista reparte unos 15em de la base entre sus
 * filas, con tope, y la pista de las barras engorda con ellas. Hasta cinco equipos, además, cada equipo conserva su
 * ficha con borde, como en el teléfono, para que la fila alta se lea llena y no como un hueco. Con cinco puestos y
 * ocho equipos (la maqueta) el reparto queda por debajo de lo natural y no cambia nada. 15em es lo que cabe a
 * 1280 × 720 (a 1920 × 1080 sobra algo más); si no cabe (reloj, 4:3), `useFitText` encoge todo como siempre.
 * Solo desde el umbral: en la disposición estrecha nada crece.
 */
const STAGE_FILL_EM = 15;
const STAGE_FRAMED_TEAMS = 5;
const ROW_MAX_EM = 4.2;
const BAR_MAX_EM = 1.5;
const PODIUM_GAP_EM = 0.42;
/** Alto aproximado de la losa del líder único (nombre de 96 px y puntos debajo): no se reparte, ya es la fila grande. */
const SLAB_EM = 5.5;
const em2 = (n: number) => `${Math.round(n * 100) / 100}em`;
const rowEm = (rows: number, gap: number, taken = 0) =>
  Math.max(0, Math.min(ROW_MAX_EM, (STAGE_FILL_EM - taken - gap * (rows - 1)) / Math.max(rows - (taken > 0 ? 1 : 0), 1)));
const STAGE_ROW = "@[30em]/board:min-h-(--sb-row)";
const STAGE_TRACK = "@[30em]/board:h-(--sb-bar)";

/** Rótulo de equipo: el «·» va unido al nombre (espacio de no separación) para no quedar colgado al partir la línea. */
const teamLabel = (n: number, name: string) => `Equipo ${n} ·\u00a0${name}`;

/**
 * Tabla de puntos: podio de individuales y barras de promedio por equipo. La usan el proyector, el teléfono y el
 * panel del presentador; los colores salen de los tokens del contexto y las medidas van en em (crecen con el panel).
 * Los nombres son alias escritos por los asistentes: se pintan como texto plano y solo se recortan visualmente.
 *
 * `ownTeamId` lo pasa solo el teléfono (spec 10.7) y solo marca la fila propia: la de ese equipo lleva `data-own`,
 * el resalte y la etiqueta «Tu equipo». No hay fila individual propia: las filas solo traen el alias, que no es único.
 * No pasarla, pasar `null` o pasar un equipo que no está en la tabla pintan lo mismo. Cuando hay fila propia, todas
 * las filas de equipo conservan el marco a cualquier ancho, para que la propia no baile respecto a las demás.
 *
 * `stage` lo pasa solo el panel del proyector: con pocas filas, las filas crecen para llenar el alto (ver STAGE_FILL_EM).
 */
export function Scoreboard({
  scoreboard,
  teams,
  ownTeamId,
  stage = false,
}: {
  scoreboard: ScoreboardData;
  teams: Team[] | null;
  ownTeamId?: string | null;
  /** Solo el panel del proyector: con pocas filas, las filas crecen para llenar el alto. */
  stage?: boolean;
}) {
  if (scoreboard.individuals.length === 0) return <p className="text-[1.25em] font-semibold text-muted">Aún no hay puntos</p>;

  // Las barras comparan equipos: se miden contra el mejor promedio, que llena su pista. Contra los puntos posibles de
  // toda la charla (maxPoints), tras el primer quiz todas quedaban casi vacías y parecía que todos iban mal. El número
  // de puntos sigue al lado de cada barra.
  const scale = Math.max(0, ...(scoreboard.teams ?? []).map((t) => t.average));
  const hasTeams = scoreboard.teams !== null && scoreboard.teams.length > 0;
  const hasOwn = ownTeamId != null && (scoreboard.teams ?? []).some((t) => t.teamId === ownTeamId);
  const places = scoreboard.individuals.length;
  const ranks = placesOf(scoreboard.individuals.map((p) => p.points));
  const soleLeader = ranks.filter((rank) => rank === 1).length === 1;

  // Equipos de mayor a menor promedio, como la maqueta; a igual promedio, por número de equipo (y los que no están en
  // `teams`, tras los conocidos). La tecla sigue mostrando el número del equipo, no el puesto.
  const numberOf = (teamId: string) => {
    const i = teams?.findIndex((x) => x.id === teamId) ?? -1;
    return i >= 0 ? i : Number.MAX_SAFE_INTEGER;
  };
  const teamRows = [...(scoreboard.teams ?? [])].sort((a, b) => b.average - a.average || numberOf(a.teamId) - numberOf(b.teamId) || a.teamId.localeCompare(b.teamId));

  // Fichas con borde a cualquier ancho: con fila propia (teléfono) o, en el proyector, con pocos equipos.
  const framed = hasOwn || (stage && teamRows.length <= STAGE_FRAMED_TEAMS);
  const teamRowEm = rowEm(teamRows.length, framed ? 0.5 : 0.28);
  const podiumStyle = stage ? ({ "--sb-row": em2(rowEm(places, PODIUM_GAP_EM, soleLeader ? SLAB_EM : 0)) } as CSSProperties) : undefined;
  const teamStyle = stage ? ({ "--sb-row": em2(teamRowEm), "--sb-bar": em2(Math.min(BAR_MAX_EM, Math.max(1, teamRowEm * 0.36))) } as CSSProperties) : undefined;
  const stageRow = stage ? ` ${STAGE_ROW}` : "";

  return (
    <div className="@container/board w-full">
      <div className={`grid gap-x-[2em] gap-y-[1.25em] ${hasTeams ? COLUMNS : ""}`.trim()}>
        <section aria-labelledby="sb-individuals" className={hasTeams ? "min-w-0" : "mx-auto w-full max-w-[24em] min-w-0"}>
          <h3 id="sb-individuals" className={HEADING}>
            Mejores puntajes
          </h3>
          <ol className="grid gap-[0.42em]" style={podiumStyle}>
            {scoreboard.individuals.map((p, i) => {
              const place = ranks[i] ?? i + 1;
              const look = podiumOf(place, soleLeader);
              return (
                <li key={i} className={`${look.row} ${DROP_IN}${stageRow}`} style={{ "--i": places - 1 - i } as CSSProperties}>
                  {/* El puesto visible es decorativo y neutro (nunca el color de un equipo); el que se lee es «Puesto N:». */}
                  <span aria-hidden="true" data-rank className={`${RANK_CHIP} ${look.rank}`}>
                    {place}
                  </span>
                  <span className="sr-only">Puesto {place}: </span>
                  <span
                    className={`min-w-0 truncate ${look.name}`}
                    style={look === PODIUM.first ? { fontSize: `${firstNameEm(p.name)}em` } : undefined}
                    title={p.name}
                  >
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
            <ul className={`grid gap-[0.5em] ${framed ? "" : "@[30em]/board:gap-[0.28em]"}`.trim()} style={teamStyle}>
              {teamRows.map((t) => {
                const index = teams?.findIndex((x) => x.id === t.teamId) ?? -1;
                const team = index >= 0 ? teams?.[index] : undefined;
                const color = teamColor(Math.max(index, 0));
                const width = scale > 0 ? Math.min(100, (t.average / scale) * 100) : 0;
                const own = hasOwn && t.teamId === ownTeamId;
                const name = (
                  <span className={`${TEAM_NAME} ${team || own ? "" : "col-span-2"}`.trim()} title={team?.name ?? t.teamId}>
                    {team ? teamLabel(index + 1, team.name) : t.teamId}
                  </span>
                );
                const frame = `${TEAM_FRAME} ${own ? "border-inverse bg-surface-2 text-fg" : "border-line"} ${framed ? "" : TEAM_FRAME_NARROW_ONLY}`.trim();
                return (
                  <li key={t.teamId} data-own={own ? "true" : undefined} className={`${TEAM_ROW} ${frame}${stageRow}`}>
                    {/* Ficha del número, redonda para no leerse como puesto ahora que el orden es por promedio. Decorativa (el número ya va en el nombre); un equipo que no está en `teams` no la lleva. */}
                    {team ? (
                      <b
                        aria-hidden="true"
                        data-team-key
                        className="numerals grid size-[2.25em] shrink-0 place-items-center rounded-full border-2 border-edge leading-none font-extrabold @[30em]/board:size-[1.68em]"
                        style={{ backgroundColor: color.bg, color: color.fg }}
                      >
                        {index + 1}
                      </b>
                    ) : null}
                    {own ? (
                      // Fila propia: «Tu equipo» va junto al nombre, para que su pista mida lo mismo que las demás.
                      <span className={`flex min-w-0 flex-wrap items-center gap-x-[0.5em] gap-y-[0.25em] ${team ? "" : "col-span-2"}`.trim()}>
                        {name}
                        <span className="shrink-0 rounded-full border-(length:--stroke-quiet) border-line-strong px-[0.6em] py-[0.2em] text-[0.875em] leading-none font-bold whitespace-nowrap">
                          Tu equipo
                        </span>
                      </span>
                    ) : (
                      name
                    )}
                    <span className={TEAM_METER}>
                      {/* Pista = pozo de 1em con 0.12em de relleno (spec 7.2; en el proyector, con pocas filas, engorda hasta 1.5em). El relleno del equipo lleva contorno edge: se ve sobre blanco y desaparece en el escenario. */}
                      <span aria-hidden="true" className={`block h-[1em] min-w-0 flex-1 rounded-[0.37em] bg-well p-[0.12em]${stage ? ` ${STAGE_TRACK}` : ""}`}>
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
