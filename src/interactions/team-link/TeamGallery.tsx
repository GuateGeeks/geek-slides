import type { ActivityResults, PublicActivity, Team } from "@geek-slides/shared";
import { QrCode } from "../../components/QrCode";
import { teamColor } from "../../lib/teamColors";

type Entry = Extract<ActivityResults, { type: "team-link" }>["entries"][number];

const RING = "focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-secondary";

function domainOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

/** Columnas del proyector: 2–4 equipos en una fila, 5–8 en dos filas de 4, más de 8 en tres filas. */
function stageColumns(n: number): number {
  if (n <= 4) return Math.max(n, 1);
  if (n <= 8) return 4;
  return Math.max(4, Math.ceil(n / 3));
}

/**
 * Hereda el color del contexto: sirve sobre fondo oscuro y claro. Sin `teams`, solo las entradas y el teamId como nombre.
 * Con `stage` (proyector): rejilla que llena el alto, un QR por entrega y ningún enlace.
 */
export function TeamGallery({ results, teams, stage = false }: { results: ActivityResults; activity: PublicActivity; teams?: Team[] | null; stage?: boolean }) {
  if (results.type !== "team-link") return null;
  const byTeam = new Map<string, Entry>(results.entries.map((e) => [e.teamId, e]));
  const cards =
    teams && teams.length > 0
      ? teams.map((t, i) => ({ id: t.id, name: t.name, label: `Equipo ${i + 1} · ${t.name}`, color: teamColor(i).bg, entry: byTeam.get(t.id) }))
      : results.entries.map((e, i) => ({ id: e.teamId, name: e.teamId, label: e.teamId, color: teamColor(i).bg, entry: e as Entry | undefined }));
  if (cards.length === 0) return <p>Sin entrega todavía</p>;

  if (stage) {
    return (
      <ul className="grid h-full min-h-0 auto-rows-fr gap-[0.8em]" style={{ gridTemplateColumns: `repeat(${stageColumns(cards.length)}, minmax(0, 1fr))` }}>
        {cards.map((c) => (
          <li key={c.id} className={`flex min-h-0 min-w-0 flex-col gap-[0.4em] rounded-[1em] border border-current/40 p-[0.8em] ${c.entry ? "" : "opacity-60"}`}>
            <p className="flex items-center gap-[0.5em] font-display text-[1.125em] font-bold leading-tight">
              <span aria-hidden="true" className="inline-block size-[0.9em] shrink-0 rounded-full border border-current" style={{ backgroundColor: c.color }} />
              <span className="min-w-0 break-words">{c.label}</span>
            </p>
            {c.entry ? (
              <>
                {c.entry.note && <p className="line-clamp-3 break-words text-[0.85em] leading-snug">{c.entry.note}</p>}
                <div className="flex min-h-0 flex-1 items-center justify-center">
                  <QrCode value={c.entry.url} label={`Código QR de la entrega de ${c.name}`} size={360} className="aspect-square h-full max-h-full w-auto max-w-full object-contain" />
                </div>
                <p className="truncate text-center text-[0.75em] opacity-80">{domainOf(c.entry.url)}</p>
              </>
            ) : (
              <p className="opacity-80">Sin entrega todavía</p>
            )}
          </li>
        ))}
      </ul>
    );
  }

  return (
    <ul className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,15em),1fr))] gap-[1em]">
      {cards.map((c) => (
        <li key={c.id} className="grid content-start gap-[0.5em] rounded-[1em] border border-current/40 p-[1em]">
          <p className="flex items-center gap-[0.5em] font-display text-[1.125em] font-bold">
            <span aria-hidden="true" className="inline-block size-[0.9em] shrink-0 rounded-full border border-current" style={{ backgroundColor: c.color }} />
            {c.label}
          </p>
          {c.entry ? (
            <>
              {c.entry.note && <p>{c.entry.note}</p>}
              <p className="break-all">{c.entry.url}</p>
              <a
                href={c.entry.url}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`Abrir la entrega de ${c.name} (se abre en otra pestaña)`}
                className={`inline-flex min-h-11 w-fit items-center justify-center rounded-lg border-2 border-current px-4 py-2 font-semibold ${RING}`}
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
