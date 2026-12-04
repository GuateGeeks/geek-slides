import type { ReactNode } from "react";
import type { PublicState, ResponseValue, Team } from "@geek-slides/shared";
import { Card } from "../../components/Card";
import { Countdown } from "../../components/Countdown";
import { Scenery } from "../../components/Scenery";
import { TimerFuse } from "../../components/TimerFuse";
import type { RoomEvent } from "../../lib/geeky/director";
import { pickClock } from "../../lib/pickClock";
import { isServerClockSettled } from "../../lib/serverClock";
import { quickStatusActive, reactionsActive } from "../../lib/roomFeatures";
import { useNow } from "../../lib/useNow";
import { Scoreboard } from "../projector/Scoreboard";
import type { Connection } from "../sessions/usePublicState";
import { ActivityView } from "./ActivityView";
import { ClapCard } from "./ClapCard";
import { hasPhoneContent, isHintSlide } from "./liveLayout";
import { QuickStatusRow } from "./QuickStatusRow";
import { ReactionBar } from "./ReactionBar";
import { SlideCard } from "./SlideCard";
import { TeamBadge } from "./TeamBadge";
import type { PhoneGeekySlot } from "./usePhoneGeeky";

/*
 * Hueco de Geeky en un slide sin actividad (spec 9.10, ajustado a la maqueta). Va como hermano tras la tarjeta del
 * slide, siempre en el mismo sitio del árbol, para que pasar de un slide a otro no vuelva a montar a Geeky:
 * - Slide sin nada que hacer en el teléfono (la pantalla más frecuente de la charla): escenario que ocupa el alto
 *   libre, con Geeky centrado y su globo debajo, y dos bloques de escenografía quietos en los bordes. Los bloques
 *   se anclan a una capa que llega a los bordes de la pantalla y se recortan al escenario: nunca quedan bajo un texto.
 *   En un teléfono bajo, sin escenografía ni alto mínimo: Geeky en fila, centrado.
 * - Slide con contenido o con la tabla de puntos: fila compacta `[Geeky][globo]` bajo la tarjeta.
 */
const STAGE = "relative grid flex-1 place-items-center min-h-72";
const STAGE_SHORT = "grid flex-1 place-items-center";
const ROW = "flex min-w-0";

/**
 * Vista en vivo del teléfono (spec 11.1). Devuelve sus piezas como hijos directos de la columna de la página,
 * en este orden: cabecera fija, tarjeta del aplauso (solo durante una ronda), tarjeta del slide, Geeky, actividad,
 * tabla de puntos, fila «Avisar al presentador», «Tu misión» y, al final, la barra de reacciones.
 * - Con una actividad la pantalla es la actividad: la tarjeta del slide solo aparece si trae instrucciones para el
 *   teléfono, y sin su cinta (una sola cinta y un solo titular por pantalla, como en la maqueta).
 * - `mascot` es el único `<Geeky>` de la página y `slot` dice a qué hueco va (spec 9.10): el escenario o la fila
 *   de slide, la fila de estado de la actividad o la del aplauso. Mientras se responde una actividad no hay Geeky.
 *   `short` (teléfono bajo, decidido al montar la página) quita el alto mínimo y la escenografía del escenario.
 * - Sin `uid` no se dibuja nada que escriba en nombre de la persona: ni barra, ni fila, ni tarjeta de aplauso.
 * - La barra de reacciones nunca convive con un botón «Enviar» ni con el botón de aplauso (spec 10.3): los
 *   localizadores de «Enviar» casan por subcadena y cada tecla se llama «Enviar reacción: …».
 */
