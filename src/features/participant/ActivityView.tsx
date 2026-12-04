import { useEffect, useRef, useState, type ReactNode, type Ref } from "react";
import type { PublicQuizConfig, PublicState, ResponseValue } from "@geek-slides/shared";
import { Card } from "../../components/Card";
import { ErrorBanner } from "../../components/ErrorBanner";
import { Ribbon } from "../../components/Ribbon";
import { getInteractionUi } from "../../interactions/registry";
import { TYPE_LABEL } from "../../interactions/typeLabels";
import { callFunction } from "../../lib/callFunction";
import { AppError } from "../../lib/errors";
import type { RoomEvent } from "../../lib/geeky/director";
import { buzz } from "../../lib/haptics";
import { prefersReducedMotion } from "../../lib/motion";
import { newRequestId } from "../../lib/requestId";
import type { Connection } from "../sessions/usePublicState";

/** Lo que tarda un envío en parecer lento: entonces Geeky piensa. */
const SENDING_SLOW_MS = 1500;

/** Pregunta de una actividad ya cerrada: la misma medida que le dan las entradas mientras está abierta (26 px). */
const PROMPT = "font-display text-[1.625rem] leading-[1.12] font-bold font-stretch-[88%] tracking-[-0.01em] text-balance break-words";
/** Con resultados, la pregunta pasa a la línea pequeña de la tarjeta (maqueta `phone-feedback.png`): el veredicto sube. */
const PROMPT_SMALL = "text-[1.0625rem] leading-snug font-bold text-muted text-balance break-words";

/*
 * La actividad va directa sobre el tablero, como en la maqueta: la barra fija de «Enviar» lleva el color del
 * tablero y las opciones pasan por debajo. `SubmitBar` no admite clases: mientras está fija, este bloque la
 * sangra contra el margen de la página para que su línea llegue a los bordes de la pantalla.
 */
const ROOT = "grid min-w-0 gap-4 [&_[data-submit-bar][data-sticky=true]]:-mx-4 [&_[data-submit-bar][data-sticky=true]]:px-4";
/*
 * Ya respondida y sin cambios posibles: «Enviar» sigue presente y deshabilitado (spec 11.1 y su prueba), pero se
 * retira: la barra pasa a ser una fila de pie con «Solo puedes responder una vez.» a la izquierda y, a la derecha,
 * una tecla pequeña (44 px) sin relleno, sin caída ni hundido y con el texto apagado. No se lee como otra acción
 * pendiente ni como un bloque sobre la confirmación, que es la protagonista.
 */
const SETTLED =
  "[&_[data-submit-bar]]:flex [&_[data-submit-bar]]:items-center [&_[data-submit-bar]]:justify-between [&_[data-submit-bar]]:gap-3 [&_[data-submit-bar]>p]:text-left " +
  "[&_[data-submit-bar]_button]:min-h-11 [&_[data-submit-bar]_button]:w-auto [&_[data-submit-bar]_button]:shrink-0 [&_[data-submit-bar]_button]:px-4 " +
  "[&_[data-submit-bar]_button]:text-base [&_[data-submit-bar]_button]:bg-transparent [&_[data-submit-bar]_button]:border-line " +
  "[&_[data-submit-bar]_button]:text-muted [&_[data-submit-bar]_button]:shadow-none [&_[data-submit-bar]_button]:translate-y-0";

/** Confirmación (spec 7.6): bloque `success` con tinta y ✓ en disco de tinta. Es el estado, no un aviso pasajero. */
function Confirmation({ children, ref }: { children: string; ref?: Ref<HTMLParagraphElement> }) {
  return (
    <p
      ref={ref}
      role="status"
      className="flex items-center gap-3 rounded-key border-(length:--stroke) border-edge bg-success px-4 py-3 text-lg font-bold text-on-success motion-safe:animate-drop-in"
    >
      <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-full bg-on-success font-extrabold text-success motion-safe:animate-stamp">
        ✓
      </span>
      <span>{children}</span>
    </p>
  );
}

