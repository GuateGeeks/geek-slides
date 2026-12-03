import type { ActivityResults, PublicActivity, Team } from "@geek-slides/shared";
import { teamColor } from "../../lib/teamColors";

type Entry = Extract<ActivityResults, { type: "team-link" }>["entries"][number];

const LINK = "break-all underline underline-offset-2 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-secondary";

/** Hereda el color del contexto: sirve sobre fondo oscuro y claro. Sin `teams`, solo las entradas y el teamId como nombre. */
export function TeamGallery({ results, teams }: { results: ActivityResults; activity: PublicActivity; teams?: Team[] | null }) {
  if (results.type !== "team-link") return null;
  const byTeam = new Map<string, Entry>(results.entries.map((e) => [e.teamId, e]));
  const cards =
    teams && teams.length > 0
      ? teams.map((t, i) => ({ id: t.id, name: t.name, label: `Equipo ${i + 1} · ${t.name}`, color: teamColor(i).bg, entry: byTeam.get(t.id) }))
      : results.entries.map((e, i) => ({ id: e.teamId, name: e.teamId, label: e.teamId, color: teamColor(i).bg, entry: e as Entry | undefined }));
  if (cards.length === 0) return <p>Sin entrega todavía</p>;
  return (
    <ul className="grid gap-4 sm:grid-cols-2">
      {cards.map((c) => (
        <li key={c.id} className="grid content-start gap-2 rounded-2xl border border-current/40 p-4">
          <p className="flex items-center gap-2 font-display text-lg font-bold">
            <span aria-hidden="true" className="inline-block size-4 shrink-0 rounded-full border border-current" style={{ backgroundColor: c.color }} />
            {c.label}
          </p>
          {c.entry ? (
            <>
              {c.entry.note && <p>{c.entry.note}</p>}
              <a href={c.entry.url} target="_blank" rel="noopener noreferrer" className={LINK}>
                {c.entry.url}
              </a>
              <a
                href={c.entry.url}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`Abrir la entrega de ${c.name} (se abre en otra pestaña)`}
                className="inline-flex min-h-11 w-fit items-center justify-center rounded-lg border-2 border-current px-4 py-2 font-semibold focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-secondary"
              >
                Abrir
              </a>
            </>
          ) : (
            <p className="opacity-80">Sin entrega todavía</p>
          )}
        </li>
      ))}
    </ul>
  );
}