export function LiveView({
  state,
  sessionId,
  uid,
  connection,
  own,
  teamId,
  missionOpen,
  onMissionToggle,
  slot,
  mascot,
  short = false,
  onSent,
  emit,
}: {
  state: PublicState;
  sessionId: string;
  uid: string | null;
  connection: Connection;
  own: ResponseValue | null;
  teamId: string | null;
  missionOpen: boolean;
  onMissionToggle(open: boolean): void;
  slot: PhoneGeekySlot;
  mascot: ReactNode;
  short?: boolean;
  onSent(value: ResponseValue): void;
  emit(...events: RoomEvent[]): void;
}) {
  // Un estado público anterior a esta entrega no trae estos campos.
  const slide = state.slide ?? null;
  const teams = state.teams ?? null;
  const timer = state.timer ?? null;
  const activityEndsAtMs = state.activityEndsAtMs ?? null;
  const scoreboard = state.scoreboard ?? null;
  const cheer = state.cheer ?? null;
  const hasClock = timer !== null || activityEndsAtMs !== null;
  const team = teams && teamId ? teams.find((t) => t.id === teamId) : undefined;
  const hasActivity = Boolean(state.activity && state.activityId);
  // Un `phone` sin texto ni enlaces https no muestra nada: cuenta como slide sin `phone`.
  const hasPhone = hasPhoneContent(state);
  // Ni actividad, ni contenido, ni tabla: se manda a mirar la pantalla principal (la tabla ya está aquí, spec 10.7).
  const hint = isHintSlide(state);
  // El hueco «cheer» lo decide el mismo gancho que usan el proyector y el panel: hay una ronda en curso.
  const clapping = slot === "cheer" && cheer !== null;
  // Con una ronda en el estado y el reloj de servidor aún sin asentar no se sabe si la ronda sigue: la barra espera
  // (como mucho 3 s) en vez de aparecer y desaparecer al recargar a mitad de ronda. `useCheerRunning`, en la página,
  // vuelve a pintar cuando el reloj se asienta.
  const cheerUnknown = cheer !== null && !isServerClockSettled();
  const slideMascot = slot === "slide" ? mascot : null;
  const stage = hint ? (short ? STAGE_SHORT : STAGE) : ROW;
  return (
    <>
      {team || hasClock ? (
        <LiveHeader teams={teams} teamId={teamId} timer={timer} activityEndsAtMs={activityEndsAtMs} timeLimitSeconds={state.activity?.timeLimitSeconds ?? null} />
      ) : null}
      {clapping && uid ? <ClapCard sessionId={sessionId} uid={uid} cheer={cheer} mascot={mascot} /> : null}
      {slide && (!hasActivity || hasPhone) ? (
        <SlideCard slide={slide} hint={hint} ribbon={!hasActivity} slideId={state.currentSlideId} />
      ) : !slide && hint ? (
        <p className="font-display text-2xl font-bold font-stretch-[90%]">Mira la pantalla principal</p>
      ) : null}
      {slideMascot ? (
        <div data-geeky-slot={hint ? "stage" : "row"} className={stage}>
          {hint && !short ? (
            // Capa de la escenografía: llega a los bordes de la pantalla y recorta los bloques al escenario. En una
            // columna centrada (pantalla ancha) no hay borde por el que salirse: no se pinta.
            <div className="absolute inset-y-0 -inset-x-4 sm:hidden">
              <Scenery variant="phone-ended" />
            </div>
          ) : null}
          {slideMascot}
        </div>
      ) : null}
      {hasActivity ? (
        <ActivityView
          key={state.activityId}
          state={state}
          sessionId={sessionId}
          connection={connection}
          own={own}
          teamId={teamId}
          mascot={slot === "status" ? mascot : null}
          onSent={onSent}
          emit={emit}
        />
      ) : null}
      {scoreboard ? (
        // La región viva de la página no debe leer la tabla entera cada vez que el presentador la actualiza.
        <div aria-live="off" className="motion-safe:animate-rise">
          <Card>
            <Scoreboard scoreboard={scoreboard} teams={teams} ownTeamId={teamId} />
          </Card>
        </div>
      ) : null}
      {uid && quickStatusActive(state) ? <QuickStatusRow sessionId={sessionId} uid={uid} h={state.horizontalIndex} v={state.verticalIndex} /> : null}
      {team ? <MissionCard team={team} open={missionOpen} onToggle={onMissionToggle} /> : null}
      {uid && reactionsActive(state) && state.activityPhase !== "open" && !clapping && !cheerUnknown ? <ReactionBar sessionId={sessionId} uid={uid} /> : null}
    </>
  );
}

