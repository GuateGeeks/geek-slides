import { useParams } from "react-router";
import { aggregate, type ActivityResults } from "@geek-slides/shared";
import { Button } from "../../components/Button";
import { ErrorBanner } from "../../components/ErrorBanner";
import { QrCode } from "../../components/QrCode";
import { getInteractionUi } from "../../interactions/registry";
import { AppError } from "../../lib/errors";
import { joinUrl } from "../../lib/publicUrl";
import { useResponses } from "../presenter/useResponses";
import { usePublicState } from "../sessions/usePublicState";
import { useSessionDoc } from "../sessions/useSessionDoc";
import { useVersion } from "../sessions/useVersion";
import { RevealDeck } from "./RevealDeck";

export function ProjectorPage() {
  const { sessionId = "" } = useParams();
  const { state, error, retry } = usePublicState(sessionId);
  const { session, loaded: sessionLoaded, error: sessionError, retry: retrySession } = useSessionDoc(sessionId);
  const { version, error: versionError, retry: retryVersion } = useVersion(session?.presentationId, session?.versionId);
  const live = !!state && state.resultsVisible && state.liveResults;
  const { records, loaded, error: responsesError, retry: retryResponses } = useResponses(sessionId, live ? (state?.activityId ?? null) : null);

  const failures: { error: AppError; retry: () => void }[] = [];
  for (const [e, r] of [[error, retry], [sessionError, retrySession], [versionError, retryVersion], [responsesError, retryResponses]] as const) {
    if (e) failures.push({ error: e as AppError, retry: r });
  }
  if (error?.code === "SESSION_ENDED" || (sessionLoaded && !session && !sessionError)) {
    return <Screen><p role="status" className="text-3xl font-bold">La sesión ya no existe</p></Screen>;
  }
  if (failures.some((f) => f.error.code === "FORBIDDEN")) {
    return <Screen><p className="text-3xl font-bold">Abre el proyector con la cuenta del presentador</p></Screen>;
  }
  if (failures.length > 0) {
    return (
      <Screen>
        <div className="grid max-w-xl gap-4">
          <ErrorBanner message={failures[0]?.error.message} />
          <Button onClick={() => failures.forEach((f) => f.retry())}>Reintentar</Button>
        </div>
      </Screen>
    );
  }
  if (!state) return <Screen><p role="status" className="text-2xl">Conectando…</p></Screen>;
  if (state.status === "ended") return <Screen><h1 className="text-6xl font-bold">Gracias</h1></Screen>;

  const slides = version?.slides ?? [];
  const current = state.currentSlideId ? slides.find((s) => s.id === state.currentSlideId) : undefined;
  const interaction = current?.interaction ?? null;

  let results: ActivityResults | null = null;
  if (state.resultsVisible && state.activity) {
    // En vivo, hasta que llegue el primer snapshot de respuestas se muestra la instantánea publicada (evita parpadear «Sin respuestas todavía»).
    results = live ? (loaded ? (interaction ? aggregate(interaction, records) : null) : state.results) : state.results;
  }
  const Results = state.activity ? getInteractionUi(state.activity.type)?.Results : undefined;
  const showJoin = (state.activityPhase === "open" || state.status === "lobby") && !!session;
  const url = session ? joinUrl(session.joinCode) : "";

  return (
    <div className="fixed inset-0 bg-black text-white">
      <h1 className="sr-only">{version?.title ?? "Proyector"}</h1>
      {state.status === "lobby" && !current && (
        <p className="absolute inset-x-0 top-8 z-10 text-center text-3xl font-bold">La sesión aún no empieza</p>
      )}
      {version && <RevealDeck slides={slides} h={state.horizontalIndex} v={state.verticalIndex} />}
      {results && Results && state.activity && (
        <aside aria-label="Resultados" className="absolute right-8 top-8 z-10 max-h-[calc(100vh-4rem)] w-[min(36rem,45vw)] overflow-y-auto rounded-xl bg-white p-6 text-xl text-slate-900 shadow-xl">
          <h2 className="mb-3 text-2xl font-bold">{state.activity.prompt}</h2>
          <Results results={results} activity={state.activity} />
        </aside>
      )}
      {showJoin && (
        <div className="absolute inset-x-0 bottom-0 z-10 flex items-center justify-between gap-6 bg-slate-950 px-8 py-4 text-white">
          <p className="text-3xl font-bold">{`Entra en ${url} con el código ${session.joinCode}`}</p>
          <QrCode value={url} label={`Código QR para unirse: ${url}`} size={160} />
        </div>
      )}
    </div>
  );
}

function Screen({ children }: { children: React.ReactNode }) {
  return <div className="fixed inset-0 grid place-items-center bg-slate-950 p-8 text-center text-white">{children}</div>;
}
