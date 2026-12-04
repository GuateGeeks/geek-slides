import type { ActivityResults, PublicActivity, Team } from "@geek-slides/shared";
import { buttonClasses } from "../../components/Button";
import { QrCode } from "../../components/QrCode";
import { teamColor, type TeamColor } from "../../lib/teamColors";

type Entry = Extract<ActivityResults, { type: "team-link" }>["entries"][number];

interface GalleryCard {
  id: string;
  name: string;
  label: string;
  /** Número del equipo; null si no se conocen los equipos (entonces no hay tecla). */
  number: number | null;
  color: TeamColor;
  entry: Entry | undefined;
}

// Tarjeta de entrega: `surface-2` con el borde de las piezas de resultados (0.08em, mínimo 2 px). No se pulsa: sin caída.
// A la izquierda lleva la franja del color de su equipo (`TeamStrip`): el relleno deja sitio con `pl-[1.5em]`.
const CARD = "relative overflow-hidden rounded-[1em] border-[length:max(0.08em,2px)] border-line bg-surface-2 pl-[1.5em]!";

/**
 * Franja del equipo (V-herramientas-18): borde izquierdo grueso en el relleno del equipo con el contorno `edge` de todo
 * relleno de equipo (spec 7.3). Decorativa: el equipo ya lo dicen su número y su nombre.
 */
function TeamStrip({ color }: { color: TeamColor }) {
  return (
    <span
      aria-hidden="true"
      data-team-strip=""
      className="absolute inset-y-0 left-0 w-[0.6em] border-r-2 border-edge"
      style={{ backgroundColor: color.bg }}
    />
  );
}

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
 * Cabecera de una tarjeta: tecla del número (decorativa: relleno del equipo, su tinta y contorno `edge`, spec 7.3)
 * y «Equipo N · Nombre» entero en su propio elemento.
 */
function CardTitle({ card }: { card: GalleryCard }) {
  return (
    <p className="flex items-center gap-[0.5em] font-display text-[1.125em] leading-tight font-bold font-stretch-[88%]">
      {card.number !== null ? (
        <span
          aria-hidden="true"
          data-team-key=""
          className="numerals grid size-[1.6em] shrink-0 place-items-center rounded-[0.4em] border-2 border-edge leading-none font-extrabold"
          style={{ backgroundColor: card.color.bg, color: card.color.fg }}
        >
          {card.number}
        </span>
      ) : null}
      <span className="min-w-0 break-words">{card.label}</span>
    </p>
  );
}

/**
 * Galería de entregas por equipo. Los colores salen de los tokens del contexto: sirve en el escenario y en las
 * herramientas claras. Sin `teams`, solo las entradas, con el teamId como nombre.
 * Con `stage` (proyector): rejilla que llena el alto, un QR por entrega (sobre su loseta blanca) y ningún enlace.
 * Un equipo sin entrega conserva su tarjeta, con «Sin entrega todavía» en `muted`: nunca se atenúa con opacidad.
 */
export function TeamGallery({ results, teams, stage = false }: { results: ActivityResults; activity: PublicActivity; teams?: Team[] | null; stage?: boolean }) {
  if (results.type !== "team-link") return null;
  const byTeam = new Map<string, Entry>(results.entries.map((e) => [e.teamId, e]));
  const cards: GalleryCard[] =
    teams && teams.length > 0
      ? teams.map((t, i) => ({ id: t.id, name: t.name, label: `Equipo ${i + 1} · ${t.name}`, number: i + 1, color: teamColor(i), entry: byTeam.get(t.id) }))
      : results.entries.map((e, i) => ({ id: e.teamId, name: e.teamId, label: e.teamId, number: null, color: teamColor(i), entry: e }));
  if (cards.length === 0) return <p className="font-semibold text-muted">Sin entrega todavía</p>;

  if (stage) {
    return (
      <ul className="grid h-full min-h-0 auto-rows-fr gap-[0.8em]" style={{ gridTemplateColumns: `repeat(${stageColumns(cards.length)}, minmax(0, 1fr))` }}>
        {cards.map((c) => (
          <li key={c.id} className={`flex min-h-0 min-w-0 flex-col gap-[0.4em] p-[0.8em] ${CARD}`}>
            <TeamStrip color={c.color} />
            <CardTitle card={c} />
            {c.entry ? (
              <>
                {c.entry.note && <p className="line-clamp-3 text-[0.85em] leading-snug break-words">{c.entry.note}</p>}
                <div className="flex min-h-0 flex-1 items-center justify-center">
                  <QrCode value={c.entry.url} label={`Código QR de la entrega de ${c.name}`} size={360} className="aspect-square h-full max-h-full w-auto max-w-full object-contain" />
                </div>
                <p className="truncate text-center text-[0.85em] font-semibold text-muted">{domainOf(c.entry.url)}</p>
              </>
            ) : (
              <p className="grid flex-1 place-items-center text-center font-semibold text-muted">Sin entrega todavía</p>
            )}
          </li>
        ))}
      </ul>
    );
  }

  return (
    <ul className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,15em),1fr))] gap-[1em]">
      {cards.map((c) => (
        <li key={c.id} className={`grid grid-cols-[minmax(0,1fr)] content-start gap-[0.5em] p-[1em] ${CARD}`}>
          <TeamStrip color={c.color} />
          <CardTitle card={c} />
          {c.entry ? (
            <>
              {c.entry.note && <p className="break-words">{c.entry.note}</p>}
              <p className="break-all">{c.entry.url}</p>
              {/* Tecla quieta: abre la entrega en otra pestaña (lo dice su nombre accesible). */}
              <a
                href={c.entry.url}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`Abrir la entrega de ${c.name} (se abre en otra pestaña)`}
                className={`${buttonClasses("ghost", "md")} w-fit`}
              >
                Abrir
              </a>
            </>
          ) : (
            <p className="font-semibold text-muted">Sin entrega todavía</p>
          )}
        </li>
      ))}
    </ul>
  );
}
