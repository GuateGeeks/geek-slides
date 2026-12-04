import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useParams } from "react-router";
import { aggregate, isModerated, neighborSlideId, orderSlides, type PublicState, type QuizConfig, type SessionStatus, type Slide } from "@geek-slides/shared";
import { Button, buttonClasses } from "../../components/Button";
import { Card } from "../../components/Card";
import { Chip } from "../../components/Chip";
import { ErrorBanner } from "../../components/ErrorBanner";
import { CARD_TITLE } from "../../components/Layout";
import { QrCode } from "../../components/QrCode";
import { Ribbon } from "../../components/Ribbon";
import { RoomClock } from "../../components/RoomClock";
import { callFunction } from "../../lib/callFunction";
import { AppError } from "../../lib/errors";
import { joinUrl } from "../../lib/publicUrl";
import { getInteractionUi } from "../../interactions/registry";
import { TYPE_LABEL } from "../../interactions/typeLabels";
import { usePublicState } from "../sessions/usePublicState";
import { useSessionDoc } from "../sessions/useSessionDoc";
import { useVersion } from "../sessions/useVersion";
import { ConnectedCount } from "./ConnectedCount";
import { clearLiveNodes } from "./liveCleanup";
import { ModerationPanel } from "./ModerationPanel";
import { MomentsControls } from "./MomentsControls";
import { PaceClock } from "./PaceClock";
import { QuickStatusCounts } from "./QuickStatusCounts";
import { ScoreboardPreview } from "./ScoreboardPreview";
import { SlideNavigator } from "./SlideNavigator";
import { TeamsCard } from "./TeamsCard";
import { TimerControls } from "./TimerControls";
import { useResponses } from "./useResponses";

type Params = Record<string, unknown>;

/** Un enlace con aspecto de tecla quieta («Abrir proyector», «Ver reporte»). */
const LINK_CLASS = buttonClasses("ghost");
/** Casilla nativa con el color de la marca (spec 11.3). */
const CHECKBOX = "size-6 shrink-0 accent-secondary focus-visible:focus-ring";
const TOGGLE = "flex min-h-11 items-center gap-3 font-medium has-[:disabled]:text-muted";

const STATUS: Record<SessionStatus, { label: string; tone: "quiet" | "success" | "inverse"; dot?: "warning" }> = {
  // El punto distingue la ficha de una tecla deshabilitada: es un estado, no algo que se pulsa.
  lobby: { label: "Sala de espera", tone: "quiet", dot: "warning" },
  live: { label: "En vivo", tone: "success" },
  ended: { label: "Finalizada", tone: "inverse" },
};

const MODERATION_HEADING: Record<string, string> = {
  "free-text": "Textos recibidos",
  "word-cloud": "Palabras recibidas",
  "team-link": "Entregas recibidas",
};

/**
 * Controles `<input>` que no usan las flechas: con el foco en ellos (tras pulsar una casilla) los atajos siguen valiendo.
 * `radio` no está: las flechas lo mueven por su grupo.
 */
const ARROWLESS_INPUTS = new Set(["checkbox", "button", "submit", "reset", "file", "color", "image"]);

/** Un campo donde las flechas mueven el cursor o cambian el valor: ahí no navegan. */
function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target instanceof HTMLInputElement) return !ARROWLESS_INPUTS.has(target.type);
  if (["TEXTAREA", "SELECT"].includes(target.tagName)) return true;
  const editable = target.closest("[contenteditable]");
  return target.isContentEditable || (editable !== null && editable.getAttribute("contenteditable") !== "false");
}

/**
 * Segunda pasada de la limpieza final. Los teléfonos dejan de escribir cuando su oyente trae «ended», que llega un
 * poco después del comando: una reacción o un estado rápido en vuelo vuelve a crear su nodo tras el primer borrado.
 */
const LATE_CLEAN_MS = 5_000;

/**
 * Borra lo efímero de RTDB (estado rápido, reacciones y aplausos) una vez por sesión, y otra vez `LATE_CLEAN_MS`
 * después para lo que llegó tarde. No espera ni falla. La segunda pasada no se cancela al desmontar: tras «Finalizar»
 * lo habitual es pulsar «Ver reporte» enseguida, y un borrado en RTDB no toca la página.
 */
function cleanLiveOnce(cleaned: { current: string | null }, sessionId: string) {
  if (cleaned.current === sessionId) return;
  cleaned.current = sessionId;
  clearLiveNodes(sessionId);
  setTimeout(() => clearLiveNodes(sessionId), LATE_CLEAN_MS);
}

