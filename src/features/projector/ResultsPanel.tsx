import type { ReactNode } from "react";
import type { ActivityResults, PublicActivity, Scoreboard as ScoreboardData, Team } from "@geek-slides/shared";
import { getInteractionUi } from "../../interactions/registry";
import { Scoreboard } from "./Scoreboard";

type Variant = "side" | "wide";

const FRAME: Record<Variant, string> = {
  // Columna a la derecha del mazo: el slide se reduce, no queda tapado.
  side: "relative mt-6 mr-6 w-[min(46rem,42vw)] shrink-0 self-start max-h-[calc(100%-3rem)] min-h-0 overflow-y-auto p-8 text-[1.75rem]",
  // Casi toda la pantalla, sobre el mazo.
  wide: "absolute inset-6 z-10 flex min-h-0 flex-col overflow-y-auto px-12 py-10 text-3xl",
};

function Panel({ variant, title, timer, children }: { variant: Variant; title: string; timer: ReactNode; children: ReactNode }) {
  return (
    <aside aria-label="Resultados" data-variant={variant} className={`rounded-3xl border border-line bg-surface text-fg ${FRAME[variant]}`}>
      <header className={variant === "wide" ? "mb-8 flex items-start justify-between gap-8" : "mb-6 flex flex-col-reverse gap-4"}>
        <h2 className={`font-display font-bold leading-tight text-balance ${variant === "wide" ? "text-5xl" : "text-3xl"}`}>{title}</h2>
        {timer ? <div className="shrink-0 self-end">{timer}</div> : null}
      </header>
      {/* En el panel ancho el contenido queda centrado en vertical, sin cortarse si desborda. */}
      {variant === "wide" ? <div className="grid flex-1 [align-content:safe_center]">{children}</div> : children}
    </aside>
  );
}

/** Resultados de la actividad: panel lateral o ancho según `wide` del tipo. */
export function ResultsPanel({
  activity,
  results,
  teams,
  timer,
}: {
  activity: PublicActivity;
  results: ActivityResults;
  teams: Team[] | null;
  timer: ReactNode;
}) {
  const ui = getInteractionUi(activity.type);
  const Results = ui?.Results;
  if (!Results) return null;
  return (
    <Panel variant={ui.wide ? "wide" : "side"} title={activity.prompt} timer={timer}>
      <Results results={results} activity={activity} teams={teams} />
    </Panel>
  );
}

/** Tabla de puntos del quiz: siempre en panel ancho, con el título del slide. */
export function ScoreboardPanel({ title, scoreboard, teams, timer }: { title: string; scoreboard: ScoreboardData; teams: Team[] | null; timer: ReactNode }) {
  return (
    <Panel variant="wide" title={title} timer={timer}>
      <Scoreboard scoreboard={scoreboard} teams={teams} />
    </Panel>
  );
}
