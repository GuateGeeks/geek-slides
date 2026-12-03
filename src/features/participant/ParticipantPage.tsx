import { useEffect, useRef, useState } from "react";
import { Navigate, useParams } from "react-router";
import { isHttpsUrl, type PublicState, type ResponseValue, type Team } from "@geek-slides/shared";
import { Button } from "../../components/Button";
import { Card } from "../../components/Card";
import { Countdown } from "../../components/Countdown";
import { RoomClock } from "../../components/RoomClock";
import { ErrorBanner } from "../../components/ErrorBanner";
import { callFunction } from "../../lib/callFunction";
import { AppError } from "../../lib/errors";
import { getInteractionUi } from "../../interactions/registry";
import { useAuthUser } from "../auth/useAuthUser";
import { usePublicState, type Connection } from "../sessions/usePublicState";
import { newRequestId } from "../../lib/requestId";
import { startPresence } from "./presence";
import { SlideCard } from "./SlideCard";
import { TeamBadge } from "./TeamBadge";
import { useOwnMember } from "./useOwnMember";
import { useOwnResponse } from "./useOwnResponse";

export function ParticipantPage() {
  const { sessionId = "" } = useParams();
  const { user } = useAuthUser();
  const uid = user?.uid ?? null;
  const { state, connection, error, retry } = usePublicState(sessionId);
  const activityId = state?.activityId ?? null;
  const own = useOwnResponse(sessionId, activityId, uid);
  const { teamId, alias } = useOwnMember(sessionId, uid);
  // «Tu misión» se abre la primera vez; si la persona la cierra, sigue cerrada al cambiar de slide o actividad.
  const [missionOpen, setMissionOpen] = useState(true);

  useEffect(() => (uid ? startPresence(sessionId, uid) : undefined), [sessionId, uid]);

  if (error?.code === "FORBIDDEN") return <Navigate to="/join" replace />;

  if (error?.code === "SESSION_ENDED") return <p role="status" className="font-display text-2xl font-bold">La sesión ya no existe</p>;

  return (
    <section className="grid gap-4" aria-live="polite">
      {connection === "offline" && (
        <p role="status" className="flex items-center gap-2 rounded-lg border border-accent bg-accent/15 px-4 py-3 font-semibold text-fg">
          <span aria-hidden="true" className="text-accent">⟳</span>Reconectando…
        </p>
      )}
      {error && (
        <>
          <ErrorBanner message={error.message} />
          <Button onClick={retry}>Reintentar</Button>
        </>
      )}
      {!state ? (
        connection !== "offline" && <p role="status" className="text-muted">Conectando…</p>
      ) : state.status === "ended" ? (
        <Card className="grid gap-2">
          <p className="font-display text-2xl font-bold text-balance">La sesión terminó. ¡Gracias por participar!</p>
        </Card>
      ) : state.status === "lobby" ? (
        <WaitingRoom alias={alias} timer={state.timer ?? null} />
      ) : (
        <LiveView
          state={state}
          sessionId={sessionId}
          connection={connection}
          own={own}
          teamId={teamId}
          missionOpen={missionOpen}
          onMissionToggle={setMissionOpen}
        />
      )}
    </section>
  );
}

function WaitingRoom({ alias, timer }: { alias: string | null; timer: PublicState["timer"] }) {
  return (
    <div className="grid gap-6 pt-4">
      <div className="grid gap-3">
        <h1 className="font-display text-4xl leading-none font-extrabold">¡Ya estás dentro!</h1>
        {alias ? (
          <p className="text-lg">
            Entraste como <strong className="font-bold break-words text-primary">{alias}</strong>
          </p>
        ) : null}
      </div>
      <p className="flex items-center gap-3 text-lg text-muted">
        <span aria-hidden="true" className="size-3 shrink-0 rounded-full bg-primary motion-safe:animate-pulse" />
        Esperando a que empiece la presentación
      </p>
      {timer ? (
        <div aria-live="off">
          <Card className="grid justify-items-center">
            <Countdown endsAtMs={timer.endsAtMs} totalSec={timer.totalSec} size="lg" label="Empezamos en" />
          </Card>
        </div>
      ) : null}
    </div>
  );
}

