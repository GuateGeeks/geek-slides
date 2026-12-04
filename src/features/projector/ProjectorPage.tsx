import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { useParams } from "react-router";
import { aggregate, type ActivityResults, type CheerState, type PublicState, type ResponseRecord, type Slide } from "@geek-slides/shared";
import { BrandLogo } from "../../components/brand/BrandLogo";
import { Button } from "../../components/Button";
import { Confetti } from "../../components/Confetti";
import { ErrorBanner } from "../../components/ErrorBanner";
import { Geeky } from "../../components/geeky/Geeky";
import { loadGeekyLive } from "../../components/geeky/loadGeekyLive";
import { RoomClock } from "../../components/RoomClock";
import { Scenery } from "../../components/Scenery";
import { getInteractionUi } from "../../interactions/registry";
import { AppError } from "../../lib/errors";
import type { GeekyDirection } from "../../lib/geeky/useGeekyDirector";
import { joinUrl } from "../../lib/publicUrl";
import { reactionsActive } from "../../lib/roomFeatures";
import { useRoomEffect } from "../../lib/useRoomEffect";
import { usePresenceCount } from "../presenter/usePresenceCount";
import { useResponses } from "../presenter/useResponses";
import { usePublicState } from "../sessions/usePublicState";
import { useSessionDoc } from "../sessions/useSessionDoc";
import { useVersion } from "../sessions/useVersion";
import { CheerMeter } from "./CheerMeter";
import { ClockChip } from "./ClockChip";
import { STAGE_EXIT_GUTTER_PX, pickProjectorSlot, type ProjectorGeekySlot } from "./geekySlot";
import { JoinBar } from "./JoinBar";
import { Lobby } from "./Lobby";
import { ReactionLane } from "./ReactionLane";
import { ResultsPanel, ScoreboardPanel } from "./ResultsPanel";
import { RevealDeck } from "./RevealDeck";
import { useCheerMeter } from "./useCheerMeter";
import { useDeckGutter } from "./useDeckGutter";
import { useProjectorGeeky, type ProjectorScreen } from "./useProjectorGeeky";
import "./projector.css";

const TEAMS_BANNER_MS = 20_000;

/**
 * Raíz de toda pantalla del proyector: escenario oscuro, piezas gruesas (`projector-root`) y tablero de puntos.
 * Sin recortes, transformaciones ni filtros: dentro viven piezas `absolute` y la capa `fixed` del confeti.
 */
const ROOT = "projector-root theme-dark board fixed inset-0 text-fg";

/**
 * Franja «Equipos formados» durante 20 s cuando `teams` pasa de null a lista con la página abierta, o hasta que
 * cambia el slide (V-proyector-8: no debe seguir empujando la tabla de puntos ni el slide siguiente).
 * Al cargar con los equipos ya formados no aparece.
 */