/** Texto de la cinta: el tipo de actividad; en un quiz, sus puntos o que la respuesta ya se reveló. */
function ribbonOf(activity: NonNullable<PublicState["activity"]>, revealed: boolean): { text: string; tone: "accent" | "success" } | null {
  if (activity.type !== "quiz") {
    const text = TYPE_LABEL[activity.type] as string | undefined;
    return text ? { text, tone: "accent" } : null;
  }
  if (revealed) return { text: "Quiz · respuesta revelada", tone: "success" };
  // Un estado público antiguo puede no traer los puntos.
  const points = (activity.config as Partial<PublicQuizConfig>).points;
  return { text: typeof points === "number" ? `Quiz · ${points} puntos` : "Quiz", tone: "accent" };
}

/**
 * Actividad del slide actual en el teléfono (spec 11.1). La página la monta con `key` = id de la actividad.
 * Mientras está abierta: la cinta con el tipo, la entrada y, al enviar, la línea de estado. Cerrada: la
 * pregunta y «La actividad se cerró». Debajo, los resultados cuando el presentador los publica; con ellos la
 * pregunta pasa a la línea pequeña de su tarjeta y, en un quiz revelado, la cinta ya dice que se cerró: Geeky va
 * justo bajo la cinta y el veredicto sube (maqueta `phone-feedback.png`).
 * - Un envío fallido trae su aviso a la vista, como la confirmación: la barra fija de «Enviar» lo dejaría debajo.
 * - `own` es la respuesta propia que se conoce: la recién enviada en esta pestaña o la que trae el servidor.
 * - `mascot` es la fila de estado de Geeky (spec 9.10): va tras la línea de estado y antes de los resultados,
 *   hermana del `role="status"` y nunca dentro. No se pinta mientras la persona tiene delante la actividad
 *   abierta sin responder: ahí la pantalla es la pregunta, las opciones y «Enviar».
 * - `onSent` avisa a la página de lo enviado (el veredicto del quiz no espera a la instantánea del servidor) y
 *   `emit` lleva al director de Geeky el envío lento, la respuesta aceptada y el fallo. Nada de eso lleva la
 *   respuesta.
 */
