import { useEffect, useRef, useState } from "react";
import { Navigate, useParams } from "react-router";
import type { PublicState, ResponseValue } from "@geek-slides/shared";
import { Button } from "../../components/Button";
import { ErrorBanner } from "../../components/ErrorBanner";
import { callFunction } from "../../lib/callFunction";
import { AppError } from "../../lib/errors";
import { getInteractionUi } from "../../interactions/registry";
import { useAuthUser } from "../auth/useAuthUser";
import { usePublicState, type Connection } from "../sessions/usePublicState";
import { newRequestId } from "../../lib/requestId";
import { startPresence } from "./presence";
import { useOwnMember } from "./useOwnMember";
import { useOwnResponse } from "./useOwnResponse";

export function ParticipantPage() {
  const { sessionId = "" } = useParams();
  const { user } = useAuthUser();
  const uid = user?.uid ?? null;
  const { state, connection, error, retry } = usePublicState(sessionId);
  const activityId = state?.activityId ?? null;
  const own = useOwnResponse(sessionId, activityId, uid);
  const { teamId } = useOwnMember(sessionId, uid);

  useEffect(() => (uid ? startPresence(sessionId, uid) : undefined), [sessionId, uid]);

  if (error?.code === "FORBIDDEN") return <Navigate to="/join" replace />;

  if (error?.code === "SESSION_ENDED") return <p role="status" className="text-xl font-bold">La sesión ya no existe</p>;

  return (
    <section className="grid gap-4" aria-live="polite">
      {connection === "offline" && (
        <p role="status" className="rounded-lg border border-amber-700 bg-amber-50 p-3 text-amber-900">
          <span aria-hidden="true">⟳ </span>Reconectando…
        </p>
      )}
      {error && (
        <>
          <ErrorBanner message={error.message} />
          <Button onClick={retry}>Reintentar</Button>
        </>
      )}
      {!state ? (
        connection !== "offline" && <p role="status">Conectando…</p>
      ) : (
        <StateView key={state.activityId ?? "none"} state={state} sessionId={sessionId} connection={connection} answered={own !== null} own={own} teamId={teamId} />
      )}
    </section>
  );
}

function StateView({ state, sessionId, connection, answered, own, teamId }: { state: PublicState; sessionId: string; connection: Connection; answered: boolean; own: ResponseValue | null; teamId: string | null }) {
  const [pending, setPending] = useState(false);
  const [sent, setSent] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  // Mismo requestId al reintentar el mismo valor tras un fallo; uno nuevo si el valor cambia.
  const attemptRef = useRef<{ key: string; requestId: string } | null>(null);

  if (state.status === "ended") return <p className="text-xl font-bold">La sesión terminó. ¡Gracias por participar!</p>;
  if (state.status === "lobby") return <p className="text-xl font-bold">Esperando a que empiece la presentación</p>;
  const activity = state.activity;
  if (!activity || !state.activityId) return <p className="text-xl font-bold">Mira la pantalla principal</p>;

  const ui = getInteractionUi(activity.type);
  if (!ui?.MobileInput) return <p className="text-xl font-bold">Este tipo de actividad estará disponible pronto</p>;
  const { MobileInput, Results } = ui;

  const done = sent || answered;
  async function submit(value: ResponseValue) {
    if (pending) return;
    setPending(true);
    setFailure(null);
    try {
      const key = JSON.stringify(value);
      if (attemptRef.current?.key !== key) attemptRef.current = { key, requestId: newRequestId() };
      await callFunction(
        "submitResponse",
        { sessionId, expectedActivityId: state.activityId, value },
        { requestId: attemptRef.current.requestId },
      );
      attemptRef.current = null;
      setSent(true);
    } catch (err) {
      const e = err instanceof AppError ? err : new AppError("UNAVAILABLE");
      setFailure(e.message);
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="grid gap-4">
      {state.activityPhase === "open" ? (
        <>
          <MobileInput
            activity={activity}
            disabled={pending || connection !== "live" || (done && !activity.allowUpdate)}
            onSubmit={(v) => void submit(v)}
            teams={state.teams}
            teamId={teamId}
          />
          <ErrorBanner message={failure} />
          {sent ? <p role="status" className="font-semibold">Respuesta recibida</p> : answered && <p role="status" className="font-semibold">Ya respondiste</p>}
        </>
      ) : (
        <>
          <h1 className="text-xl font-bold">{activity.prompt}</h1>
          {state.activityPhase === "closed" && <p className="font-semibold">La actividad se cerró</p>}
        </>
      )}
      {state.results && Results && <Results results={state.results} activity={activity} own={own} teams={state.teams} />}
    </div>
  );
}