function LiveView({
  state,
  sessionId,
  connection,
  own,
  teamId,
  missionOpen,
  onMissionToggle,
}: {
  state: PublicState;
  sessionId: string;
  connection: Connection;
  own: ResponseValue | null;
  teamId: string | null;
  missionOpen: boolean;
  onMissionToggle(open: boolean): void;
}) {
  // Un estado público anterior a esta entrega no trae estos campos.
  const slide = state.slide ?? null;
  const teams = state.teams ?? null;
  const timer = state.timer ?? null;
  const activityEndsAtMs = state.activityEndsAtMs ?? null;
  const hasClock = timer !== null || activityEndsAtMs !== null;
  const team = teams && teamId ? teams.find((t) => t.id === teamId) : undefined;
  const hasActivity = Boolean(state.activity && state.activityId);
  // Un `phone` sin texto ni enlaces https no muestra nada: cuenta como slide sin `phone`.
  const phone = slide?.phone ?? null;
  const hasPhone = phone !== null && ((phone.body ?? "").trim() !== "" || (phone.links ?? []).some((l) => isHttpsUrl(l.url)));
  const hint = !hasActivity && !hasPhone;
  return (
    <>
      {team || hasClock ? (
        // El cronómetro cambia cada segundo: fuera de la región viva de la página.
        <header aria-live="off" className="sticky top-0 z-10 -mx-4 flex min-h-14 items-center justify-between gap-3 border-b border-line bg-ink/95 px-4 py-2 backdrop-blur">
          <TeamBadge teams={teams} teamId={teamId} />
          {hasClock ? (
            <div className="ml-auto shrink-0">
              <RoomClock timer={timer} activityEndsAtMs={activityEndsAtMs} size="sm" />
            </div>
          ) : null}
        </header>
      ) : null}
      {slide ? (
        <SlideCard slide={slide} hint={hint} />
      ) : hint ? (
        <p className="font-display text-2xl font-bold">Mira la pantalla principal</p>
      ) : null}
      {hasActivity ? (
        <ActivityView key={state.activityId} state={state} sessionId={sessionId} connection={connection} own={own} teamId={teamId} />
      ) : null}
      {team ? <MissionCard team={team} open={missionOpen} onToggle={onMissionToggle} /> : null}
    </>
  );
}

function MissionCard({ team, open, onToggle }: { team: Team; open: boolean; onToggle(open: boolean): void }) {
  return (
    <details
      open={open}
      onToggle={(e) => onToggle(e.currentTarget.open)}
      className="group rounded-2xl border border-line bg-surface"
    >
      <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 rounded-2xl px-5 py-3 font-display text-lg font-bold focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-secondary [&::-webkit-details-marker]:hidden">
        <span className="flex items-center gap-2">
          <span aria-hidden="true" className="size-2.5 rounded-full bg-accent" />
          Tu misión
        </span>
        <span aria-hidden="true" className="text-accent motion-safe:transition-transform group-open:rotate-180">
          ▾
        </span>
      </summary>
      <p className="px-5 pb-5 text-[1.0625rem] leading-relaxed break-words whitespace-pre-line">{team.mission}</p>
    </details>
  );
}

function Confirmation({ children }: { children: string }) {
  return (
    <p role="status" className="flex items-center gap-3 rounded-lg border border-primary/60 bg-primary/10 px-4 py-3 text-lg font-semibold text-fg">
      <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-full bg-primary font-bold text-ink">
        ✓
      </span>
      <span>{children}</span>
    </p>
  );
}

function ActivityView({ state, sessionId, connection, own, teamId }: { state: PublicState; sessionId: string; connection: Connection; own: ResponseValue | null; teamId: string | null }) {
  const [pending, setPending] = useState(false);
  const [sent, setSent] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  // Mismo requestId al reintentar el mismo valor tras un fallo; uno nuevo si el valor cambia.
  const attemptRef = useRef<{ key: string; requestId: string } | null>(null);

  const activity = state.activity;
  if (!activity || !state.activityId) return null;
  const ui = getInteractionUi(activity.type);
  if (!ui?.MobileInput) return <p className="text-xl font-bold">Este tipo de actividad estará disponible pronto</p>;
  const { MobileInput, Results } = ui;
  const teams = state.teams ?? null;

  const answered = own !== null;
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
    <Card className="grid gap-4">
      {state.activityPhase === "open" ? (
        <>
          <MobileInput
            activity={activity}
            disabled={pending || connection !== "live" || (done && !activity.allowUpdate)}
            onSubmit={(v) => void submit(v)}
            teams={teams}
            teamId={teamId}
          />
          <ErrorBanner message={failure} />
          {pending ? (
            <p role="status" className="text-muted">
              Enviando…
            </p>
          ) : sent ? (
            <Confirmation>Respuesta recibida</Confirmation>
          ) : answered ? (
            <Confirmation>Ya respondiste</Confirmation>
          ) : null}
        </>
      ) : (
        <>
          <h2 className="text-xl font-bold">{activity.prompt}</h2>
          {state.activityPhase === "closed" && <p className="font-semibold text-muted">La actividad se cerró</p>}
        </>
      )}
      {state.results && Results && <Results results={state.results} activity={activity} own={own} teams={teams} />}
    </Card>
  );
}
