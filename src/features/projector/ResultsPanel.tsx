import type { CSSProperties, ReactNode } from "react";
import type { ActivityResults, PublicActivity, Scoreboard as ScoreboardData, Team } from "@geek-slides/shared";
import { getInteractionUi } from "../../interactions/registry";
import { ClockChip } from "./ClockChip";
import { Scoreboard } from "./Scoreboard";

type Variant = "side" | "wide";

// Dónde va el panel (con el chip del cronómetro encima, sin solaparse).
const FRAME: Record<Variant, string> = {
  // Columna a la derecha del mazo: el slide se reduce, no queda tapado.
  side: "flex min-h-0 w-[min(56rem,46vw)] shrink-0 flex-col gap-4 py-6 pr-6",
  // Casi toda la pantalla, sobre el mazo.
  wide: "absolute inset-6 z-10 flex min-h-0 flex-col gap-4",
};

// Tamaño base que escala con la pantalla: los componentes de resultados dimensionan en em,
// así que aquí se ven grandes y en el teléfono y el panel conservan su tamaño.
const CARD: Record<Variant, string> = {
  side: "max-h-full min-h-0 overflow-y-auto px-[0.8em] py-[0.7em]",
  wide: "flex min-h-0 flex-1 flex-col overflow-y-auto px-[1.1em] py-[0.8em]",
};
const FONT: Record<Variant | "fill", string> = {
  side: "text-[clamp(1.5rem,2.2vw,3rem)]",
  wide: "text-[clamp(1.75rem,2.4vw,3.25rem)]",
  // Galería de equipos: 4 × 2 tarjetas que llenan el alto del panel, con base menor para que quepan sin desplazarse.
  fill: "text-[clamp(1rem,1.25vw,1.75rem)]",
};

const FILL_TYPES = new Set(["team-link"]);

// En el panel ancho la nube abarca más rango de tamaños (ver WordCloud).
const WIDE_STYLE = { "--cloud-max": 5.5 } as CSSProperties;

function Panel({ variant, title, clock, fill = false, children }: { variant: Variant; title: string; clock: ReactNode; fill?: boolean; children: ReactNode }) {
  return (
    <div className={FRAME[variant]}>
      {clock ? <ClockChip className="self-end">{clock}</ClockChip> : null}
      <aside
        aria-label="Resultados"
        data-variant={variant}
        className={`rounded-3xl border border-line bg-surface text-fg ${CARD[variant]} ${FONT[fill ? "fill" : variant]}`}
        style={variant === "wide" ? WIDE_STYLE : undefined}
      >
        <h2 className="mb-[0.6em] font-display text-[1.15em] font-bold leading-tight text-balance">{title}</h2>
        {/* En el panel ancho el contenido queda centrado en vertical, sin cortarse si desborda; con `fill` ocupa todo el alto. */}
        {variant === "wide" ? (
          <div className={fill ? "grid min-h-0 flex-1 grid-rows-[minmax(0,1fr)]" : "grid flex-1 [align-content:safe_center]"}>{children}</div>
        ) : (
          children
        )}
      </aside>
    </div>
  );
}

/** Resultados de la actividad: panel lateral o ancho según `wide` del tipo. */
export function ResultsPanel({
  activity,
  results,
  teams,
  clock,
}: {
  activity: PublicActivity;
  results: ActivityResults;
  teams: Team[] | null;
  clock: ReactNode;
}) {
  const ui = getInteractionUi(activity.type);
  const Results = ui?.Results;
  if (!Results) return null;
  return (
    <Panel variant={ui.wide ? "wide" : "side"} title={activity.prompt} clock={clock} fill={FILL_TYPES.has(activity.type)}>
      <Results results={results} activity={activity} teams={teams} stage />
    </Panel>
  );
}

/** Tabla de puntos del quiz: siempre en panel ancho, con el título del slide. */
export function ScoreboardPanel({ title, scoreboard, teams, clock }: { title: string; scoreboard: ScoreboardData; teams: Team[] | null; clock: ReactNode }) {
  return (
    <Panel variant="wide" title={title} clock={clock}>
      <Scoreboard scoreboard={scoreboard} teams={teams} />
    </Panel>
  );
}
