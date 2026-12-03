import { useEffect, useRef, useState, type ReactNode } from "react";
import { useParams } from "react-router";
import { aggregate, type ActivityResults, type PublicState } from "@geek-slides/shared";
import { Button } from "../../components/Button";
import { Countdown } from "../../components/Countdown";
import { ErrorBanner } from "../../components/ErrorBanner";
import { AppError } from "../../lib/errors";
import { joinUrl } from "../../lib/publicUrl";
import { useResponses } from "../presenter/useResponses";
import { usePublicState } from "../sessions/usePublicState";
import { useSessionDoc } from "../sessions/useSessionDoc";
import { useVersion } from "../sessions/useVersion";
import { ClockChip } from "./ClockChip";
import { JoinBar } from "./JoinBar";
import { Lobby } from "./Lobby";
import { ResultsPanel, ScoreboardPanel } from "./ResultsPanel";
import { RevealDeck } from "./RevealDeck";
import "./projector.css";

const TEAMS_BANNER_MS = 20_000;

/**
 * Franja «Equipos formados» durante 20 s cuando `teams` pasa de null a lista con la página abierta.
 * Al cargar con los equipos ya formados no aparece.
 */
function useTeamsBanner(state: PublicState | null): boolean {
  const formed = state ? (state.teams ?? null) !== null : undefined;
  const previous = useRef<boolean | undefined>(undefined);
  const [formedAt, setFormedAt] = useState<number | null>(null);
  useEffect(() => {
    if (formed === undefined) return;
    if (previous.current === false && formed) setFormedAt(Date.now());
    if (!formed) setFormedAt(null);
    previous.current = formed;
  }, [formed]);
  useEffect(() => {
    if (formedAt === null) return;
    const id = setTimeout(() => setFormedAt(null), Math.max(0, formedAt + TEAMS_BANNER_MS - Date.now()));
    return () => clearTimeout(id);
  }, [formedAt]);
  return formedAt !== null;
}

