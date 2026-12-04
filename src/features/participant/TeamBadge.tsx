import type { Team } from "@geek-slides/shared";
import { teamColor } from "../../lib/teamColors";

/**
 * Pegatina del equipo propio (spec 7.3, solo teléfono): relleno del color del equipo con tinta, borde crema,
 * contorno y caída en `edge`, giro de −2.5° y el número en un cuadro de tinta. Entra con `stamp` al asignarse.
 * El color nunca va solo: siempre número y «Equipo N · Nombre». El número es decoración (`aria-hidden`) y el
 * texto vive en su propio `<span>`, que es el que se recorta si el nombre no cabe.
 */
export function TeamBadge({ teams, teamId }: { teams: Team[] | null; teamId: string | null }) {
  const index = teams && teamId ? teams.findIndex((t) => t.id === teamId) : -1;
  const team = index >= 0 ? teams![index] : undefined;
  if (!team) return null;
  const color = teamColor(index);
  return (
    <span
      className="inline-flex max-w-full min-w-0 items-center gap-2 rounded-sticker border-(length:--stroke) border-inverse py-[0.3125rem] pr-3 pl-1.5 text-[0.9375rem] leading-[1.15] font-bold shadow-sticker [rotate:-2.5deg] motion-safe:animate-stamp"
      style={{ backgroundColor: color.bg, color: color.fg }}
    >
      <b
        aria-hidden="true"
        className="numerals grid h-[1.625rem] min-w-[1.625rem] shrink-0 place-items-center rounded-[0.5625rem] px-1.5 text-base leading-none font-extrabold"
        style={{ backgroundColor: color.fg, color: color.bg }}
      >
        {index + 1}
      </b>
      <span className="min-w-0 truncate">{`Equipo ${index + 1} · ${team.name}`}</span>
    </span>
  );
}
