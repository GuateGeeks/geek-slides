import { useEffect, useRef, useState } from "react";
import { QUICK_STATUSES, type QuickStatus, type QuickStatusValue } from "@geek-slides/shared";
import { QUICK_STATUS_LABELS } from "../../lib/live";
import { createQuickStatusSender, useOwnQuickStatus } from "./quickStatus";

/*
 * Tecla quieta de la fila (maqueta: Atkinson 700 a 16 px, alto mínimo 48 px), con el recorrido de `Button`.
 * La activa pasa a `accent` con tinta y queda hundida; el grosor del borde no cambia, para que no cambie de tamaño.
 * A menos de 380 px las tres teclas van en una rejilla de tres columnas iguales (`LINE`): con menos relleno lateral
 * y 15 px, «Tengo una pregunta» parte en dos líneas dentro de su tecla y «Listo» ya no baja solo a otra fila.
 */
const KEY =
  "inline-flex min-h-12 flex-auto cursor-pointer touch-manipulation items-center justify-center rounded-key border-(length:--stroke-quiet) border-line-strong bg-surface-2 " +
  "px-3 py-2 text-center font-sans text-base leading-none font-bold text-fg shadow-key-sm select-none " +
  "max-[380px]:px-1.5 max-[380px]:text-[0.9375rem] max-[380px]:leading-[1.1] " +
  "focus-visible:focus-ring " +
  "active:translate-y-(--drop-sm) active:shadow-none " +
  "motion-safe:transition-[translate,box-shadow] motion-safe:duration-(--duration-fast) motion-safe:ease-spring " +
  "motion-safe:active:duration-(--duration-instant) motion-safe:active:ease-responsive " +
  "aria-pressed:translate-y-1 aria-pressed:border-edge aria-pressed:bg-accent aria-pressed:text-on-accent aria-pressed:shadow-[0_2px_0_var(--color-edge)] " +
  // Con colores forzados el relleno y la caída se pierden: la activa toma el par del sistema Highlight.
  "forced-colors:aria-pressed:forced-color-adjust-none forced-colors:aria-pressed:bg-[Highlight] forced-colors:aria-pressed:text-[HighlightText]";

type Mark = { s: QuickStatusValue; h: number; v: number };

const sameMark = (a: Mark, b: Mark) => a.s === b.s && a.h === b.h && a.v === b.v;

/**
 * Fila «Avisar al presentador» (spec 10.4): tres teclas con `aria-pressed`; tocar la activa envía «ninguno».
 * `h` y `v` son los índices del slide actual: van en el nodo en vez del id del slide.
 * - Lo que se ve es el último toque de este dispositivo (optimista, con el `(h, v)` en que se dio) y, si no lo
 *   hay, el nodo propio del servidor, que es lo que cuenta el panel. Como el valor lleva su `(h, v)`, cambiar de
 *   slide lo suelta sin escribir nada y volver al slide lo muestra otra vez.
 * - El toque propio cede al servidor cuando este lo confirma o cuando el nodo se borra («Limpiar»); un eco
 *   atrasado de una escritura anterior no lo pisa. Si el borrado llega con el toque aún sin escribir, el emisor
 *   lo descarta: si no, saldría después y la tecla volvería a marcarse sola sobre el panel recién limpiado.
 */
export function QuickStatusRow({ sessionId, uid, h, v }: { sessionId: string; uid: string; h: number; v: number }) {
  const owner = `${sessionId}/${uid}`;
  const sender = useRef<ReturnType<typeof createQuickStatusSender> | null>(null);
  const own = useOwnQuickStatus(sessionId, uid);
  const [mark, setMark] = useState<(Mark & { owner: string }) | null>(null);
  const [seenOwn, setSeenOwn] = useState(own);
  /** Cuántas veces un borrado del nodo soltó un toque propio: cada una cancela lo pendiente del emisor. */
  const [dropped, setDropped] = useState(0);

  useEffect(() => {
    const next = createQuickStatusSender(sessionId, uid);
    sender.current = next;
    return () => {
      next.stop();
      if (sender.current === next) sender.current = null;
    };
  }, [sessionId, uid]);

  // Lo marcado en otra sesión o por otra persona no se hereda.
  let optimistic = mark !== null && mark.owner === owner ? mark : null;
  // Noticia del servidor: se ajusta durante el pintado, sin un pintado intermedio con el valor viejo.
  if (seenOwn !== own) {
    setSeenOwn(own);
    if (optimistic !== null && (own === null || sameMark(own, optimistic))) {
      if (own === null) setDropped((n) => n + 1);
      setMark(null);
      optimistic = null;
    }
  }

  useEffect(() => {
    if (dropped > 0) sender.current?.cancel();
  }, [dropped]);

  const current: Mark | null = optimistic ?? own;
  const active: QuickStatusValue = current !== null && current.h === h && current.v === v ? current.s : "ninguno";

  const toggle = (status: QuickStatus) => {
    const value: QuickStatusValue = active === status ? "ninguno" : status;
    sender.current?.set(value, h, v);
    setMark({ owner, s: value, h, v });
  };

  return (
    <div role="group" aria-label="Avisar al presentador" aria-live="off" className="grid gap-2">
      {/* El nombre del grupo ya lo dice: el rótulo visible no se lee dos veces. */}
      <span aria-hidden="true" className="text-[0.9375rem] leading-none font-bold text-muted">
        Avisar al presentador
      </span>
      <div className="flex flex-wrap gap-2 pb-(--drop-sm) max-[380px]:grid max-[380px]:grid-cols-3">
        {QUICK_STATUSES.map((status) => (
          <button key={status} type="button" aria-pressed={active === status} onClick={() => toggle(status)} className={KEY}>
            {QUICK_STATUS_LABELS[status]}
          </button>
        ))}
      </div>
    </div>
  );
}