/**
 * Cabecera fija de la vista en vivo: la pegatina del equipo a la izquierda y el reloj de la sala a la derecha,
 * sobre `surface` opaco con una línea debajo; bajo la fila, la mecha cuando se conoce el total del reloj.
 * El reloj cambia cada segundo: la cabecera queda fuera de la región viva de la página. Es una hoja con su
 * propio `useNow`, para que elegir el reloj no vuelva a pintar el resto de la vista; es un solo componente con
 * o sin reloj, para que la pegatina no se vuelva a montar (ni a estampar) cuando el cronómetro aparece o se va.
 */
function LiveHeader({
  teams,
  teamId,
  timer,
  activityEndsAtMs,
  timeLimitSeconds,
}: {
  teams: Team[] | null;
  teamId: string | null;
  timer: NonNullable<PublicState["timer"]> | null;
  activityEndsAtMs: number | null;
  timeLimitSeconds: number | null;
}) {
  // Sin reloj no hay nada que volver a elegir: basta un pintado por minuto.
  const now = useNow(timer !== null || activityEndsAtMs !== null ? 250 : 60_000);
  // Una sola elección (`pickClock`) para la cifra y para la mecha.
  const clock = pickClock(timer, activityEndsAtMs, now);
  const totalSec = clock === null ? null : clock.kind === "timer" ? (timer?.totalSec ?? null) : timeLimitSeconds;
  return (
    // Si es lo primero de la página queda pegada bajo la barra de «Geek Slides», sin el margen de `Layout`.
    <header aria-live="off" className="sticky top-0 z-10 -mx-4 bg-surface first:-mt-6">
      <div className="flex min-h-[3.875rem] items-center justify-between gap-3 border-b-(length:--stroke-quiet) border-line px-4 py-1.5">
        <TeamBadge teams={teams} teamId={teamId} />
        {clock ? (
          // Ficha del reloj (spec 8.4): en calma el reloj solo pinta la cifra y la ficha pone la pastilla; en los
          // demás estados el reloj pinta la suya y esta se retira. El borde existe siempre: nada se mueve.
          <div className="ml-auto inline-flex shrink-0 rounded-full border-(length:--stroke-quiet) border-transparent has-[[data-state=ok]]:border-line-strong has-[[data-state=ok]]:bg-surface-2">
            <Countdown endsAtMs={clock.endsAtMs} />
          </div>
        ) : null}
      </div>
      {clock ? <TimerFuse endsAtMs={clock.endsAtMs} totalSec={totalSec} /> : null}
    </header>
  );
}

function MissionCard({ team, open, onToggle }: { team: Team; open: boolean; onToggle(open: boolean): void }) {
  return (
    <details open={open} onToggle={(e) => onToggle(e.currentTarget.open)} className="group rounded-card border-(length:--stroke-quiet) border-line bg-surface text-fg">
      <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 rounded-card px-5 py-3 font-display text-lg font-bold font-stretch-[90%] focus-visible:focus-ring [&::-webkit-details-marker]:hidden">
        <span className="flex items-center gap-2">
          <span aria-hidden="true" className="size-2.5 rounded-full bg-accent" />
          Tu misión
        </span>
        <span aria-hidden="true" className="text-accent-fg motion-safe:transition-transform motion-safe:duration-(--duration-fast) motion-safe:ease-standard group-open:rotate-180">
          ▾
        </span>
      </summary>
      <p className="px-5 pb-5 text-[1.0625rem] leading-relaxed break-words whitespace-pre-line">{team.mission}</p>
    </details>
  );
}
