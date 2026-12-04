import { useCallback, type CSSProperties, type ReactNode } from "react";
import type { ActivityResults, PublicActivity, Scoreboard as ScoreboardData, Team } from "@geek-slides/shared";
import { getInteractionUi } from "../../interactions/registry";
import { ClockChip } from "./ClockChip";
import { Scoreboard } from "./Scoreboard";
import { useFitText } from "./useFitText";

type Variant = "side" | "wide";

// Dónde va el panel (con la ficha del cronómetro encima, sin solaparse).
const FRAME: Record<Variant, string> = {
  // Columna a la derecha del mazo: el slide se reduce, no queda tapado.
  side: "flex min-h-0 w-[min(56rem,46vw)] shrink-0 flex-col items-end gap-[1.25vw] py-[1.9vw] pr-[2.5vw]",
  // Casi toda la pantalla, sobre el mazo. Con las reacciones encendidas deja libre el carril de la izquierda.
  wide: "absolute inset-6 z-10 flex min-h-0 flex-col items-end gap-4 group-data-[reactions=on]/live:left-(--reaction-lane)",
};

// Tarjeta: `surface` con borde quieto y sin caída (no se pulsa). Entra con `rise`.
const CARD = "w-full rounded-card border-(length:--stroke-quiet) border-line bg-surface text-fg motion-safe:animate-rise";

// Tamaño base que escala con la pantalla: los componentes de resultados dimensionan en em,
// así que aquí se ven grandes y en el teléfono y el panel conservan su tamaño.
const BOX: Record<Variant, string> = {
  side: "max-h-full min-h-0 overflow-y-auto px-[1.05em] py-[0.85em]",
  // El panel ancho no recorta: la cabecera aloja a Geeky en la tabla de puntos. Lo que se desplaza es su cuerpo.
  wide: "flex min-h-0 flex-1 flex-col px-[1.1em] py-[0.8em]",
};
const FONT: Record<Variant | "fill", string> = {
  side: "text-[clamp(1.5rem,2.2vw,3rem)]",
  wide: "text-[clamp(1.75rem,2.4vw,3.25rem)]",
  // Galería de equipos: 4 × 2 tarjetas que llenan el alto del panel, con base menor para que quepan sin desplazarse.
  fill: "text-[clamp(1rem,1.25vw,1.75rem)]",
};
// Título: 48 px en el lateral y 76 px en el ancho, a 1920 px (spec 7.2). En la galería, 48 px: las tarjetas necesitan el alto.
const TITLE: Record<Variant | "fill", string> = {
  side: "mb-[0.6em] font-display text-[1.15em] leading-[1.08] font-bold tracking-[-0.01em] text-balance font-stretch-[88%]",
  wide: "font-display text-[1.65em] leading-none font-extrabold tracking-[-0.02em] text-balance font-stretch-[80%]",
  fill: "font-display text-[2em] leading-none font-extrabold tracking-[-0.02em] text-balance font-stretch-[80%]",
};

const FILL_TYPES = new Set(["team-link"]);

/** Mínimo del panel lateral encogido: 0.6 × 42 px ≈ 25 px a 1920, aún legible desde el fondo. */
const SIDE_FIT_MIN = 0.6;
/*
 * Base de la tabla de puntos: 0.826em del panel ancho (46 px → 38 px a 1920), la base a la que está medida
 * `Scoreboard` (nombre de equipo 35 px, tecla de 64 px, 1.º puesto 96 px; spec 11.2). Con cinco puestos, ocho equipos,
 * la franja de equipos o el reloj encoge hasta caber, como mucho hasta la mitad.
 */
const BOARD_BASE = 0.826;
const BOARD_FIT_MIN = 0.5;

// En el panel ancho la nube abarca más rango de tamaños (ver WordCloud).
const WIDE_STYLE = { "--cloud-max": 5.5 } as CSSProperties;

