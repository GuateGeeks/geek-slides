import { useEffect, useRef, useState } from "react";
import type { PublicState, Team } from "@geek-slides/shared";
import { Button } from "../../components/Button";
import { ErrorBanner } from "../../components/ErrorBanner";
import { callFunction } from "../../lib/callFunction";
import { AppError } from "../../lib/errors";
import { teamColor } from "../../lib/teamColors";

type FormTeamsResult = { revision: number; publicState: PublicState; teamSizes: Record<string, number> };

/**
 * Formar (o volver a repartir) los equipos de la presentación. Los tamaños salen del documento de sesión;
 * mientras llega su snapshot se muestran los que devolvió `formTeams`.
 *
 * Sus teclas son quietas: la tarjeta sale en el lateral durante toda la charla (el mazo trae equipos) y la única tecla
 * primaria del panel es la acción siguiente («Iniciar», «Siguiente», cerrar o publicar).
 */
export function TeamsCard({
  sessionId,
  expectedRevision,
  teams,
  teamSizes,
  teamsFormed,
  disabled,
  onBusyChange,
  onApplied,
}: {
  sessionId: string;
  expectedRevision: number;
  teams: Team[];
  teamSizes: Record<string, number>;
  teamsFormed: boolean;
  disabled: boolean;
  onBusyChange: (busy: boolean) => void;
  onApplied: (publicState: PublicState) => void;
}) {
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [returned, setReturned] = useState<Record<string, number> | null>(null);

  // Cuando el documento de sesión trae tamaños nuevos, mandan ellos (incluye a quien entra después).
  const docKey = JSON.stringify(teamSizes);
  useEffect(() => {
    setReturned(null);
  }, [docKey]);

  async function form(reshuffle: boolean) {
    if (inFlight.current || disabled) return;
    if (reshuffle && !window.confirm("Se cambiarán los equipos de todos. ¿Continuar?")) return;
    inFlight.current = true;
    setBusy(true);
    onBusyChange(true);
    setFailure(null);
    try {
      const res = await callFunction<object, FormTeamsResult>("formTeams", { sessionId, expectedRevision, ...(reshuffle ? { reshuffle: true } : {}) });
      if (res?.teamSizes) setReturned(res.teamSizes);
      if (res?.publicState) onApplied(res.publicState);
    } catch (err) {
      setFailure((err instanceof AppError ? err : new AppError("UNAVAILABLE")).message);
    } finally {
      inFlight.current = false;
      setBusy(false);
      onBusyChange(false);
    }
  }

  const formed = teamsFormed || returned !== null;
  const sizes = returned ?? teamSizes;
  const off = disabled || busy;

  return (
    <div className="grid gap-3">
      <ErrorBanner message={failure} />
      {formed ? (
        <>
          <ul className="grid gap-1">
            {teams.map((t, i) => (
              <li key={t.id} className="flex items-center gap-2 py-1">
                {/* Sobre blanco el relleno del equipo no llega a 3:1: el límite lo da el contorno de 2 px en edge (spec 7.3). */}
                <span aria-hidden="true" className="inline-block size-4 shrink-0 rounded-full border-2 border-edge" style={{ backgroundColor: teamColor(i).bg }} />
                <span className="min-w-0 flex-1 break-words">Equipo {i + 1} · {t.name}:</span>{" "}
                <span className="numerals text-lg font-bold">{sizes[t.id] ?? 0}</span>
              </li>
            ))}
          </ul>
          {/* Sin reshuffle solo reparte a quienes aún no tienen equipo (p. ej. si `joinSession` no alcanzó a asignar): no mueve a nadie. */}
          <div className="flex flex-wrap gap-2">
            <Button variant="ghost" disabled={off} onClick={() => void form(false)}>
              Asignar a quienes no tienen equipo
            </Button>
            <Button variant="ghost" disabled={off} onClick={() => void form(true)}>
              Volver a repartir
            </Button>
          </div>
        </>
      ) : (
        <>
          <p className="text-muted">
            Se repartirá al azar a todas las personas unidas en {teams.length} equipos. Quien entre después irá al equipo más pequeño.
          </p>
          <Button variant="ghost" disabled={off} onClick={() => void form(false)} className="justify-self-start">
            Formar equipos
          </Button>
        </>
      )}
    </div>
  );
}
