import { useEffect, useState } from "react";
import { Link, useParams } from "react-router";
import { aggregate, neighborSlideId, type PublicState, type Slide } from "@geek-slides/shared";
import { Button } from "../../components/Button";
import { ErrorBanner } from "../../components/ErrorBanner";
import { QrCode } from "../../components/QrCode";
import { callFunction } from "../../lib/callFunction";
import { AppError } from "../../lib/errors";
import { joinUrl } from "../../lib/publicUrl";
import { getInteractionUi } from "../../interactions/registry";
import { usePublicState } from "../sessions/usePublicState";
import { useSessionDoc } from "../sessions/useSessionDoc";
import { useVersion } from "../sessions/useVersion";
import { ModerationPanel } from "./ModerationPanel";
import { usePresenceCount } from "./usePresenceCount";
import { useResponses } from "./useResponses";

type Params = Record<string, unknown>;

const LINK_CLASS =
  "inline-flex min-h-11 items-center rounded-lg border border-slate-400 bg-white px-4 py-2 font-semibold hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-indigo-400";

export function ControlPage() {
  const { sessionId = "" } = useParams();
  const { state, error, retry, apply } = usePublicState(sessionId);
  const { session, loaded: sessionLoaded, error: sessionError, retry: retrySession } = useSessionDoc(sessionId);
  const { version, error: versionError, retry: retryVersion } = useVersion(session?.presentationId, session?.versionId);
  const { records, error: responsesError, retry: retryResponses } = useResponses(sessionId, state?.activityId ?? null);
  const connected = usePresenceCount(sessionId);
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  // Un aviso de fallo deja de tener sentido cuando el estado avanza (otra pestaña, snapshot o respuesta del servidor).
  const revision = state?.revision;
  useEffect(() => {
    setFailure(null);
  }, [revision]);

  async function run(command: string, params: Params = {}) {
    if (pending || !state) return;
    setPending(true);
    setFailure(null);
    try {
      const res = await callFunction<object, { revision: number; publicState: PublicState }>("controlSession", {
        sessionId,
        expectedRevision: state.revision,
        command,
        ...params,
      });
      // La respuesta puede llegar antes que el snapshot de Firestore: se aplica ya para no reutilizar una revisión vieja.
      if (res?.publicState) apply(res.publicState);
    } catch (err) {
      setFailure((err instanceof AppError ? err : new AppError("UNAVAILABLE")).message);
    } finally {
      setPending(false);
    }
  }

  const slides: Slide[] = version?.slides ?? [];
  const current = state?.currentSlideId ? slides.find((s) => s.id === state.currentSlideId) ?? null : null;
  const prevId = state?.currentSlideId ? neighborSlideId(slides, state.currentSlideId, "prev") : null;
  const nextId = state?.currentSlideId ? neighborSlideId(slides, state.currentSlideId, "next") : null;
  const next = nextId ? slides.find((s) => s.id === nextId) ?? null : null;
  const interaction = current?.interaction ?? null;
  const privateResults = interaction && state?.activity ? aggregate(interaction, records) : null;
  const isFreeText = interaction?.type === "free-text";
  const Results = interaction ? getInteractionUi(interaction.type)?.Results : undefined;

  if (error?.code === "SESSION_ENDED" || (sessionLoaded && !session && !sessionError)) return <p role="status" className="text-xl font-bold">La sesión ya no existe</p>;

  const status = state?.status;
  const live = status === "live";
  const canStart = status === "lobby";
  const canEnd = status === "lobby" || status === "live";
  const hasActivity = live && !!state?.activityId;
  const off = pending;

  return (
    <section className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]" aria-label="Panel del presentador">
      <div className="grid content-start gap-4">
        <h1 className="text-2xl font-bold">{version?.title ?? "Panel del presentador"}</h1>
        {error && (
          <>
            <ErrorBanner message={error.message} />
            <Button onClick={retry}>Reintentar</Button>
          </>
        )}
        <LoadError error={sessionError} message="No pudimos cargar la sesión." onRetry={retrySession} />
        <LoadError error={versionError} message="No pudimos cargar la presentación." onRetry={retryVersion} />
        <LoadError error={responsesError} message="No pudimos cargar las respuestas." onRetry={retryResponses} />
        <ErrorBanner message={failure} />
        {!state ? (
          <p role="status">Conectando…</p>
        ) : (
          <>
            <SlideCard heading="Slide actual" slide={current} empty={status === "lobby" ? "La sesión aún no empieza" : "—"} />
            <SlideCard heading="Siguiente slide" slide={next} empty="No hay más slides" />
            {current?.notes && (
              <div className="rounded-lg border border-slate-300 bg-white p-4">
                <h2 className="font-bold">Notas privadas</h2>
                <p className="mt-1 whitespace-pre-wrap">{current.notes}</p>
              </div>
            )}
            <div className="flex flex-wrap gap-2">
              <Button disabled={off || !canStart} onClick={() => void run("start")}>
                Iniciar
              </Button>
              <Button variant="secondary" disabled={off || !live || !prevId} onClick={() => void run("navigate", { targetSlideId: prevId })}>
                Anterior
              </Button>
              <Button disabled={off || !live || !nextId} onClick={() => void run("navigate", { targetSlideId: nextId })}>
                Siguiente
              </Button>
            </div>
            <div className="flex flex-wrap gap-2">
              {state.activityPhase === "open" ? (
                <Button variant="secondary" disabled={off || !hasActivity} onClick={() => void run("closeActivity")}>
                  Cerrar actividad
                </Button>
              ) : (
                <Button variant="secondary" disabled={off || !hasActivity} onClick={() => void run("openActivity")}>
                  Abrir actividad
                </Button>
              )}
              {state.resultsVisible ? (
                <Button variant="secondary" disabled={off || !hasActivity} onClick={() => void run("hideResults")}>
                  Ocultar resultados
                </Button>
              ) : (
                <Button variant="secondary" disabled={off || !hasActivity} onClick={() => void run("publishResults")}>
                  Publicar resultados
                </Button>
              )}
              {state.resultsVisible && (
                <Button variant="secondary" disabled={off || !hasActivity} onClick={() => void run("refreshResults")}>
                  Actualizar resultados
                </Button>
              )}
            </div>
            <label className="flex min-h-11 items-center gap-3 font-medium">
              <input
                type="checkbox"
                className="size-6"
                checked={state.liveResults}
                disabled={off || !canEnd}
                onChange={() => void run("setLiveResults", { enabled: !state.liveResults })}
              />
              Resultados en vivo en el proyector
            </label>
            {interaction?.type === "free-text" && (
              <label className="flex min-h-11 items-center gap-3 font-medium">
                <input
                  type="checkbox"
                  className="size-6"
                  checked={session?.autoApproveText === true}
                  disabled={off || !canEnd}
                  onChange={() => void run("setAutoApprove", { enabled: session?.autoApproveText !== true })}
                />
                Aprobar textos automáticamente
              </label>
            )}
            <div className="flex flex-wrap gap-2">
              <Button
                variant="secondary"
                disabled={off || !canEnd}
                onClick={() => {
                  if (window.confirm("¿Finalizar la sesión? Los participantes ya no podrán responder.")) void run("end");
                }}
              >
                Finalizar
              </Button>
              {status === "ended" && (
                <Link to={`/reports/${sessionId}`} className={LINK_CLASS}>
                  Ver reporte
                </Link>
              )}
              <a
                href={`/present/${sessionId}`}
                target="_blank"
                rel="noreferrer"
                className={LINK_CLASS}
              >
                Abrir proyector
              </a>
            </div>
          </>
        )}
      </div>
      <aside className="grid content-start gap-4">
        {status === "ended" ? (
          <p className="text-xl font-bold">Sesión finalizada</p>
        ) : (
          session && (
          <div className="grid justify-items-start gap-3">
            <h2 className="font-bold">Código de la sesión</h2>
            <p className="font-mono text-5xl font-bold tracking-widest" aria-label="Código de la sesión">
              {session.joinCode}
            </p>
            <QrCode value={joinUrl(session.joinCode)} label={`Código QR para unirse: ${joinUrl(session.joinCode)}`} />
          </div>
          )
        )}
        <p>Conectados (aprox.): {connected}</p>
        <p>{responsesError ? "Respuestas: no disponible" : `Respuestas: ${records.length}`}</p>
        {isFreeText && state?.activity && (
          <div className="grid gap-2">
            <h2 className="font-bold">Textos recibidos</h2>
            <ModerationPanel sessionId={sessionId} records={records} onApplied={(ps) => ps && apply(ps)} />
          </div>
        )}
        {!isFreeText && privateResults && Results && state?.activity && (
          <div className="grid gap-2">
            <h2 className="font-bold">Resultados (privados)</h2>
            <Results results={privateResults} activity={state.activity} />
          </div>
        )}
      </aside>
    </section>
  );
}

function LoadError({ error, message, onRetry }: { error: AppError | null; message: string; onRetry: () => void }) {
  if (!error) return null;
  return (
    <>
      <ErrorBanner message={message} />
      <Button onClick={onRetry}>Reintentar</Button>
    </>
  );
}

function SlideCard({ heading, slide, empty }: { heading: string; slide: Slide | null; empty: string }) {
  return (
    <div className="rounded-lg border border-slate-300 bg-white p-4">
      <h2 className="text-sm font-semibold uppercase text-slate-600">{heading}</h2>
      <p className="mt-1 text-xl font-bold">{slide ? slide.title : empty}</p>
    </div>
  );
}