function useTeamsBanner(state: PublicState | null): boolean {
  const formed = state ? (state.teams ?? null) !== null : undefined;
  const slideId = state?.currentSlideId ?? null;
  const previous = useRef<boolean | undefined>(undefined);
  const [formedAt, setFormedAt] = useState<{ at: number; slideId: string | null } | null>(null);
  useEffect(() => {
    if (formed === undefined) return;
    if (previous.current === false && formed) setFormedAt({ at: Date.now(), slideId });
    if (!formed) setFormedAt(null);
    previous.current = formed;
    // El slide se lee al formarse los equipos (solo depende de `formed`): cambiarlo después no vuelve a abrir la franja.
  }, [formed]);
  if (formedAt !== null && formedAt.slideId !== slideId) setFormedAt(null);
  useEffect(() => {
    if (formedAt === null) return;
    const id = setTimeout(() => setFormedAt(null), Math.max(0, formedAt.at + TEAMS_BANNER_MS - Date.now()));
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
  // Un solo oyente de presencia por pestaña: lo usan la sala de espera, Geeky y el medidor del Aplausómetro.
  const connected = usePresenceCount(sessionId);

  const failures: { error: AppError; retry: () => void }[] = [];
  // Sin resultados en vivo, las respuestas solo alimentan el contador: si fallan, se oculta el contador y el slide sigue.
  const fatalResponsesError = live ? responsesError : null;
  for (const [e, r] of [[error, retry], [sessionError, retrySession], [versionError, retryVersion], [fatalResponsesError, retryResponses]] as const) {
    if (e) failures.push({ error: e as AppError, retry: r });
  }

  // La pantalla, con las mismas condiciones y en el mismo orden que los retornos de abajo (spec 9.8).
  let screen: ProjectorScreen;
  if (error?.code === "SESSION_ENDED" || (sessionLoaded && !session && !sessionError)) screen = "gone";
  else if (failures.some((f) => f.error.code === "FORBIDDEN")) screen = "forbidden";
  else if (failures.length > 0) screen = "error";
  else if (!state) screen = "connecting";
  else if (state.status === "ended") screen = "ended";
  // La sala de espera sin el documento de sesión todavía no puede pintar ni el código ni el QR.
  else if (state.status === "lobby") screen = session ? "lobby" : "connecting";
  else screen = "live";

  const { direction, emit } = useProjectorGeeky({ state, screen, connected, responses: { count: records.length, loaded } });
  // «Celebrar»: el confeti y Geeky comparten un solo disparo (spec 10.6).
  const [confetti, setConfetti] = useState<number | null>(null);
  useRoomEffect(state, (effect) => {
    setConfetti(effect.id);
    emit({ type: "celebrate" });
  });
  // El confeti solo se ve en vivo. Si llega (o sigue a medias) con otra pantalla a la vista se descarta:
  // un confeti perdido es inofensivo; uno tardío, no (spec 10.6).
  useEffect(() => {
    if (screen !== "live" && confetti !== null) setConfetti(null);
  }, [screen, confetti]);
  // Los aplausos solo se escuchan en vivo.
  const cheer = screen === "live" ? (state?.cheer ?? null) : null;
  const meter = useCheerMeter(sessionId, cheer, connected);

  // El chunk de Geeky Live se pide al abrir el proyector; en jsdom (sin IntersectionObserver) no se importa.
  useEffect(() => {
    if (typeof IntersectionObserver !== "function") return;
    try {
      void loadGeekyLive().catch(() => undefined);
    } catch {
      /* sin el chunk queda el Geeky estático */
    }
  }, []);

  // Geeky a pantalla completa: sobre el texto o el aviso, sin globo.
  const fullGeeky = <Geeky {...direction} size="stage" balloon="none" />;

  if (screen === "gone") {
    return (
      <Screen mascot={fullGeeky}>
        <p role="status" className={HEADLINE}>
          La sesión ya no existe
        </p>
      </Screen>
    );
  }
  if (screen === "forbidden") {
    return (
      <Screen mascot={fullGeeky}>
        <p className={`max-w-[24ch] text-balance ${HEADLINE}`}>Abre el proyector con la cuenta del presentador</p>
      </Screen>
    );
  }
  if (screen === "error") {
    return (
      <Screen mascot={fullGeeky}>
        <div className="grid max-w-[min(48rem,80vw)] gap-[2.5vh] text-left text-[clamp(1.25rem,1.6vw,2rem)]">
          <ErrorBanner message={failures[0]?.error.message} />
          <Button size="lg" className="justify-self-start text-[length:clamp(1.375rem,1.6vw,2rem)]!" onClick={() => failures.forEach((f) => f.retry())}>
            Reintentar
          </Button>
        </div>
      </Screen>
    );
  }
  if (screen === "connecting" || !state) {
    return (
      <Screen mascot={fullGeeky}>
        <p role="status" className="text-[clamp(1.75rem,2.4vw,3rem)] font-semibold text-muted">
          Conectando…
        </p>
      </Screen>
    );
  }
  if (screen === "ended") {
    return (
      <Screen mascot={fullGeeky} scenery>
        <h1 className="font-display text-[clamp(5rem,14vw,14rem)] leading-[0.85] font-extrabold tracking-[-0.03em] font-stretch-[78%] motion-safe:animate-rise">Gracias</h1>
        {version?.title ? <p className="max-w-[40ch] text-[clamp(1.5rem,2.4vw,2.75rem)] leading-tight text-balance text-muted">{version.title}</p> : null}
        <BrandLogo className="mt-[1vh] block w-[clamp(10rem,14vw,18rem)]" />
      </Screen>
    );
  }

  const url = session ? joinUrl(session.joinCode) : "";

  if (screen === "lobby" && session) {
    return (
      <div className={`${ROOT} board--edges`}>
        <Lobby
          title={version?.title ?? "Sala de espera"}
          url={url}
          code={session.joinCode}
          // Un estado público anterior a la Entrega 3 no trae el cronómetro.
          timer={state.timer ?? null}
          connected={connected}
          mascot={<Geeky {...direction} size="stage" balloon="end" ambient="calm" />}
        />
      </div>
    );
  }

  return (
    <LiveView
      sessionId={sessionId}
      state={state}
      title={version?.title ?? null}
      slides={version ? (version.slides ?? []) : null}
      join={session ? { url, code: session.joinCode } : null}
      responses={{ records, loaded, failed: responsesError !== null }}
      teamsBanner={teamsBanner}
      direction={direction}
      cheer={cheer}
      meter={meter}
      confetti={confetti}
      onConfettiDone={() => setConfetti(null)}
    />
  );
}

/** ¿El hueco que Geeky ocupa sigue existiendo y cabe en él? Si no, no puede esperar al siguiente reposo. */
function slotStillFits(slot: ProjectorGeekySlot, layout: { panel: "none" | "side" | "wide" | "scoreboard"; gutterPx: number; meter: boolean }): boolean {
  if (slot === "bar") return true;
  if (slot === "meter") return layout.meter;
  if (slot === "panel") return layout.panel === "scoreboard";
  return layout.panel === "none" && !layout.meter && layout.gutterPx >= STAGE_EXIT_GUTTER_PX;
}

/** Tope del hueco `stage` (spec 9.10): los slides de contenido dejan menos aire que una portada. */
const STAGE_CAP: Record<NonNullable<Slide["layout"]>, string> = { content: "16rem", title: "22.5rem", section: "22.5rem", statement: "22.5rem" };

/*
 * Globo en el margen del slide (V-proyector-3): el hueco deja 2vw libres hasta el borde físico de la pantalla (el
 * sobrebarrido de un proyector corta unos píxeles) y el globo usa una letra algo menor que en la sala de espera
 * (34 px a 1920, frente a 40) con las líneas equilibradas, para que una frase de tres o cuatro palabras no quede
 * en renglones de dos. La reserva de tres líneas del hueco del globo usa la misma letra.
 */
const STAGE_BALLOON =
  "max-w-full [&_.geeky-balloon]:text-balance [&_.geeky-balloon]:text-[clamp(1.25rem,1.8vw,2.5rem)] [&_.geeky-balloon-slot]:text-[clamp(1.25rem,1.8vw,2.5rem)]";

/*
 * Globo en la franja del Aplausómetro (M29): a la derecha de Geeky, con un ancho fijo para que las celdas no se
 * muevan al aparecer y desaparecer la frase, y sin la reserva de cuatro líneas de las filas `md` del teléfono (la
 * franja tiene su propio alto).
 */
const METER_BALLOON =
  "[&_.geeky-balloon-slot]:min-h-0 [&_.geeky-balloon-slot]:flex-none [&_.geeky-balloon-slot]:w-[clamp(9rem,13vw,16rem)] [&_.geeky-balloon-slot]:text-[clamp(1.125rem,1.45vw,1.75rem)] [&_.geeky-balloon]:text-[clamp(1.125rem,1.45vw,1.75rem)] [&_.geeky-balloon]:text-balance";

/*
 * Sin panel, la ficha del reloj flota arriba a la derecha. Mientras hay reloj el deck reserva a su derecha el ancho
 * de la ficha más ancha («¡Tiempo!», unas 4.2 veces su cifra de 84 px a 1920) y su margen (M10): en 16:9 el slide,
 * que manda por alto, solo se corre a la izquierda y no encoge; así la ficha nunca tapa su esquina superior derecha.
 */
const DECK_PAD = "pe-[2vw]";
const DECK_PAD_CLOCK = "pe-[calc(clamp(2.75rem,4.375vw,5.25rem)*4.2+3rem)]";

/*
 * Banda de puntos del tablero a la izquierda (spec 7.5: nunca debajo del texto). La de `board--left` se apagaba al
 * 40 % del ancho (unos 820 px a 1920) y dejaba puntos detrás del título del slide, que empieza hacia los 330 px. Aquí
 * se apaga al 18 % (unos 370 px): ocupa el carril de reacciones y el margen izquierdo (V-proyector-12).
 */
const LEFT_BAND = "[--board-mask:linear-gradient(100deg,black_0,transparent_18%)]";

/** Proyector en vivo: deck, panel, ficha del reloj, carril de reacciones, medidor y barra de unión, con Geeky en su hueco. */
function LiveView({
  sessionId,
  state,
  title,
  slides,
  join,
  responses,
  teamsBanner,
  direction,
  cheer,
  meter,
  confetti,
  onConfettiDone,
}: {
  sessionId: string;
  state: PublicState;
  title: string | null;
  /** `null` mientras la versión no ha cargado. */
  slides: Slide[] | null;
  /** `null` mientras el documento de sesión no ha cargado. */
  join: { url: string; code: string } | null;
  responses: { records: ResponseRecord[]; loaded: boolean; failed: boolean };
  teamsBanner: boolean;
  direction: GeekyDirection;
  cheer: CheerState | null;
  meter: { level: number; peak: number; running: boolean } | null;
  confetti: number | null;
  onConfettiDone: () => void;
}) {
  // Un estado público anterior a la Entrega 3 no trae estos campos.
  const timer = state.timer ?? null;
  const activityEndsAtMs = state.activityEndsAtMs ?? null;
  const teams = state.teams ?? null;
  const scoreboard = state.scoreboard ?? null;
  const live = state.resultsVisible && state.liveResults;

  const current = state.currentSlideId ? slides?.find((s) => s.id === state.currentSlideId) : undefined;
  const interaction = current?.interaction ?? null;

  let results: ActivityResults | null = null;
  if (state.resultsVisible && state.activity) {
    if (!live || !responses.loaded) {
      // En vivo, hasta que llegue el primer snapshot de respuestas se muestra la instantánea publicada (evita parpadear «Sin respuestas todavía»).
      results = state.results;
    } else if (interaction) {
      const local = aggregate(interaction, responses.records, { teams: teams ?? undefined });
      // La serie «antes» de una escala solo viene en la instantánea publicada.
      const snapshot = state.results;
      results = local.type === "scale" && snapshot?.type === "scale" && snapshot.baseline ? { ...local, baseline: snapshot.baseline } : local;
    }
  }

  // Qué panel hay: de ahí salen el hueco de Geeky y la posición de la ficha del reloj.
  const ui = !scoreboard && results && state.activity ? getInteractionUi(state.activity.type) : undefined;
  const panelKind = scoreboard ? "scoreboard" : ui?.Results ? (ui.wide ? "wide" : "side") : "none";
  const meterOn = cheer !== null && meter !== null;

  // Hueco de Geeky (spec 9.10). No cambia mientras hay una señal activa: se aplica en el siguiente reposo. Dos salvedades:
  // - el hueco actual dejó de existir o ya no cabe (la tabla se cerró, se abrió un panel): Geeky no puede esperar;
  // - el margen del slide se mide un fotograma después de quedar libre (al entrar en vivo, al cerrarse un panel):
  //   una señal nacida ya con el layout libre sube al margen en cuanto llega la medida, para sonar donde debe.
  // La frase no viaja con Geeky: el director la conserva en reposo y fuera del margen no hay globo que la gaste.
  // Si Geeky llega al margen en reposo, la frase que quedó (dicha o nunca vista) se calla hasta la siguiente señal,
  // que trae otro `playKey` (spec 9.8: «en la barra no hay globo: sin frase»).
  const { ref: deckRef, gutterPx } = useDeckGutter();
  const [held, setHeld] = useState<ProjectorGeekySlot>("bar");
  const layout = { panel: panelKind, gutterPx, meter: meterOn } as const;
  const wanted = pickProjectorSlot({ ...layout, previous: held });
  const freeNow = panelKind === "none" && !meterOn;
  const [free, setFree] = useState(() => ({ on: freeNow, sinceMs: Date.now() }));
  const freeSinceMs = freeNow ? (free.on ? free.sinceMs : Date.now()) : null;
  if (free.on !== freeNow) setFree({ on: freeNow, sinceMs: freeSinceMs ?? 0 });
  const acting = direction.action !== "idle";
  const bornFree = freeSinceMs !== null && direction.cueAt !== undefined && direction.cueAt >= freeSinceMs;
  // El medidor es el centro de la pantalla mientras está: Geeky va a su franja aunque esté actuando (la señal que lo
  // acompaña, `cheerStarted`, nace con él y debe sonar allí, con su frase).
  const slot = wanted !== "meter" && acting && slotStillFits(held, layout) && !(wanted === "stage" && bornFree) ? held : wanted;
  const [quietKey, setQuietKey] = useState<number | null>(null);
  if (slot !== held) {
    setHeld(slot);
    // Llegar en reposo a un hueco con globo no resucita una frase que quedó de otra señal.
    if ((slot === "stage" || slot === "meter") && !acting) setQuietKey(direction.playKey);
  }
  const say = direction.playKey === quietKey ? null : direction.say;
  // En el margen del slide Geeky es grande y habla; en la franja del medidor es mediano y habla; en la barra y en el
  // panel es pequeño y calla.
  const geeky =
    slot === "stage" ? (
      <Geeky {...direction} say={say} size="stage" balloon="above" className={STAGE_BALLOON} />
    ) : slot === "meter" ? (
      <Geeky {...direction} say={say} size="md" balloon="end" className={METER_BALLOON} />
    ) : (
      <Geeky {...direction} size="md" balloon="none" />
    );

  const clock = timer || activityEndsAtMs !== null ? <RoomClock timer={timer} activityEndsAtMs={activityEndsAtMs} size="lg" /> : null;

  let panel: ReactNode = null;
  if (scoreboard) {
    panel = (
      <ScoreboardPanel
        title={state.slide?.title ?? current?.title ?? "Tabla de puntos"}
        scoreboard={scoreboard}
        teams={teams}
        clock={clock}
        mascot={slot === "panel" ? geeky : null}
      />
    );
  } else if (results && state.activity) {
    panel = <ResultsPanel activity={state.activity} results={results} teams={teams} clock={clock} />;
  }

  const reactions = reactionsActive(state);
  const stageCap = STAGE_CAP[state.slide?.layout ?? current?.layout ?? "content"] ?? STAGE_CAP.content;

  return (
    <div data-reactions={reactions ? "on" : "off"} data-panel={panelKind} className={`group/live ${ROOT} board--left ${LEFT_BAND} flex flex-col`}>
      <h1 className="sr-only">{title ?? "Proyector"}</h1>
      {teamsBanner ? (
        <p
          role="status"
          className="relative z-20 border-b-(length:--stroke) border-edge bg-accent px-8 py-[1.4vh] text-center font-display text-[clamp(1.75rem,2.4vw,3rem)] leading-tight font-extrabold text-on-accent font-stretch-[88%] motion-safe:animate-drop-in"
        >
          Equipos formados: mira tu teléfono
        </p>
      ) : null}
      <div className="relative flex min-h-0 flex-1">
        {/* El deck deja libre el carril de reacciones a la izquierda; a su derecha queda el margen de Geeky. */}
        <div ref={deckRef} className={`relative min-w-0 flex-1 ps-[2vw] ${clock && !panel ? DECK_PAD_CLOCK : DECK_PAD} group-data-[reactions=on]/live:ps-(--reaction-lane)`}>
          {slides ? <RevealDeck slides={slides} h={state.horizontalIndex} v={state.verticalIndex} /> : null}
          {slot === "stage" ? (
            <div
              className="pointer-events-none absolute right-0 bottom-[clamp(1rem,3vh,2.5rem)] flex justify-center pe-[2vw]"
              style={{ width: `${gutterPx}px`, "--geeky-stage": `min(${gutterPx - 24}px, ${stageCap})` } as CSSProperties}
            >
              {geeky}
            </div>
          ) : null}
        </div>
        {panel}
        {clock && !panel ? <ClockChip className="absolute right-6 top-6 z-20">{clock}</ClockChip> : null}
        <ReactionLane sessionId={sessionId} active={reactions} />
        {meterOn ? <CheerMeter level={meter.level} peak={meter.peak} running={meter.running} endsAtMs={cheer.endsAtMs} mascot={slot === "meter" ? geeky : null} /> : null}
      </div>
      {join ? (
        <JoinBar
          url={join.url}
          code={join.code}
          responses={state.activityId && state.activityPhase === "open" && !responses.failed ? responses.records.length : null}
          mascot={slot === "bar" ? geeky : null}
        />
      ) : null}
      {confetti !== null ? <Confetti effectId={confetti} pieces={48} onDone={onConfettiDone} /> : null}
    </div>
  );
}

const HEADLINE = "font-display text-[clamp(2.5rem,4.2vw,5.25rem)] leading-[1.02] font-extrabold tracking-[-0.02em] font-stretch-[80%]";

/** Pantalla completa (conectando, sesión borrada, cuenta equivocada, otro fallo, final): Geeky sobre el texto o el aviso. */
function Screen({ mascot, scenery = false, children }: { mascot: ReactNode; scenery?: boolean; children: ReactNode }) {
  return (
    <div className={`${ROOT} board--edges grid place-items-center p-8 text-center`}>
      {scenery ? <Scenery variant="projector-ended" /> : null}
      <div className="grid max-w-full justify-items-center gap-[3vh]">
        <div className="[--geeky-stage:clamp(10rem,26vh,22.5rem)]">{mascot}</div>
        {children}
      </div>
    </div>
  );
}