export function ControlPage() {
  const { sessionId = "" } = useParams();
  const { state, error, retry, apply } = usePublicState(sessionId);
  const { session, loaded: sessionLoaded, error: sessionError, retry: retrySession } = useSessionDoc(sessionId);
  const { version, error: versionError, retry: retryVersion } = useVersion(session?.presentationId, session?.versionId);
  const { records, error: responsesError, retry: retryResponses } = useResponses(sessionId, state?.activityId ?? null);
  const [pending, setPending] = useState(false);
  // La ref corta un segundo envío (doble clic, flecha repetida) antes de que el estado se renderice.
  const busy = useRef(false);
  const [failure, setFailure] = useState<string | null>(null);

  // Un aviso de fallo deja de tener sentido cuando el estado avanza (otra pestaña, snapshot o respuesta del servidor).
  const revision = state?.revision;
  useEffect(() => {
    setFailure(null);
  }, [revision]);

  // Limpieza final (spec 10.9): al terminar la sesión se borra lo efímero de RTDB (estado rápido, reacciones y
  // aplausos), sin esperar y una sola vez por sesión. Dos disparadores: ver que el estado pasa a «ended» desde la
  // sala de espera o desde el vivo (otra pestaña pudo finalizarla), y el éxito del comando `end` desde este panel,
  // que puede llegar antes que la instantánea. Cargar una sesión ya finalizada no limpia: la primera instantánea
  // no tiene estado anterior con el que compararse.
  const cleaned = useRef<string | null>(null);
  const status = state?.status;
  const seen = useRef<{ sessionId: string; status: SessionStatus | undefined }>({ sessionId, status: undefined });
  useEffect(() => {
    const previous = seen.current.sessionId === sessionId ? seen.current.status : undefined;
    seen.current = { sessionId, status };
    if (status === "ended" && (previous === "lobby" || previous === "live")) cleanLiveOnce(cleaned, sessionId);
  }, [sessionId, status]);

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
      if (command === "end") cleanLiveOnce(cleaned, sessionId);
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
  // Jerarquía de la tarjeta de actividad (spec 11.3): solo la acción siguiente es primaria. Abierta, toca cerrar;
  // cerrada y sin publicar, toca abrir si nadie ha respondido y publicar si ya hay respuestas; con los resultados
  // publicados lo siguiente es «Siguiente», que ya es la tecla primaria de la isla.
  const activityOpen = state?.activityPhase === "open";
  const nextIsPublish = !activityOpen && state?.resultsVisible === false && records.length > 0;
  const nextIsOpen = !activityOpen && state?.resultsVisible === false && records.length === 0;
  // Una sola tecla primaria en todo el panel: si la siguiente acción está en la sala de espera («Iniciar») o en la
  // tarjeta de actividad, «Siguiente» queda quieta (sigue a mano, pero no invita a saltarse cerrar o publicar).
  const cardHasPrimary = showActivityControls && (activityOpen || nextIsPublish || nextIsOpen);
  const nextIsPrimary = !canStart && !cardHasPrimary;
  const reactionsOn = state?.reactionsEnabled ?? true;
  const teamsFormed = (session?.teamsFormed ?? false) || (state?.teams ?? null) !== null;

  // Con resultados que mirar mientras la sala responde (`resultsFirst`), la zona bajo la isla se parte en dos columnas
  // en laptop: actividad y resultados a un lado, notas y casillas al otro, para que los votos y el guion del momento
  // entren a la vez en la primera pantalla. Sin resultados, las notas siguen bajo la isla y las casillas dentro de la
  // tarjeta. En pantalla estrecha cada pieza conserva su `order`.
  const showModeration = moderated && !!interaction && !!state?.activity;
  const showPrivate = interaction?.type !== "free-text" && !!privateResults && !!Results && !!state?.activity;
  const resultsFirst = showModeration || showPrivate;
  // Sin moderación, los resultados encabezan la columna derecha (a la altura de la tarjeta) y las casillas vuelven a
  // la tarjeta: a 1440 × 900 la tarjeta de resultados entra entera en la primera pantalla. Con moderación se conserva
  // el reparto de I3 (moderación justo tras la tarjeta, resultados debajo; notas y casillas a la derecha).
  const resultsBeside = showPrivate && !showModeration;
  const notesSection = current?.notes ? (
    <section aria-labelledby="notes-heading" className="order-2 grid gap-1 rounded-card border-(length:--stroke-quiet) border-warning bg-surface-2 p-5 lg:order-none">
      <h2 id="notes-heading" className="text-sm font-bold text-warning-fg">
        Notas privadas
      </h2>
      <p className="whitespace-pre-wrap text-lg leading-relaxed">{current.notes}</p>
    </section>
  ) : null;
  const toggles = (
    <>
      <label className={TOGGLE}>
        <input
          type="checkbox"
          className={CHECKBOX}
          checked={state?.liveResults ?? false}
          disabled={off || !canEnd}
          onChange={() => void run("setLiveResults", { enabled: !(state?.liveResults ?? false) })}
        />
        Resultados en vivo en el proyector
      </label>
      {/* Vale en la sala de espera y en vivo (spec 10.1). Un estado público anterior no trae el campo: encendidas. */}
      <label className={TOGGLE}>
        <input
          type="checkbox"
          className={CHECKBOX}
          checked={reactionsOn}
          disabled={off || !canEnd}
          onChange={() => void run("setReactions", { enabled: !reactionsOn })}
        />
        Reacciones en el proyector
      </label>
      {moderated && (
        <label className={TOGGLE}>
          <input
            type="checkbox"
            className={CHECKBOX}
            checked={session?.autoApproveText === true}
            disabled={off || !canEnd}
            onChange={() => void run("setAutoApprove", { enabled: session?.autoApproveText !== true })}
          />
          Aprobar textos automáticamente
        </label>
      )}
    </>
  );
  const activitySection = (
    <section aria-labelledby="activity-heading" className="order-3 lg:order-none">
      <Card className="grid gap-4">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <h2 id="activity-heading" className={`text-xl ${CARD_TITLE}`}>
            {interaction ? TYPE_LABEL[interaction.type] : current?.scoreboard ? "Tabla de puntos" : "Actividad"}
          </h2>
          <p className="numerals font-semibold">{responsesError ? "Respuestas: no disponible" : `Respuestas: ${records.length}`}</p>
        </div>
        {interaction ? (
          <p className="break-words text-lg">{interaction.prompt}</p>
        ) : (
          !current?.scoreboard && <p className="text-muted">Este slide no tiene actividad.</p>
        )}
        {showActivityControls && (
          <div className="flex flex-wrap gap-2">
            {activityOpen ? (
              <Button disabled={off || !hasActivity} onClick={() => void run("closeActivity")}>
                Cerrar actividad
              </Button>
            ) : (
              <Button variant={nextIsOpen ? "primary" : "ghost"} disabled={off || !hasActivity} onClick={() => void run("openActivity")}>
                Abrir actividad
              </Button>
            )}
            {state?.resultsVisible ? (
              <Button variant="ghost" disabled={off || !hasActivity} onClick={() => void run("hideResults")}>
                Ocultar resultados
              </Button>
            ) : (
              <Button variant={nextIsPublish ? "primary" : "ghost"} disabled={off || !hasActivity} onClick={() => void run("publishResults")}>
                Publicar resultados
              </Button>
            )}
            {state?.resultsVisible && (
              <Button variant="ghost" disabled={off || !hasActivity} onClick={() => void run("refreshResults")}>
                Actualizar resultados
              </Button>
            )}
          </div>
        )}
        {current?.scoreboard && (
          <Button variant="ghost" disabled={off || !live} onClick={() => void run("refreshResults")} className="justify-self-start">
            Actualizar tabla
          </Button>
        )}
        {(!resultsFirst || resultsBeside) && <div className="grid gap-1 border-t-(length:--stroke-quiet) border-line pt-3">{toggles}</div>}
      </Card>
    </section>
  );
  // «Resultados (privados)»: bajo la moderación (con moderación) o encabezando la columna derecha (sin ella).
  const privateSection =
    showPrivate && privateResults && Results && state?.activity ? (
      <section aria-labelledby="private-heading" className="order-9 lg:order-none">
        <Card className="grid gap-3">
          <h2 id="private-heading" className={`text-xl ${CARD_TITLE}`}>
            Resultados (privados)
          </h2>
          {correctLabel !== null && <p className="font-semibold">Respuesta correcta: {correctLabel}</p>}
          <Results results={privateResults} activity={state.activity} teams={teams} />
        </Card>
      </section>
    ) : null;
  const codePart = (
    <SidePart title={status === "ended" ? "Sesión" : "Código para unirse"} order="order-12">
      {status === "ended" ? (
        <p className="text-xl font-bold">Sesión finalizada</p>
      ) : (
        session && (
          <div className="grid justify-items-start gap-3">
            {/* El código va en Atkinson 800 (spec 7.2): su cero con barra no se confunde con la «O». */}
            <p className="font-sans text-4xl font-extrabold tracking-[0.2em]" aria-label="Código de la sesión">
              {session.joinCode}
            </p>
            <QrCode value={joinUrl(session.joinCode)} label={`Código QR para unirse: ${joinUrl(session.joinCode)}`} size={168} />
          </div>
        )
      )}
      <ConnectedCount sessionId={sessionId} />
    </SidePart>
  );

  return (
    <section className="grid gap-5" aria-label="Panel del presentador">
      <header className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <h1 className={`min-w-0 flex-1 basis-64 break-words text-2xl text-balance sm:text-3xl ${CARD_TITLE}`}>{version?.title ?? "Panel del presentador"}</h1>
        {state && (
          <>
            <Chip tone={STATUS[state.status].tone} dot={STATUS[state.status].dot} className="sm:mr-2">
              {STATUS[state.status].label}
            </Chip>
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
                variant="ghost"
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
        // slide y navegación, actividad, ritmo, cronómetro, momentos y estado de la sala; después moderación,
        // resultados, lista, equipos y código.
        <div className="flex flex-col gap-5 lg:grid lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start xl:grid-cols-[minmax(0,1fr)_24rem]">
          <div className="contents lg:grid lg:min-w-0 lg:content-start lg:gap-5">
            {/* Lo que ve la sala: una isla con los tokens del escenario, sobre el mismo tablero que el proyector. */}
            <section aria-labelledby="now-heading" className="theme-dark order-1 grid gap-4 rounded-card bg-canvas p-5 text-fg sm:p-6 lg:order-none">
              {/* En un slide con límite de tiempo la fila reserva el alto de la ficha del reloj: al abrir la actividad
                  nada baja bajo el dedo. */}
              <div className={`flex items-center justify-between gap-3 ${interaction?.timeLimitSeconds != null ? "min-h-16" : ""}`.trim()}>
                <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
                  <h2 id="now-heading" className="text-sm font-semibold text-muted">
                    Slide actual
                  </h2>
                  {/* La posición es lo primero que se busca en la isla (maqueta: «26 de 52»): grande y en tinta. */}
                  {currentIndex >= 0 && (
                    <p className="numerals text-lg font-semibold text-fg">
                      <span className="font-extrabold">{currentIndex + 1}</span> de {ordered.length}
                    </p>
                  )}
                </div>
                {/* El reloj que ve la sala: la cuenta atrás de una actividad con límite o el cronómetro (misma regla que el proyector).
                    La ficha la pone quien aloja el reloj (spec 8.4) y solo se pinta en el estado `ok`, cuando el reloj dibuja
                    nada más que la cifra: en los demás estados él mismo es la pastilla y la ficha sobraría alrededor. */}
                {live && (state.activityEndsAtMs ?? null) !== null && (
                  <div className="inline-flex shrink-0 rounded-[0.775rem] border-(length:--stroke-quiet) border-transparent has-[[data-state=ok]]:border-line-strong has-[[data-state=ok]]:bg-surface-2">
                    <RoomClock timer={state.timer ?? null} activityEndsAtMs={state.activityEndsAtMs ?? null} labelled />
                  </div>
                )}
              </div>
              {current ? (
                <div className="grid gap-2.5">
                  {current.kicker && <Ribbon>{current.kicker}</Ribbon>}
                  <p className={`break-words text-3xl text-balance sm:text-4xl ${CARD_TITLE}`}>{current.title}</p>
                </div>
              ) : (
                <p className={`text-3xl ${CARD_TITLE}`}>{status === "lobby" ? "La sesión aún no empieza" : "—"}</p>
              )}
              <p className="border-t-(length:--stroke-quiet) border-line pt-3 text-muted">
                Siguiente slide:{" "}
                {next ? <span className="break-words font-semibold text-fg">{next.title}</span> : <span>No hay más slides</span>}
              </p>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-3">
                {canStart && (
                  <Button size="lg" disabled={off} onClick={() => void run("start")}>
                    Iniciar
                  </Button>
                )}
                <Button size="lg" variant="ghost" disabled={off || !live || !prevId} onClick={() => void run("navigate", { targetSlideId: prevId })}>
                  Anterior
                </Button>
                <Button
                  size="lg"
                  variant={nextIsPrimary ? "primary" : "ghost"}
                  disabled={off || !live || !nextId}
                  onClick={() => void run("navigate", { targetSlideId: nextId })}
                  className="min-w-40"
                >
                  Siguiente
                </Button>
                <p className="ml-auto text-sm text-muted">Atajos: ← →</p>
              </div>
            </section>

            {!resultsFirst && notesSection}

            {resultsFirst ? (
              // En laptop, dos columnas bajo la isla. Con moderación (nube, textos, entregas), aprobar es la tarea en
              // vivo: a la izquierda la actividad, la moderación justo tras la tarjeta, con alto acotado en laptop (la
              // lista se desplaza dentro), y los resultados privados debajo; a la derecha el guion de ese momento y las
              // casillas. Si los resultados fueran antes, cada aprobación haría crecer la nube y empujaría la lista bajo
              // el puntero, y ocho tarjetas de entregas la dejarían bajo el pliegue (I3). Sin moderación, los resultados
              // encabezan la columna derecha, a la altura de la tarjeta (con sus casillas dentro), y las notas van
              // debajo: a 1440 × 900 la tarjeta de resultados entra entera en la primera pantalla. En pantalla estrecha
              // se funden (contents) y cada pieza conserva su `order`.
              <div data-split className="contents lg:grid lg:grid-cols-2 lg:items-start lg:gap-5">
                <div className="contents lg:grid lg:min-w-0 lg:content-start lg:gap-5">
                  {activitySection}
                  {showModeration && interaction && state.activity && (
                    <section aria-labelledby="moderation-heading" className="order-8 lg:order-none">
                      <Card className="grid gap-3">
                        <h2 id="moderation-heading" className={`text-xl ${CARD_TITLE}`}>
                          {MODERATION_HEADING[interaction.type] ?? "Textos recibidos"}
                        </h2>
                        <div data-moderation-scroll className="lg:max-h-[24rem] lg:overflow-y-auto">
                          <ModerationPanel
                            sessionId={sessionId}
                            records={records}
                            teams={interaction.type === "team-link" ? teams : null}
                            onApplied={(ps) => ps && apply(ps)}
                          />
                        </div>
                      </Card>
                    </section>
                  )}
                  {!resultsBeside && privateSection}
                </div>
                <div className="contents lg:grid lg:min-w-0 lg:content-start lg:gap-5">
                  {resultsBeside && privateSection}
                  {notesSection}
                  {!resultsBeside && (
                    <div className="order-3 lg:order-none">
                      <Card className="grid gap-1 py-3">{toggles}</Card>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              activitySection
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
          <aside className="contents lg:sticky lg:top-4 lg:grid lg:max-h-[calc(100vh-2rem)] lg:content-start lg:overflow-y-auto lg:rounded-card lg:border-(length:--stroke-quiet) lg:border-line lg:bg-surface">
            {/* En la sala de espera lo primero es el código y el QR: la gente está entrando. */}
            {status === "lobby" && codePart}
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
            {/* Solo en vivo (spec 10.1): en la sala de espera todos sus botones estarían deshabilitados y al terminar no hacen nada. */}
            {live && (
              <SidePart title="Momentos" order="order-6">
                <MomentsControls
                  cheer={state.cheer ?? null}
                  status={state.status}
                  activityPhase={state.activityPhase}
                  pending={off}
                  run={(command, params) => void run(command, params)}
                />
              </SidePart>
            )}
            {live && (
              <SidePart title="Estado de la sala" order="order-7">
                {/* «Limpiar» borra en RTDB, no pasa por `run`: sus fallos van al mismo aviso que los de los comandos. */}
                <QuickStatusCounts
                  sessionId={sessionId}
                  h={state.horizontalIndex}
                  v={state.verticalIndex}
                  disabled={off}
                  onStart={() => setFailure(null)}
                  onError={setFailure}
                />
              </SidePart>
            )}
            <SidePart title="Slides" order="order-10">
              <SlideNavigator slides={slides} currentSlideId={state.currentSlideId} disabled={off || !live} onNavigate={(id) => void run("navigate", { targetSlideId: id })} />
            </SidePart>
            {teams && teams.length > 0 && (
              <SidePart title="Equipos" order="order-11">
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
            {status !== "lobby" && codePart}
          </aside>
        </div>
      )}
    </section>
  );
}

function SidePart({ title, order, children }: { title: string; order: string; children: ReactNode }) {
  // Tarjeta propia en pantalla estrecha; en laptop, un tramo de la columna lateral.
  return (
    <section className={`${order} grid gap-3 rounded-card border-(length:--stroke-quiet) border-line bg-surface p-4 lg:order-none lg:rounded-none lg:border-x-0 lg:border-t-0 lg:bg-transparent lg:last:border-b-0`}>
      <h2 className={`text-lg ${CARD_TITLE}`}>{title}</h2>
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