function Panel({
  variant,
  title,
  clock,
  fill = false,
  mascotSlot = false,
  mascot,
  children,
}: {
  variant: Variant;
  title: string;
  clock: ReactNode;
  fill?: boolean;
  /** Reserva en la cabecera el hueco `panel` de Geeky (solo la tabla de puntos): ocupa su sitio aunque Geeky esté en otro, para que nada se mueva. */
  mascotSlot?: boolean;
  mascot?: ReactNode;
  children: ReactNode;
}) {
  const size = fill ? "fill" : variant;
  // Panel lateral: el título y las filas encogen juntos hasta caber en el alto (C6). Tabla de puntos: el cuerpo (C5).
  const sideFit = useFitText({ min: SIDE_FIT_MIN });
  const boardFit = useFitText({ min: BOARD_FIT_MIN, max: BOARD_BASE });
  const { room: boardRoom, box: boardBox } = boardFit;
  // En la tabla el cuerpo es a la vez la caja de alto fijo y lo que se desplazaría. Ref estable: no se vuelve a montar.
  const boardBody = useCallback(
    (el: HTMLElement | null) => {
      boardRoom(el);
      boardBox(el);
    },
    [boardRoom, boardBox],
  );
  const aside = (content: ReactNode, ref?: (el: HTMLElement | null) => void) => (
    <aside ref={ref} aria-label="Resultados" data-variant={variant} className={`${CARD} ${BOX[variant]} ${FONT[size]}`} style={variant === "wide" ? WIDE_STYLE : undefined}>
      {content}
    </aside>
  );

  if (variant === "side") {
    return (
      <div className={FRAME.side}>
        {clock ? <ClockChip className="shrink-0">{clock}</ClockChip> : null}
        {/* Columna bajo la ficha: la tarjeta queda centrada en vertical, sin dejar media columna vacía (V-proyector-5). */}
        <div ref={sideFit.room} className="flex min-h-0 w-full flex-1 flex-col justify-center">
          {aside(
            <div ref={sideFit.inner} data-fit="">
              <h2 className={TITLE[size]}>{title}</h2>
              {children}
            </div>,
            sideFit.box,
          )}
        </div>
      </div>
    );
  }

  return (
    <div className={FRAME.wide}>
      {clock ? <ClockChip className="shrink-0">{clock}</ClockChip> : null}
      {aside(
        <>
          <div className="mb-[0.5em] flex shrink-0 items-center justify-between gap-[1em]">
            <h2 className={`min-w-0 ${TITLE[size]}`}>{title}</h2>
            {mascotSlot ? (
              // La caja de Geeky es más alta que el título: los márgenes negativos evitan que la cabecera crezca.
              <span className="-my-[2vw] grid size-(--geeky-md) shrink-0 place-items-center [--geeky-md:clamp(6rem,8vw,9.5rem)]">{mascot}</span>
            ) : null}
          </div>
          {fill ? (
            // Galería: ocupa todo el alto.
            <div className="grid min-h-0 flex-1 grid-rows-[minmax(0,1fr)]">{children}</div>
          ) : mascotSlot ? (
            // Tabla de puntos: arriba, bajo el título, como en la maqueta, y encogida hasta caber (nadie desplaza el proyector).
            <div ref={boardBody} className="grid min-h-0 flex-1 overflow-y-auto [align-content:start]">
              <div ref={boardFit.inner} data-fit="" className="text-[0.826em]">
                {children}
              </div>
            </div>
          ) : (
            // Nube y plano: centrados en vertical, sin cortarse si desbordan.
            <div className="grid min-h-0 flex-1 overflow-y-auto [align-content:safe_center]">{children}</div>
          )}
        </>,
      )}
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

/**
 * Tabla de puntos del quiz: siempre en panel ancho, con el título del slide. `mascot` es Geeky cuando le toca el
 * hueco `panel` (spec 9.10): cabecera, a la derecha del título, fuera de cualquier recorte.
 */
export function ScoreboardPanel({
  title,
  scoreboard,
  teams,
  clock,
  mascot,
}: {
  title: string;
  scoreboard: ScoreboardData;
  teams: Team[] | null;
  clock: ReactNode;
  mascot?: ReactNode;
}) {
  return (
    <Panel variant="wide" title={title} clock={clock} mascotSlot mascot={mascot}>
      <Scoreboard scoreboard={scoreboard} teams={teams} stage />
    </Panel>
  );
}
