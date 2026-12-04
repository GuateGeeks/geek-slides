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

// Tarjeta de entrega: `surface-2`, abierta por la banda llena del color de su equipo (V-herramientas-18, 2.ª ronda: la
// franja lateral seguía leyéndose lila). Como el relleno del equipo toca el borde de la tarjeta, el contorno es `edge`
// (spec 7.3: un relleno de equipo sobre fondo claro lleva contorno `edge`); grosor de las piezas de resultados (0.08em,
// mínimo 2 px). No se pulsa: sin caída. El recorte deja la banda dentro de las esquinas redondeadas.
const CARD = "overflow-hidden rounded-[1em] border-[length:max(0.08em,2px)] border-edge bg-surface-2";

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
 * Cabecera de una tarjeta: una banda llena con el relleno del equipo y su tinta (AA en los ocho, spec 7.3), con un
 * filo `edge` debajo. Dentro, la tecla del número (decorativa) invertida, como la opción elegida (spec 7.6): cuadro de
 * tinta con la cifra en el color del equipo, el mismo par de colores que la banda. «Equipo N · Nombre» va entero en su
 * propio elemento.
 */
function CardTitle({ card, stage }: { card: GalleryCard; stage: boolean }) {
  return (
    <p
      data-team-band=""
      className={`flex items-center gap-[0.5em] border-b-2 border-edge font-display text-[1.125em] leading-tight font-bold font-stretch-[88%] ${
        stage ? "px-[0.7em] py-[0.5em]" : "px-[0.9em] py-[0.6em]"
      }`}
      style={{ backgroundColor: card.color.bg, color: card.color.fg }}
    >
      {card.number !== null ? (
        <span
          aria-hidden="true"
          data-team-key=""
          className="numerals grid size-[1.6em] shrink-0 place-items-center rounded-[0.4em] border-2 border-edge bg-ink leading-none font-extrabold"
          style={{ color: card.color.bg }}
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
          <li key={c.id} className={`flex min-h-0 min-w-0 flex-col ${CARD}`}>
            <CardTitle card={c} stage />
            <div className="flex min-h-0 flex-1 flex-col gap-[0.4em] p-[0.8em]">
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
            </div>
          </li>
        ))}
      </ul>
    );
  }

  return (
    <ul className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,15em),1fr))] gap-[1em]">
      {cards.map((c) => (
        <li key={c.id} className={`grid grid-cols-[minmax(0,1fr)] content-start ${CARD}`}>
          <CardTitle card={c} stage={false} />
          <div className="grid grid-cols-[minmax(0,1fr)] content-start gap-[0.5em] p-[1em]">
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
          </div>
        </li>
      ))}
    </ul>
  );
}
