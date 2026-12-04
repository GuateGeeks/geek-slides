import { useEffect, useState } from "react";
import { Navigate, useParams } from "react-router";
import type { ResponseValue } from "@geek-slides/shared";
import { Button } from "../../components/Button";
import { Card } from "../../components/Card";
import { Chip } from "../../components/Chip";
import { Confetti } from "../../components/Confetti";
import { ErrorBanner } from "../../components/ErrorBanner";
import { Scenery } from "../../components/Scenery";
import { Geeky, type GeekyProps } from "../../components/geeky/Geeky";
import { useRoomEffect } from "../../lib/useRoomEffect";
import { useAuthUser } from "../auth/useAuthUser";
import { usePublicState } from "../sessions/usePublicState";
import { BAR_CHIP, isHintSlide, isShortViewport } from "./liveLayout";
import { LiveView } from "./LiveView";
import { startPresence } from "./presence";
import { useOwnMember } from "./useOwnMember";
import { useOwnResponse } from "./useOwnResponse";
import { usePhoneGeeky, type PhoneGeekySlot } from "./usePhoneGeeky";
import { WaitingRoom } from "./WaitingRoom";

/*
 * Tablero de la página (spec 7.5): cubre el margen de `Layout` (`px-4 py-6`) para que la banda de puntos, la
 * cabecera fija y la barra de reacciones lleguen a los bordes, y es una columna flex (no una rejilla, donde un
 * elemento `sticky` no saldría de su fila) con el alto de la pantalla menos la barra de «Geek Slides» (3.75rem):
 * así la barra de reacciones y la pista de la sala de espera quedan abajo aunque el contenido sea corto.
 */
const COLUMN =
  "board -mx-4 -my-6 flex min-h-[calc(100vh-3.75rem)] flex-col gap-4 px-4 py-6 supports-[height:100dvh]:min-h-[calc(100dvh-3.75rem)]";
/** Banda de puntos arriba; en pantallas anchas se apaga hacia los lados para no cortarse en el borde de la columna (como en /join). */
const PAGE = `${COLUMN} sm:[--board-mask:radial-gradient(ellipse_60%_24rem_at_50%_0,black,transparent)]`;
/** Con una actividad abierta la pantalla es la pregunta: sin puntos detrás del texto. */
const PAGE_PLAIN = `${COLUMN} [--board-mask:linear-gradient(transparent,transparent)]`;
/** Bloque héroe (spec 9.10): Geeky primero, centrado y a 2rem del borde (1.5rem del tablero más este margen). */
const HERO = "grid justify-items-center gap-3 pt-2";
/** Pantalla final: el bloque se centra en el alto libre (sin un vacío debajo) y la escenografía lo sigue. */
const ENDED = "flex flex-1 flex-col justify-center-safe gap-4";

/*
 * Propiedades de Geeky en cada hueco (spec 9.10). Con el globo debajo, este se monta sobre el 16 % inferior de
 * la caja, que está vacío (el tema no lo hace: sale de aquí, con el token del tamaño de cada hueco).
 * En las filas `[Geeky][globo]` los anteojos ocupan la franja central de la caja cuadrada: la caja se recorta un
 * 25 % arriba y abajo y el globo reserva dos líneas en vez de cuatro, para que un Geeky callado no deje un hueco
 * muerto de 100 px (la frase más larga ocupa una línea más mientras dura).
 */
const SLOT: Record<Exclude<PhoneGeekySlot, null>, GeekyProps> = {
  hero: { size: "lg", balloon: "below", className: "gap-1.5 [&>.geeky-stage]:mb-[calc(var(--geeky-lg)*-0.16)]" },
  lobby: { size: "xl", balloon: "below", interactive: true, ambient: "calm", className: "gap-1.5 [&>.geeky-stage]:mb-[calc(var(--geeky-xl)*-0.16)]" },
  slide: {
    size: "md",
    balloon: "end",
    className: "w-full [&>.geeky-stage]:my-[calc(var(--geeky-md)*-0.25)] [&>.geeky-balloon-slot]:[min-block-size:calc(2*1.3em+1.25rem)]",
  },
  cheer: {
    size: "md",
    balloon: "end",
    className: "w-full [&>.geeky-stage]:my-[calc(var(--geeky-md)*-0.25)] [&>.geeky-balloon-slot]:[min-block-size:calc(2*1.3em+1.25rem)]",
  },
  status: {
    size: "sm",
    balloon: "end",
    className: "w-full [&>.geeky-stage]:my-[calc(var(--geeky-sm)*-0.25)] [&>.geeky-balloon-slot]:[min-block-size:calc(2*1.3em+1.25rem)]",
  },
};
/** Escenario de un slide sin nada que hacer en el teléfono (ver `LiveView`): Geeky grande y centrado, como el héroe. */
const SLIDE_STAGE: GeekyProps = SLOT.hero;

/**
 * Aviso de conexión perdida: ficha `warning` con tinta. El glifo es decorativo y está quieto.
 * En la sala de espera va en la línea de la barra «Geek Slides», en el sitio de la ficha «Conectado» (`BAR_CHIP`).
 */
function Reconnecting({ className = "flex min-h-9" }: { className?: string }) {
  return (
    <p role="status" className={className}>
      <Chip tone="warning">
        <span aria-hidden="true">⟳</span>Reconectando…
      </Chip>
    </p>
  );
}

