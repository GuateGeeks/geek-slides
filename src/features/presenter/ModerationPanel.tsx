import { useRef, useState } from "react";
import { isHttpsUrl, type PublicState, type ResponseRecord, type Team } from "@geek-slides/shared";
import { Button, buttonClasses } from "../../components/Button";
import { ErrorBanner } from "../../components/ErrorBanner";
import { callFunction } from "../../lib/callFunction";
import { AppError } from "../../lib/errors";
import { teamColor } from "../../lib/teamColors";
import { groupTexts, type TextRecord } from "./textGroups";

type Decision = "approve" | "hide";
/** «Abrir»: un enlace con aspecto de tecla quieta, igual que las decisiones que lo acompañan. */
const LINK_CLASS = buttonClasses("ghost");

/**
 * Moderación de respuestas con texto (tipos moderados): las decisiones se aplican en el servidor y la lista se actualiza con el snapshot en vivo.
 * Con `teams`, cada fila muestra el equipo que respondió. Una URL https se puede abrir en otra pestaña.
 */
export function ModerationPanel({
  sessionId,
  records,
  onApplied,
  teams = null,
}: {
  sessionId: string;
  records: ResponseRecord[];
  onApplied: (publicState: PublicState | null) => void;
  teams?: Team[] | null;
}) {
  // La ref evita dos envíos del mismo texto antes de que el estado se renderice; el estado deshabilita los botones.
  const inFlight = useRef(new Set<string>());
  const [busy, setBusy] = useState<ReadonlySet<string>>(new Set());
  const [failure, setFailure] = useState<string | null>(null);

  async function decide(responseId: string, decision: Decision) {
    if (inFlight.current.has(responseId)) return;
    inFlight.current.add(responseId);
    setBusy(new Set(inFlight.current));
    setFailure(null);
    try {
      const res = await callFunction<object, { publicState: PublicState | null }>("moderateResponse", { sessionId, responseId, decision });
      onApplied(res?.publicState ?? null);
    } catch (err) {
      setFailure((err instanceof AppError ? err : new AppError("UNAVAILABLE")).message);
    } finally {
      inFlight.current.delete(responseId);
      setBusy(new Set(inFlight.current));
    }
  }

  const { pending, approved, hidden } = groupTexts(records);

  const teamOf = (teamId: string | null) => {
    if (!teams || !teamId) return null;
    const i = teams.findIndex((t) => t.id === teamId);
    return i < 0 ? null : { label: `Equipo ${i + 1} · ${teams[i]!.name}`, color: teamColor(i).bg };
  };

  const list = (rows: TextRecord[], actions: { label: string; decision: Decision }[]) => (
    <ul className="grid gap-2">
      {rows.map((row) => {
        const team = teamOf(row.teamId);
        return (
          <li key={row.id} className="flex flex-wrap items-start gap-x-3 gap-y-2 rounded-key border-(length:--stroke-quiet) border-line bg-surface p-3">
            <div className="grid min-w-0 flex-1 basis-56 gap-1">
              {team && (
                <p className="flex items-center gap-2 text-sm font-semibold text-muted">
                  {/* Sobre blanco el relleno del equipo no llega a 3:1: el límite lo da el contorno de 2 px en edge (spec 7.3). */}
                  <span aria-hidden="true" className="inline-block size-4 shrink-0 rounded-full border-2 border-edge" style={{ backgroundColor: team.color }} />
                  {team.label}
                </p>
              )}
              <p id={`mod-text-${row.id}`} className="whitespace-pre-wrap break-words">{row.text}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              {row.url !== null && isHttpsUrl(row.url) && (
                <a href={row.url} target="_blank" rel="noopener noreferrer" aria-describedby={`mod-text-${row.id}`} className={LINK_CLASS}>
                  Abrir
                </a>
              )}
              {actions.map((a) => (
                <Button key={a.decision} variant="ghost" disabled={busy.has(row.id)} onClick={() => void decide(row.id, a.decision)}>
                  {a.label}
                </Button>
              ))}
            </div>
          </li>
        );
      })}
    </ul>
  );

  return (
    <div className="grid gap-4">
      <ErrorBanner message={failure} />
      <section aria-labelledby="mod-pending" className="grid gap-2">
        <h3 id="mod-pending" className="numerals font-bold">{`Pendientes (${pending.length})`}</h3>
        {list(pending, [{ label: "Aprobar", decision: "approve" }, { label: "Ocultar", decision: "hide" }])}
      </section>
      <section aria-labelledby="mod-approved" className="grid gap-2">
        <h3 id="mod-approved" className="numerals font-bold">{`Aprobados (${approved.length})`}</h3>
        {list(approved, [{ label: "Ocultar", decision: "hide" }])}
      </section>
      <details>
        <summary className="numerals min-h-11 cursor-pointer rounded-lg py-2 font-bold focus-visible:focus-ring">{`Ocultos (${hidden.length})`}</summary>
        <div className="mt-2">{list(hidden, [{ label: "Aprobar", decision: "approve" }])}</div>
      </details>
    </div>
  );
}
