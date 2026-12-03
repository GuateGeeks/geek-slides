import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useParams } from "react-router";
import { aggregate, isModerated, neighborSlideId, orderSlides, type PublicState, type QuizConfig, type Slide } from "@geek-slides/shared";
import { Button } from "../../components/Button";
import { ErrorBanner } from "../../components/ErrorBanner";
import { QrCode } from "../../components/QrCode";
import { RoomClock } from "../../components/RoomClock";
import { callFunction } from "../../lib/callFunction";
import { AppError } from "../../lib/errors";
import { joinUrl } from "../../lib/publicUrl";
import { getInteractionUi } from "../../interactions/registry";
import { TYPE_LABEL } from "../../interactions/typeLabels";
import { usePublicState } from "../sessions/usePublicState";
import { useSessionDoc } from "../sessions/useSessionDoc";
import { useVersion } from "../sessions/useVersion";
import { ModerationPanel } from "./ModerationPanel";
import { PaceClock } from "./PaceClock";
import { ScoreboardPreview } from "./ScoreboardPreview";
import { SlideNavigator } from "./SlideNavigator";
import { TeamsCard } from "./TeamsCard";
import { TimerControls } from "./TimerControls";
import { usePresenceCount } from "./usePresenceCount";
import { useResponses } from "./useResponses";

type Params = Record<string, unknown>;

const LINK_CLASS =
  "inline-flex min-h-11 items-center rounded-lg border border-slate-400 bg-white px-4 py-2 font-semibold text-ink hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-secondary";

const STATUS: Record<PublicState["status"], { label: string; cls: string }> = {
  lobby: { label: "Sala de espera", cls: "border-slate-400 bg-white text-slate-700" },
  live: { label: "En vivo", cls: "border-emerald-700 bg-emerald-50 text-emerald-900" },
  ended: { label: "Finalizada", cls: "border-slate-400 bg-slate-100 text-slate-700" },
};

const MODERATION_HEADING: Record<string, string> = {
  "free-text": "Textos recibidos",
  "word-cloud": "Palabras recibidas",
  "team-link": "Entregas recibidas",
};

/** Un campo donde las flechas mueven el cursor: ahí no navegan. */
function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)) return true;
  const editable = target.closest("[contenteditable]");
  return target.isContentEditable || (editable !== null && editable.getAttribute("contenteditable") !== "false");
}