/**
 * Página del teléfono durante una sesión (spec 11.1). Decide la pantalla con sus retornos tempranos (sin acceso,
 * sesión borrada, conectando o con error, terminada, sala de espera, en vivo) y crea el único `<Geeky>`, que
 * entrega al hueco que toca (`usePhoneGeeky`). El confeti de «Celebrar» vive aquí, no en la vista en vivo.
 */
export function ParticipantPage() {
  const { sessionId = "" } = useParams();
  const { user } = useAuthUser();
  const uid = user?.uid ?? null;
  const { state, connection, error, retry } = usePublicState(sessionId);
  const activityId = state?.activityId ?? null;
  const stored = useOwnResponse(sessionId, activityId, uid);
  const { teamId, alias, loaded: memberLoaded } = useOwnMember(sessionId, uid);
  // «Tu misión» se abre la primera vez; si la persona la cierra, sigue cerrada al cambiar de slide o actividad.
  const [missionOpen, setMissionOpen] = useState(true);
  // Teléfono bajo: se decide una vez, al montar (como en /join).
  const [short] = useState(isShortViewport);
  // Lo último que esta pestaña envió: el veredicto del quiz no espera a la instantánea de la respuesta propia.
  const [lastSent, setLastSent] = useState<{ activityId: string; value: ResponseValue } | null>(null);
  const [celebration, setCelebration] = useState<number | null>(null);

  const sentHere = lastSent !== null && lastSent.activityId === activityId ? lastSent.value : null;
  const own = sentHere ?? stored;
  // La opción propia solo existe en un quiz.
  const ownOptionId = state?.activity?.type === "quiz" && own !== null && "optionIds" in own ? (own.optionIds[0] ?? null) : null;

  const { direction, emit, slot } = usePhoneGeeky({
    state,
    connection,
    errorCode: error?.code ?? null,
    ownOptionId,
    answered: own !== null,
    teamId,
    memberLoaded,
  });
  // «Celebrar»: confeti y Geeky comparten un solo disparo (spec 10.6).
  useRoomEffect(state, (effect) => {
    setCelebration(effect.id);
    emit({ type: "celebrate" });
  });

  useEffect(() => (uid ? startPresence(sessionId, uid) : undefined), [sessionId, uid]);

  if (error?.code === "FORBIDDEN" || slot === null) return <Navigate to="/join" replace />;

  // Un solo Geeky por pantalla, con las propiedades de su hueco. Solo el de la sala de espera se puede tocar.
  const props = slot === "slide" && state && isHintSlide(state) && !short ? SLIDE_STAGE : SLOT[slot];
  const mascot = <Geeky {...direction} {...props} onPoke={slot === "lobby" ? (count, total) => emit({ type: "poked", count, total }) : undefined} />;

  if (error?.code === "SESSION_ENDED") {
    return (
      <section aria-live="polite" className={PAGE}>
        <div className={HERO}>
          {mascot}
          <p role="status" className="text-center font-display text-2xl font-bold font-stretch-[90%] text-balance">
            La sesión ya no existe
          </p>
        </div>
      </section>
    );
  }

  const answering = state?.status === "live" && state.activityPhase === "open";
  const lobby = state?.status === "lobby";
  return (
    <>
      {celebration !== null ? <Confetti effectId={celebration} pieces={24} onDone={() => setCelebration(null)} /> : null}
      <section aria-live="polite" className={answering ? PAGE_PLAIN : PAGE}>
        {connection === "offline" ? <Reconnecting className={lobby ? `${BAR_CHIP} flex` : undefined} /> : null}
        {state && error ? (
          // Falló el oyente con el estado ya leído: el aviso va arriba y reacciona el Geeky del hueco actual.
          <>
            <ErrorBanner message={error.message} />
            <Button variant="ghost" onClick={retry}>
              Reintentar
            </Button>
          </>
        ) : null}
        {!state ? (
          <div className={HERO}>
            {mascot}
            {error ? (
              <div className="grid w-full gap-4 pb-(--drop-sm)">
                <ErrorBanner message={error.message} />
                <Button variant="ghost" onClick={retry}>
                  Reintentar
                </Button>
              </div>
            ) : connection !== "offline" ? (
              <p role="status" className="text-lg font-semibold text-muted">
                Conectando…
              </p>
            ) : null}
          </div>
        ) : state.status === "ended" ? (
          <div className={ENDED}>
            <div className={`relative ${HERO}`}>
              {/*
                Los bloques se salen por los bordes de la pantalla: en una columna centrada (pantalla ancha) no se
                pintan. Su capa se ancla al héroe (no a la página), para que sigan a Geeky cuando el bloque se centra.
              */}
              <div className="absolute -inset-x-4 -top-6 h-80 sm:hidden">
                <Scenery variant="phone-ended" />
              </div>
              {mascot}
            </div>
            <Card>
              <p className="font-display text-2xl leading-tight font-bold font-stretch-[90%] text-balance motion-safe:animate-rise">La sesión terminó. ¡Gracias por participar!</p>
            </Card>
          </div>
        ) : state.status === "lobby" ? (
          <WaitingRoom alias={alias} timer={state.timer ?? null} connection={connection} teams={state.teams ?? null} teamId={teamId} mascot={mascot} />
        ) : (
          <LiveView
            state={state}
            sessionId={sessionId}
            uid={uid}
            connection={connection}
            own={own}
            teamId={teamId}
            missionOpen={missionOpen}
            onMissionToggle={setMissionOpen}
            slot={slot}
            mascot={mascot}
            short={short}
            onSent={(value) => {
              if (activityId !== null) setLastSent({ activityId, value });
            }}
            emit={emit}
          />
        )}
      </section>
    </>
  );
}
