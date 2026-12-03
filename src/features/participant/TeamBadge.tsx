import type { Team } from "@geek-slides/shared";
import { teamColor } from "../../lib/teamColors";

/** Insignia del equipo propio: color del equipo con contorno, siempre con número y nombre. */
export function TeamBadge({ teams, teamId }: { teams: Team[] | null; teamId: string | null }) {
  const index = teams && teamId ? teams.findIndex((t) => t.id === teamId) : -1;
  const team = index >= 0 ? teams![index] : undefined;
  if (!team) return null;
  const color = teamColor(index);
  return (
    <p
      className="inline-flex min-h-9 min-w-0 items-center rounded-full px-3 py-1 font-display text-base font-bold leading-tight outline-2 outline-offset-2"
      style={{ backgroundColor: color.bg, color: color.fg, outlineColor: color.bg, outlineStyle: "solid" }}
    >
      <span className="truncate">
        Equipo {index + 1} · {team.name}
      </span>
    </p>
  );
}
