import { useRef, type ReactNode } from "react";
import type { PublicState, Team } from "@geek-slides/shared";
import { Card } from "../../components/Card";
import { Chip } from "../../components/Chip";
import { Countdown } from "../../components/Countdown";
import { Scenery } from "../../components/Scenery";
import type { Connection } from "../sessions/usePublicState";
import { FIT_BALLOON, useFitBalloon } from "./fitBalloon";
import { BAR_CHIP } from "./liveLayout";
import { TeamBadge } from "./TeamBadge";

/*
 * Ficha del reloj «Empezamos en» (spec 8.4): en calma el reloj solo pinta la cifra y la tarjeta pone la pieza
 * `surface-2` con borde `line-strong`; en los demás estados el reloj pinta su propia pastilla y la tarjeta se
 * retira (el borde existe siempre y solo cambia de color: nada se mueve). Como en la maqueta, la etiqueta va a
 * la izquierda y la cifra a la derecha: el reloj ocupa todo el ancho y pasa de columna a fila.
 */
const START_CARD =
  "rounded-[calc(0.4em+var(--stroke-quiet))] border-(length:--stroke-quiet) border-transparent text-[length:clamp(2.75rem,4.375vw,5.25rem)] " +
  "has-[[data-state=ok]]:border-line-strong has-[[data-state=ok]]:bg-surface-2 " +
  "[&>[role=timer]]:flex [&>[role=timer]]:w-full [&>[role=timer]]:flex-row [&>[role=timer]]:justify-between [&>[role=timer]]:px-[0.4em]";

/*
 * Las piezas 4 y 5 de la escenografía (cruz menta y barra rosa) caen en la franja del globo: mientras se ve, se
 * desvanecen con él (solo opacidad, con su duración; sin transición con movimiento reducido).
 */
const BITS_UNDER_BALLOON =
  "has-[[data-geeky-balloon][data-visible=true]]:[&_[data-scenery]>:nth-child(n+4)]:opacity-0 " +
  "motion-safe:[&_[data-scenery]>[data-bit]]:transition-opacity motion-safe:[&_[data-scenery]>[data-bit]]:duration-(--duration-base)";

/**
 * Sala de espera del teléfono (spec 11.1, `phone-waiting.png`). La ficha «Conectado» va en la línea de la barra
 * «Geek Slides», a la derecha, como en la maqueta (`BAR_CHIP`, fuera del flujo). Debajo, anclados arriba como en la
 * maqueta (centrados dejaban unos 380 px de puntos vacíos entre la barra y Geeky): el Geeky héroe de la sala
 * (`mascot`: lo crea la página, es tocable), el título, el alias, la tarjeta del equipo si ya lo hay, la línea de
 * espera con su indicador quieto y el cronómetro «Empezamos en». El aire sobrante queda abajo, antes de la pista.
 * - El globo reparte la frase en líneas parejas y mide su línea más larga (`useFitBalloon`): no queda medio vacío.
 * - La ficha «Conectado» solo existe con conexión: sin ella manda el aviso «Reconectando…» de la página, en el mismo
 *   sitio y también fuera del flujo, así que Geeky no salta. Es texto normal dentro de la región viva: al volver la
 *   conexión, un lector de pantalla la oye.
 * - La escenografía (dos bloques y tres piezas de confeti quietas) se ancla al bloque del héroe, en una capa que
 *   llega a los bordes de la pantalla y sigue a Geeky. A menos de 380 px la cruz menta quedaría bajo el globo: no se
 *   pinta. Con el globo a la vista, las dos piezas de su franja (la cruz menta y la barra rosa) se apartan con él:
 *   una pieza a medio tapar se leía como una mancha.
 */
export function WaitingRoom({
  alias,
  timer,
  connection,
  teams,
  teamId,
  mascot,
}: {
  alias: string | null;
  timer: PublicState["timer"];
  connection: Connection;
  teams: Team[] | null;
  teamId: string | null;
  mascot: ReactNode;
}) {
  const team = teams && teamId ? teams.find((t) => t.id === teamId) : undefined;
  const stage = useRef<HTMLDivElement>(null);
  useFitBalloon(stage);
  return (
    <div className="flex flex-1 flex-col gap-4">
      {connection === "live" ? (
        <div className={`${BAR_CHIP} flex`}>
          <Chip dot="success">Conectado</Chip>
        </div>
      ) : null}
      <div className="flex flex-1 flex-col justify-start gap-4">
        <div className={`relative grid gap-2 ${BITS_UNDER_BALLOON}`}>
          {/*
            Capa de la escenografía, anclada al héroe: empieza 4.75rem por encima de la caja de Geeky (las medidas de
            la maqueta cuentan desde el tablero). En una columna centrada (pantalla ancha) no hay borde de pantalla por
            el que salirse: no se pinta.
          */}
          <div className="absolute -inset-x-4 -top-19 h-88 sm:hidden max-[380px]:[&_[data-scenery]>:nth-child(4)]:hidden">
            <Scenery variant="phone-lobby" />
          </div>
          <div ref={stage} className={`flex justify-center ${FIT_BALLOON}`}>
            {mascot}
          </div>
          <div className="grid gap-2">
            <h1 className="font-display text-5xl leading-[0.95] font-extrabold tracking-[-0.02em] text-balance font-stretch-[80%] motion-safe:animate-rise">¡Ya estás dentro!</h1>
            {alias ? (
              <p className="text-lg text-muted">
                Entraste como <strong className="font-bold break-words text-fg">{alias}</strong>
              </p>
            ) : null}
          </div>
        </div>
        {team ? (
          <Card className="grid gap-2.5 motion-safe:animate-drop-in">
            <div className="flex items-center justify-between gap-3">
              <span className="shrink-0 text-[0.9375rem] leading-none font-bold text-muted">Tu equipo</span>
              <TeamBadge teams={teams} teamId={teamId} />
            </div>
            <p className="text-[1.0625rem] leading-[1.35] break-words whitespace-pre-line">{team.mission}</p>
          </Card>
        ) : null}
        <p className="flex items-center gap-3 font-semibold">
          {/* Tres pasos, quietos: el primero ya está dado. */}
          <span aria-hidden="true" className="inline-flex shrink-0 gap-[0.3125rem] rounded-full bg-well px-[0.5625rem] py-[0.4375rem]">
            <i className="size-[0.5625rem] rounded-full bg-success" />
            <i className="size-[0.5625rem] rounded-full bg-line-strong" />
            <i className="size-[0.5625rem] rounded-full bg-line-strong" />
          </span>
          Esperando a que empiece la presentación
        </p>
        {timer ? (
          // El cronómetro cambia cada segundo: fuera de la región viva de la página.
          <div aria-live="off" className={START_CARD}>
            <Countdown endsAtMs={timer.endsAtMs} size="lg" label="Empezamos en" />
          </div>
        ) : null}
      </div>
      <p className="pt-3.5 text-center text-[0.9375rem] text-muted">Mientras tanto, toca a Geeky.</p>
    </div>
  );
}