export function ControlPage() {
  const { sessionId = "" } = useParams();
  const { state, error, retry, apply } = usePublicState(sessionId);
  const { session, loaded: sessionLoaded, error: sessionError, retry: retrySession } = useSessionDoc(sessionId);
  const { version, error: versionError, retry: retryVersion } = useVersion(session?.presentationId, session?.versionId);
  const { records, error: responsesError, retry: retryResponses } = useResponses(sessionId, state?.activityId ?? null);
  const connected = usePresenceCount(sessionId);
  const [pending, setPending] = useState(false);
  // La ref corta un segundo envío (doble clic, flecha repetida) antes de que el estado se renderice.
  const busy = useRef(false);
  const [failure, setFailure] = useState<string | null>(null);

  // Un aviso de fallo deja de tener sentido cuando el estado avanza (otra pestaña, snapshot o respuesta del servidor).
  const revision = state?.revision;
  useEffect(() => {
    setFailure(null);
  }, [revision]);

  async function run(command: string, params: Params = {}) {
    if (busy.current || !state) return;
    busy.current = true;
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
      busy.current = false;
      setPending(false);
    }
  }

  function setTeamsBusy(b: boolean) {
    busy.current = b;
    setPending(b);
  }

  const slides: Slide[] = version?.slides ?? [];
  const ordered = orderSlides(slides);
  const teams = version?.settings?.teams ?? null;
  const status = state?.status;
  const live = status === "live";
  const current = state?.currentSlideId ? slides.find((s) => s.id === state.currentSlideId) ?? null : null;
  const currentIndex = current ? ordered.findIndex((s) => s.id === current.id) : -1;
  const prevId = state?.currentSlideId ? neighborSlideId(slides, state.currentSlideId, "prev") : null;
  const nextId = state?.currentSlideId ? neighborSlideId(slides, state.currentSlideId, "next") : null;
  // En la sala de espera, lo que sigue es el primer slide.
  const next = nextId ? slides.find((s) => s.id === nextId) ?? null : status === "lobby" ? ordered[0] ?? null : null;
  const interaction = current?.interaction ?? null;
  const moderated = interaction ? isModerated(interaction.type) : false;
  const aggregated = interaction && state?.activity ? aggregate(interaction, records, teams ? { teams } : undefined) : null;
  // La serie «antes» de una escala solo viene en la instantánea publicada (igual que en el proyector).
  const snapshot = state?.results ?? null;
  const privateResults =
    aggregated?.type === "scale" && snapshot?.type === "scale" && snapshot.baseline ? { ...aggregated, baseline: snapshot.baseline } : aggregated;
  const Results = interaction ? getInteractionUi(interaction.type)?.Results : undefined;
  const correctLabel =
    interaction?.type === "quiz" ? (interaction.config as QuizConfig).options.find((o) => o.id === (interaction.config as QuizConfig).correctOptionId)?.label ?? null : null;

  // Atajos ← →: el manejador lee siempre lo último renderizado.
  const keyNav = useRef<(dir: "prev" | "next") => boolean>(() => false);
  keyNav.current = (dir) => {
    const target = dir === "next" ? nextId : prevId;
    if (!live || pending || busy.current || !target) return false;
    void run("navigate", { targetSlideId: target });
    return true;
  };
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
      if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      if (isTypingTarget(e.target)) return;
      if (keyNav.current(e.key === "ArrowRight" ? "next" : "prev")) e.preventDefault();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  if (error?.code === "SESSION_ENDED" || (sessionLoaded && !session && !sessionError)) return <p role="status" className="text-xl font-bold">La sesión ya no existe</p>;

  const canStart = status === "lobby";
  const canEnd = status === "lobby" || status === "live";
  const hasActivity = live && !!state?.activityId;
  const off = pending;
  const showActivityControls = !!interaction || !!state?.activityId;
  const teamsFormed = (session?.teamsFormed ?? false) || (state?.teams ?? null) !== null;

  return (
    <section className="grid gap-5" aria-label="Panel del presentador">
      <header className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <h1 className="min-w-0 flex-1 basis-64 break-words font-display text-2xl font-bold leading-tight">{version?.title ?? "Panel del presentador"}</h1>
        {state && (
          <>
            <p className={`rounded-full border px-3 py-1 text-sm font-semibold ${STATUS[state.status].cls}`}>{STATUS[state.status].label}</p>
            <div className="flex flex-wrap gap-2">
              <a href={`/present/${sessionId}`} target="_blank" rel="noreferrer" className={LINK_CLASS}>
                Abrir proyector
              </a>
              {status === "ended" && (
                <Link to={`/reports/${sessionId}`} className={LINK_CLASS}>
                  Ver reporte
                </Link>
              )}
              <Button
                variant="secondary"
                disabled={off || !canEnd}
                onClick={() => {
                  if (window.confirm("¿Finalizar la sesión? Los participantes ya no podrán responder.")) void run("end");
                }}
              >
                Finalizar
              </Button>
            </div>
          </>
        )}
      </header>

      {error && (
        <>
          <ErrorBanner message={error.message} />
          <Button onClick={retry} className="justify-self-start">
            Reintentar
          </Button>
        </>
      )}
      <LoadError error={sessionError} message="No pudimos cargar la sesión." onRetry={retrySession} />
      <LoadError error={versionError} message="No pudimos cargar la presentación." onRetry={retryVersion} />
      <LoadError error={responsesError} message="No pudimos cargar las respuestas." onRetry={retryResponses} />
      <ErrorBanner message={failure} />

      {!state ? (
        <p role="status">Conectando…</p>
      ) : (
        // En pantalla estrecha las dos columnas se funden (display: contents) y `order` pone primero los controles:
        // slide y navegación, actividad, ritmo y cronómetro; después moderación, resultados, lista, equipos y código.
        <div className="flex flex-col gap-5 lg:grid lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start xl:grid-cols-[minmax(0,1fr)_24rem]">
          <div className="contents lg:grid lg:min-w-0 lg:content-start lg:gap-5">
            {/* Lo que ve la sala: mismo fondo que el proyector. */}
            <section aria-labelledby="now-heading" className="theme-dark order-1 grid gap-4 rounded-2xl bg-ink p-5 text-fg sm:p-6 lg:order-none">
              <div className="flex items-baseline justify-between gap-3">
                <h2 id="now-heading" className="text-sm font-semibold text-muted">
                  Slide actual
                </h2>
                {currentIndex >= 0 && (
                  <p className="numerals text-muted">
                    <span className="font-bold text-fg">{currentIndex + 1}</span> de {ordered.length}
                  </p>
                )}
              </div>
              {/* El reloj que ve la sala: la cuenta atrás de una actividad con límite o el cronómetro (misma regla que el proyector). */}
              {live && (state.activityEndsAtMs ?? null) !== null && (
                <div className="justify-self-start">
                  <RoomClock timer={state.timer ?? null} activityEndsAtMs={state.activityEndsAtMs ?? null} labelled />
                </div>
              )}
              {current ? (
                <div className="grid gap-1">
                  {current.kicker && <p className="font-semibold text-primary">{current.kicker}</p>}
                  <p className="break-words font-display text-3xl font-bold leading-tight sm:text-4xl">{current.title}</p>
                </div>
              ) : (
                <p className="font-display text-3xl font-bold leading-tight">{status === "lobby" ? "La sesión aún no empieza" : "—"}</p>
              )}
              <p className="border-t border-line pt-3 text-muted">
                Siguiente slide:{" "}
                {next ? <span className="break-words font-semibold text-fg">{next.title}</span> : <span>No hay más slides</span>}
              </p>
              <div className="flex flex-wrap items-center gap-2">
                {canStart && (
                  <Button size="lg" disabled={off} onClick={() => void run("start")}>
                    Iniciar
                  </Button>
                )}
                <Button size="lg" variant="secondary" disabled={off || !live || !prevId} onClick={() => void run("navigate", { targetSlideId: prevId })}>
                  Anterior
                </Button>
                <Button size="lg" disabled={off || !live || !nextId} onClick={() => void run("navigate", { targetSlideId: nextId })} className="min-w-40">
                  Siguiente
                </Button>
                <p className="ml-auto text-sm text-muted">Atajos: ← →</p>
              </div>
            </section>

            {current?.notes && (
              <section aria-labelledby="notes-heading" className="order-2 grid gap-1 rounded-2xl border border-amber-300 bg-amber-50 p-5 lg:order-none">
                <h2 id="notes-heading" className="text-sm font-semibold text-amber-900">
                  Notas privadas
                </h2>
                <p className="whitespace-pre-wrap text-lg leading-relaxed">{current.notes}</p>
              </section>
            )}

            <section aria-labelledby="activity-heading" className="order-3 grid gap-4 rounded-2xl border border-slate-300 bg-white p-5 lg:order-none">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                <h2 id="activity-heading" className="font-display text-xl font-bold">
                  {interaction ? TYPE_LABEL[interaction.type] : current?.scoreboard ? "Tabla de puntos" : "Actividad"}
                </h2>
                <p className="numerals font-semibold text-slate-700">{responsesError ? "Respuestas: no disponible" : `Respuestas: ${records.length}`}</p>
              </div>
              {interaction ? (
                <p className="break-words text-lg">{interaction.prompt}</p>
              ) : (
                !current?.scoreboard && <p className="text-slate-600">Este slide no tiene actividad.</p>
              )}
              {showActivityControls && (
                <div className="flex flex-wrap gap-2">
                  {state.activityPhase === "open" ? (
                    <Button disabled={off || !hasActivity} onClick={() => void run("closeActivity")}>
                      Cerrar actividad
                    </Button>
                  ) : (
                    <Button disabled={off || !hasActivity} onClick={() => void run("openActivity")}>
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
              )}
              {current?.scoreboard && (
                <Button disabled={off || !live} onClick={() => void run("refreshResults")} className="justify-self-start">
                  Actualizar tabla
                </Button>
              )}
              <div className="grid gap-1 border-t border-slate-200 pt-3">
                <label className="flex min-h-11 items-center gap-3 font-medium">
                  <input
                    type="checkbox"
                    className="size-6 accent-secondary"
                    checked={state.liveResults}
                    disabled={off || !canEnd}
                    onChange={() => void run("setLiveResults", { enabled: !state.liveResults })}
                  />
                  Resultados en vivo en el proyector
                </label>
                {moderated && (
                  <label className="flex min-h-11 items-center gap-3 font-medium">
                    <input
                      type="checkbox"
                      className="size-6 accent-secondary"
                      checked={session?.autoApproveText === true}
                      disabled={off || !canEnd}
                      onChange={() => void run("setAutoApprove", { enabled: session?.autoApproveText !== true })}
                    />
                    Aprobar textos automáticamente
                  </label>
                )}
              </div>
            </section>

            {moderated && interaction && state.activity && (
              <section aria-labelledby="moderation-heading" className="order-6 grid gap-3 rounded-2xl border border-slate-300 bg-white p-5 lg:order-none">
                <h2 id="moderation-heading" className="font-display text-xl font-bold">
                  {MODERATION_HEADING[interaction.type] ?? "Textos recibidos"}
                </h2>
                <ModerationPanel
                  sessionId={sessionId}
                  records={records}
                  teams={interaction.type === "team-link" ? teams : null}
                  onApplied={(ps) => ps && apply(ps)}
                />
              </section>
            )}

            {interaction?.type !== "free-text" && privateResults && Results && state.activity && (
              <section aria-labelledby="private-heading" className="order-7 grid gap-3 rounded-2xl border border-slate-300 bg-white p-5 lg:order-none">
                <h2 id="private-heading" className="font-display text-xl font-bold">
                  Resultados (privados)
                </h2>
                {correctLabel !== null && <p className="font-semibold">Respuesta correcta: {correctLabel}</p>}
                <Results results={privateResults} activity={state.activity} teams={teams} />
              </section>
            )}

            {current?.scoreboard && (
              <ScoreboardPreview
                sessionId={sessionId}
                slides={slides}
                teams={teams}
                teamsFormed={teamsFormed}
                showAliases={session?.scoreboardNames === true}
                disabled={off || !canEnd}
                onToggle={(enabled) => void run("setScoreboardNames", { enabled })}
              />
            )}
          </div>

          {/* En laptop la columna lateral queda fija a la vista: cronómetro y lista siempre a mano al moderar. */}
          <aside className="contents lg:sticky lg:top-4 lg:grid lg:max-h-[calc(100vh-2rem)] lg:content-start lg:overflow-y-auto lg:rounded-2xl lg:border lg:border-slate-300 lg:bg-white">
            {(status === "lobby" || (live && (session?.startedAtMs ?? null) !== null)) && (
              <SidePart title="Ritmo" order="order-4">
                <PaceClock status={status} startedAtMs={session?.startedAtMs ?? null} plannedMinute={current?.plannedMinute ?? null} />
              </SidePart>
            )}
            {status !== "ended" && (
              <SidePart title="Cronómetro" order="order-5">
                <TimerControls
                  suggestedSeconds={current?.timerSeconds ?? null}
                  timer={state.timer ?? null}
                  disabled={off || !canEnd}
                  onStart={(seconds) => void run("startTimer", { seconds })}
                  onStop={() => void run("stopTimer")}
                />
              </SidePart>
            )}
            <SidePart title="Slides" order="order-8">
              <SlideNavigator slides={slides} currentSlideId={state.currentSlideId} disabled={off || !live} onNavigate={(id) => void run("navigate", { targetSlideId: id })} />
            </SidePart>
            {teams && teams.length > 0 && (
              <SidePart title="Equipos" order="order-9">
                <TeamsCard
                  sessionId={sessionId}
                  expectedRevision={state.revision}
                  teams={teams}
                  teamSizes={session?.teamSizes ?? {}}
                  teamsFormed={teamsFormed}
                  disabled={off || !canEnd}
                  onBusyChange={setTeamsBusy}
                  onApplied={apply}
                />
              </SidePart>
            )}
            <SidePart title={status === "ended" ? "Sesión" : "Código para unirse"} order="order-10">
              {status === "ended" ? (
                <p className="text-xl font-bold">Sesión finalizada</p>
              ) : (
                session && (
                  <div className="grid justify-items-start gap-3">
                    <p className="numerals text-4xl font-bold tracking-[0.2em]" aria-label="Código de la sesión">
                      {session.joinCode}
                    </p>
                    <QrCode value={joinUrl(session.joinCode)} label={`Código QR para unirse: ${joinUrl(session.joinCode)}`} size={168} />
                  </div>
                )
              )}
              <p className="numerals font-semibold">Conectados (aprox.): {connected}</p>
            </SidePart>
          </aside>
        </div>
      )}
    </section>
  );
}

function SidePart({ title, order, children }: { title: string; order: string; children: ReactNode }) {
  // Tarjeta propia en pantalla estrecha; en laptop, un tramo de la columna lateral.
  return (
    <section className={`${order} grid gap-3 rounded-2xl border border-slate-300 bg-white p-4 lg:order-none lg:rounded-none lg:border-x-0 lg:border-t-0 lg:border-slate-200 lg:bg-transparent lg:last:border-b-0`}>
      <h2 className="font-display text-lg font-bold">{title}</h2>
      {children}
    </section>
  );
}

function LoadError({ error, message, onRetry }: { error: AppError | null; message: string; onRetry: () => void }) {
  if (!error) return null;
  return (
    <>
      <ErrorBanner message={message} />
      <Button onClick={onRetry} className="justify-self-start">
        Reintentar
      </Button>
    </>
  );
}
