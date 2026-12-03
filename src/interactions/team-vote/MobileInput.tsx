import { useState } from "react";
import type { TeamVoteConfig } from "@geek-slides/shared";
import { Button } from "../../components/Button";
import { teamColor } from "../../lib/teamColors";
import type { MobileInputProps } from "../registry";

export function MobileInput({ activity, disabled, onSubmit, teams, teamId }: MobileInputProps) {
  const { allowOwnTeam } = activity.config as TeamVoteConfig;
  const [selected, setSelected] = useState<string | null>(null);
  if (!teams || teams.length === 0 || !teamId) return <p className="text-xl font-bold">Aún no tienes equipo.</p>;
  return (
    <form
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (!disabled && selected !== null) onSubmit({ teamId: selected });
      }}
    >
      <p className="text-xl font-bold">{activity.prompt}</p>
      <ul className="grid gap-3">
        {teams.map((t, i) => {
          const own = !allowOwnTeam && t.id === teamId;
          const color = teamColor(i);
          return (
            <li key={t.id}>
              <button
                type="button"
                disabled={disabled || own}
                aria-pressed={selected === t.id}
                onClick={() => setSelected(t.id)}
                style={{ backgroundColor: color.bg, color: color.fg }}
                className="flex min-h-14 w-full items-center justify-between gap-3 rounded-lg border-2 border-transparent px-4 py-3 text-left text-lg font-semibold focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-secondary disabled:opacity-60 aria-pressed:border-current aria-pressed:ring-4 aria-pressed:ring-white"
              >
                <span>
                  Equipo {i + 1} · {t.name}
                </span>
                {own && <span className="text-sm font-bold uppercase">Tu equipo</span>}
                {selected === t.id && <span aria-hidden="true">✓</span>}
              </button>
            </li>
          );
        })}
      </ul>
      <Button type="submit" size="lg" disabled={disabled || selected === null}>
        Enviar
      </Button>
    </form>
  );
}