export function ActivityView({
  state,
  sessionId,
  connection,
  own,
  teamId,
  mascot,
  onSent,
  emit,
}: {
  state: PublicState;
  sessionId: string;
  connection: Connection;
  own: ResponseValue | null;
  teamId: string | null;
  mascot?: ReactNode;
  onSent(value: ResponseValue): void;
  emit(...events: RoomEvent[]): void;
}) {
  const [pending, setPending] = useState(false);
  /** Envíos aceptados en esta pestaña: cada uno trae la confirmación a la vista. */
  const [sentTurn, setSentTurn] = useState(0);
  const [failure, setFailure] = useState<string | null>(null);
  // Mismo requestId al reintentar el mismo valor tras un fallo; uno nuevo si el valor cambia.
  const attemptRef = useRef<{ key: string; requestId: string } | null>(null);
  const confirmation = useRef<HTMLParagraphElement>(null);
  const root = useRef<HTMLElement>(null);
  // Un envío puede resolverse cuando la actividad ya no está en pantalla: entonces Geeky no reacciona.
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  const phase = state.activityPhase;
  const latestPhase = useRef(phase);
  latestPhase.current = phase;

  // Envío lento: a los 1500 ms de pendiente Geeky piensa. Si la respuesta llega antes, no pasa nada.
  useEffect(() => {
    if (!pending) return;
    const timer = setTimeout(() => emit({ type: "sendingSlow" }), SENDING_SLOW_MS);
    return () => clearTimeout(timer);
  }, [pending, emit]);

  // La confirmación se trae a la vista (la barra de «Enviar» puede haberla dejado bajo el borde). Con movimiento
  // reducido el desplazamiento es instantáneo; donde `scrollIntoView` no existe (jsdom) no se hace nada.
  useEffect(() => {
    if (sentTurn === 0) return;
    confirmation.current?.scrollIntoView?.({ block: "nearest", behavior: prefersReducedMotion() ? "auto" : "smooth" });
  }, [sentTurn]);

  // Lo mismo con el aviso de un envío fallido: sin esto queda bajo la barra fija y la persona cree que respondió.
  useEffect(() => {
    if (failure === null) return;
    root.current?.querySelector('[role="alert"]')?.scrollIntoView?.({ block: "nearest", behavior: prefersReducedMotion() ? "auto" : "smooth" });
  }, [failure]);

  const activity = state.activity;
  if (!activity || !state.activityId) return null;
  const ui = getInteractionUi(activity.type);
  if (!ui?.MobileInput) return <p className="font-display text-xl font-bold">Este tipo de actividad estará disponible pronto</p>;
  const { MobileInput, Results } = ui;
  const teams = state.teams ?? null;
  const results = state.results ?? null;

  const open = phase === "open";
  const sent = sentTurn > 0;
  const answered = own !== null;
  const done = sent || answered;

  async function submit(value: ResponseValue) {
    if (pending || !activity) return;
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
      setSentTurn((turn) => turn + 1);
      onSent(value);
      if (alive.current) {
        buzz("sent");
        emit({ type: "responseAccepted", editable: activity.allowUpdate && latestPhase.current === "open" });
      }
    } catch (err) {
      const e = err instanceof AppError ? err : new AppError("UNAVAILABLE");
      setFailure(e.message);
      // El aviso lleva el motivo; Geeky solo acusa el tropiezo.
      if (alive.current) emit({ type: "error" });
    } finally {
      setPending(false);
    }
  }

  const revealed = results?.type === "quiz";
  const ribbon = ribbonOf(activity, revealed);
  // Geeky solo acompaña cuando ya no se está respondiendo (o cuando el envío falló y hay un aviso a su lado).
  const showMascot = pending || done || failure !== null || !open;
  // Cerrada con resultados: la pregunta va pequeña en la tarjeta de resultados, no como titular.
  const promptInResults = !open && results !== null && Boolean(Results);
  const settled = open && done && !activity.allowUpdate;

  return (
    <section ref={root} className={settled ? `${ROOT} ${SETTLED}` : ROOT}>
      {/* Al revelarse el quiz la cinta cambia de texto y de color: entra con `rise` (spec 8.5). */}
      {ribbon ? (
        <Ribbon tone={ribbon.tone} className={ribbon.tone === "success" ? "motion-safe:animate-rise" : ""}>
          {ribbon.text}
        </Ribbon>
      ) : null}
      {open ? (
        <MobileInput
          activity={activity}
          disabled={pending || connection !== "live" || (done && !activity.allowUpdate)}
          onSubmit={(v) => void submit(v)}
          teams={teams}
          teamId={teamId}
          answered={done}
          own={own}
        />
      ) : promptInResults ? null : (
        <h2 className={PROMPT}>{activity.prompt}</h2>
      )}
      {open ? <ErrorBanner message={failure} /> : null}
      {open ? (
        pending ? (
          <p role="status" className="font-semibold text-muted">
            Enviando…
          </p>
        ) : sent ? (
          <Confirmation ref={confirmation}>Respuesta recibida</Confirmation>
        ) : answered ? (
          <Confirmation>Ya respondiste</Confirmation>
        ) : null
      ) : phase === "closed" && !revealed ? (
        // En un quiz revelado la cinta «Quiz · respuesta revelada» ya lo dice.
        <p className="font-semibold text-muted">La actividad se cerró</p>
      ) : null}
      {showMascot && mascot ? <div className="flex min-w-0">{mascot}</div> : null}
      {results && Results ? (
        <Card className={promptInResults ? "grid gap-3" : ""}>
          {/* El quiz la pone él mismo entre el veredicto y las barras: el veredicto queda arriba (V-telefono-2). */}
          {promptInResults && !revealed ? <p className={PROMPT_SMALL}>{activity.prompt}</p> : null}
          <Results results={results} activity={activity} own={own} teams={teams} caption={promptInResults && revealed ? activity.prompt : undefined} />
        </Card>
      ) : null}
    </section>
  );
}
