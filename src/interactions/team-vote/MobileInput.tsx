import { useState } from "react";
import type { TeamVoteConfig } from "@geek-slides/shared";
import { SubmitBar } from "../../components/SubmitBar";
import { teamColor } from "../../lib/teamColors";
import type { MobileInputProps } from "../registry";

/** Pregunta de una entrada (spec 11.1): 26 px en la tipografía de titulares; entra con `rise` al abrirse la actividad. */
const PROMPT = "font-display text-[1.625rem] leading-[1.12] font-bold font-stretch-[88%] tracking-[-0.01em] text-balance break-words motion-safe:animate-rise";

/*
 * Tecla de equipo (spec 7.3 y 11.1): una por fila, con caída y `travel`. La elegida (`aria-pressed`) queda hundida con ✓;
 * mientras no se puede votar (enviando o ya enviado) queda hundida y sin recorrido, con su color.
 * El relleno y la tinta del equipo llegan en línea; todo relleno con color de equipo lleva contorno `edge`
 * (se ve sobre blanco y desaparece en el escenario).
 */
const KEY =
  "group flex min-h-15 w-full cursor-pointer items-center gap-3 rounded-key border-2 py-2 pr-3.5 pl-[0.5625rem] text-left text-lg leading-tight font-bold shadow-key select-none " +
  "focus-visible:focus-ring " +
  "active:translate-y-(--drop) active:shadow-none " +
  "disabled:translate-y-1 disabled:cursor-not-allowed disabled:shadow-[0_2px_0_var(--color-edge)] " +
  "aria-pressed:translate-y-1 aria-pressed:shadow-[0_2px_0_var(--color-edge)] " +
  "motion-safe:transition-[translate,box-shadow] motion-safe:duration-(--duration-fast) motion-safe:ease-spring motion-safe:active:duration-(--duration-instant) motion-safe:active:ease-responsive";

/** Tecla del número: decorativa (`aria-hidden`), el nombre accesible de la tecla sigue siendo «Equipo N · Nombre». */
const NUMBER = "numerals grid size-[2.625rem] shrink-0 place-items-center rounded-[0.6875rem] text-[1.375rem] leading-none font-extrabold";

export function MobileInput({ activity, disabled, onSubmit, teams, teamId, answered }: MobileInputProps) {
  const { allowOwnTeam } = activity.config as TeamVoteConfig;
  const [selected, setSelected] = useState<string | null>(null);
  if (!teams || teams.length === 0 || !teamId) return <p className="text-xl font-bold">Aún no tienes equipo.</p>;
  return (
    // Columna flex y no rejilla: un elemento `sticky` dentro de una rejilla no sale de su fila.
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (!disabled && selected !== null) onSubmit({ teamId: selected });
      }}
    >
      <p className={PROMPT}>{activity.prompt}</p>
      <ul className="grid grid-cols-1 gap-3.5">
        {teams.map((t, i) => {
          const own = !allowOwnTeam && t.id === teamId;
          const color = teamColor(i);
          return (
            <li key={t.id}>
              {own ? (
                // La tecla propia no se puede votar: superficie y texto apagado (nunca transparencia); el color del
                // equipo se queda en la tecla del número.
                <button type="button" disabled aria-pressed={false} className={`${KEY} border-line-strong bg-surface-2 text-muted`}>
                  <span
                    aria-hidden="true"
                    data-team-key=""
                    className={`${NUMBER} border-2 border-edge`}
                    style={{ backgroundColor: color.bg, color: color.fg }}
                  >
                    {i + 1}
                  </span>
                  <span className="min-w-0 flex-1 break-words">
                    Equipo {i + 1} · {t.name}
                  </span>
                  <span className="shrink-0 rounded-full border-(length:--stroke-quiet) border-line-strong px-2.5 py-1 text-sm leading-none font-bold whitespace-nowrap uppercase">
                    Tu equipo
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={disabled}
                  aria-pressed={selected === t.id}
                  onClick={() => setSelected(t.id)}
                  style={{ backgroundColor: color.bg, color: color.fg }}
                  className={`${KEY} border-edge`}
                >
                  {/* Cuadro de tinta con la cifra del color del equipo, como en la pegatina. */}
                  <span aria-hidden="true" data-team-key="" className={`${NUMBER} bg-ink`} style={{ color: color.bg }}>
                    {i + 1}
                  </span>
                  <span className="min-w-0 flex-1 break-words">
                    Equipo {i + 1} · {t.name}
                  </span>
                  <span
                    aria-hidden="true"
                    data-ring=""
                    className="grid size-7 shrink-0 place-items-center rounded-full border-2 border-ink group-aria-pressed:bg-ink"
                    style={{ color: color.bg }}
                  >
                    <svg
                      viewBox="0 0 24 24"
                      focusable="false"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="3.6"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="size-4 opacity-0 group-aria-pressed:opacity-100 motion-safe:group-aria-pressed:animate-stamp"
                    >
                      <path d="M5 12.5l4.6 4.6L19 7.5" />
                    </svg>
                  </span>
                </button>
              )}
            </li>
          );
        })}
      </ul>
      <SubmitBar disabled={disabled || selected === null} sticky={!answered} once={!activity.allowUpdate} />
    </form>
  );
}