export function ProjectorPage() {
  const { sessionId = "" } = useParams();
  const { state, error, retry } = usePublicState(sessionId);
  const { session, loaded: sessionLoaded, error: sessionError, retry: retrySession } = useSessionDoc(sessionId);
  const { version, error: versionError, retry: retryVersion } = useVersion(session?.presentationId, session?.versionId);
  const live = !!state && state.resultsVisible && state.liveResults;
  // Se escucha la actividad actual siempre (para «N respuestas»); el agregado local solo se usa en vivo.
  const { records, loaded, error: responsesError, retry: retryResponses } = useResponses(sessionId, state?.activityId ?? null);
  const teamsBanner = useTeamsBanner(state);

  const failures: { error: AppError; retry: () => void }[] = [];
  // Sin resultados en vivo, las respuestas solo alimentan el contador: si fallan, se oculta el contador y el slide sigue.
  const fatalResponsesError = live ? responsesError : null;
  for (const [e, r] of [[error, retry], [sessionError, retrySession], [versionError, retryVersion], [fatalResponsesError, retryResponses]] as const) {
    if (e) failures.push({ error: e as AppError, retry: r });
  }
  if (error?.code === "SESSION_ENDED" || (sessionLoaded && !session && !sessionError)) {
    return <Screen><p role="status" className="font-display text-5xl font-bold">La sesión ya no existe</p></Screen>;
  }
  if (failures.some((f) => f.error.code === "FORBIDDEN")) {
    return <Screen><p className="max-w-[24ch] font-display text-5xl font-bold text-balance">Abre el proyector con la cuenta del presentador</p></Screen>;
  }
  if (failures.length > 0) {
    return (
      <Screen>
        <div className="grid max-w-xl gap-4 text-xl">
          <ErrorBanner message={failures[0]?.error.message} />
          <Button size="lg" onClick={() => failures.forEach((f) => f.retry())}>Reintentar</Button>
        </div>
      </Screen>
    );
  }
  if (!state) return <Screen><p role="status" className="text-3xl text-muted">Conectando…</p></Screen>;
  if (state.status === "ended") {
    return (
      <Screen>
        <div className="grid gap-6">
          <h1 className="font-display text-[clamp(5rem,14vw,14rem)] font-extrabold leading-none tracking-[-0.04em]">Gracias</h1>
          {version?.title ? <p className="text-[clamp(1.5rem,2.4vw,2.75rem)] text-muted">{version.title}</p> : null}
        </div>
      </Screen>
    );
  }

  const url = session ? joinUrl(session.joinCode) : "";
  // Un estado público anterior a esta entrega no trae estos campos.
  const timer = state.timer ?? null;
  const activityEndsAtMs = state.activityEndsAtMs ?? null;
  const teams = state.teams ?? null;
  const scoreboard = state.scoreboard ?? null;

  if (state.status === "lobby") {
    return (
      <div className="projector-bg theme-dark fixed inset-0 text-fg">
        {session ? (
          <Lobby sessionId={sessionId} title={version?.title ?? "Sala de espera"} url={url} code={session.joinCode} timer={timer} />
        ) : (
          <p role="status" className="grid h-full place-items-center text-3xl text-muted">Conectando…</p>
        )}
      </div>
    );
  }

  const slides = version?.slides ?? [];
  const current = state.currentSlideId ? slides.find((s) => s.id === state.currentSlideId) : undefined;
  const interaction = current?.interaction ?? null;

  let results: ActivityResults | null = null;
  if (state.resultsVisible && state.activity) {
    if (!live || !loaded) {
      // En vivo, hasta que llegue el primer snapshot de respuestas se muestra la instantánea publicada (evita parpadear «Sin respuestas todavía»).
      results = state.results;
    } else if (interaction) {
      const local = aggregate(interaction, records, { teams: teams ?? undefined });
      // La serie «antes» de una escala solo viene en la instantánea publicada.
      const snapshot = state.results;
      results = local.type === "scale" && snapshot?.type === "scale" && snapshot.baseline ? { ...local, baseline: snapshot.baseline } : local;
    }
  }

  const clock = timer ? (
    <Countdown endsAtMs={timer.endsAtMs} totalSec={timer.totalSec} size="lg" />
  ) : activityEndsAtMs !== null ? (
    <Countdown endsAtMs={activityEndsAtMs} size="lg" />
  ) : null;

  let panel: ReactNode = null;
  if (scoreboard) {
    panel = <ScoreboardPanel title={state.slide?.title ?? current?.title ?? "Tabla de puntos"} scoreboard={scoreboard} teams={teams} clock={clock} />;
  } else if (results && state.activity) {
    panel = <ResultsPanel activity={state.activity} results={results} teams={teams} clock={clock} />;
  }

  return (
    <div className="projector-bg theme-dark fixed inset-0 flex flex-col text-fg">
      <h1 className="sr-only">{version?.title ?? "Proyector"}</h1>
      {teamsBanner ? (
        <p role="status" className="bg-accent px-8 py-4 text-center font-display text-4xl font-bold text-ink">
          Equipos formados: mira tu teléfono
        </p>
      ) : null}
      <div className="relative flex min-h-0 flex-1">
        <div className="relative min-w-0 flex-1 px-[2vw]">{version && <RevealDeck slides={slides} h={state.horizontalIndex} v={state.verticalIndex} />}</div>
        {panel}
        {clock && !panel ? <ClockChip className="absolute right-6 top-6 z-20">{clock}</ClockChip> : null}
      </div>
      {session ? <JoinBar url={url} code={session.joinCode} responses={state.activityId && state.activityPhase === "open" && !responsesError ? records.length : null} /> : null}
    </div>
  );
}

function Screen({ children }: { children: ReactNode }) {
  return <div className="projector-bg theme-dark fixed inset-0 grid place-items-center p-8 text-center text-fg">{children}</div>;
}
