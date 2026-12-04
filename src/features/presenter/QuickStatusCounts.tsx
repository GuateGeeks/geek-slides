import { useEffect, useRef, useState } from "react";
import { QUICK_STATUSES } from "@geek-slides/shared";
import { Button } from "../../components/Button";
import { AppError } from "../../lib/errors";
import { QUICK_STATUS_LABELS } from "../../lib/live";
import { clearQuickStatus } from "./liveCleanup";
import { useQuickStatusCounts } from "./useQuickStatusCounts";

/**
 * «Estado de la sala» (spec 10.4): cuántas personas marcaron cada aviso en el slide `(h, v)` y el botón «Limpiar».
 * Solo conteos: el gancho resume cada instantánea y de aquí no sale nada más que tres números.
 * Cada elemento de la lista es un único nodo de texto («Me perdí: 2»), que es por donde lo localizan las pruebas.
 *
 * «Limpiar» no es un comando de la sesión: borra el nodo en RTDB. Mientras su promesa está pendiente el botón queda
 * deshabilitado; si falla, `onError` recibe el aviso genérico para que el panel lo muestre con los demás fallos.
 * `onStart` (opcional) avisa al empezar cada intento, para que el panel retire el aviso del intento anterior.
 */
export function QuickStatusCounts({
  sessionId,
  h,
  v,
  disabled,
  onError,
  onStart,
}: {
  sessionId: string;
  h: number;
  v: number;
  disabled: boolean;
  onError: (message: string) => void;
  onStart?: () => void;
}) {
  // Este componente solo se monta con la sesión en vivo, que es cuando el estado rápido existe: siempre escucha.
  const counts = useQuickStatusCounts(sessionId, h, v, true);
  const [clearing, setClearing] = useState(false);
  // La ref corta un segundo toque antes de que el estado se renderice.
  const inFlight = useRef(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  async function clear() {
    if (inFlight.current || disabled) return;
    inFlight.current = true;
    setClearing(true);
    onStart?.();
    try {
      await clearQuickStatus(sessionId);
    } catch {
      // Si la tarjeta ya no está (la sesión terminó mientras tanto), el aviso llegaría sin nada que reintentar.
      if (mounted.current) onError(new AppError("UNAVAILABLE").message);
    } finally {
      inFlight.current = false;
      setClearing(false);
    }
  }

  return (
    <div className="grid gap-3">
      {/* Tres fichas lado a lado (maqueta `components-light.png`): la cifra grande es contenido generado desde
          `data-count` con texto alternativo vacío, así que un lector de pantalla solo oye el único nodo de texto del
          elemento («Me perdí: 2»), que es también la etiqueta pequeña de debajo. Sin soporte para ese texto
          alternativo, el navegador descarta la regla y queda la etiqueta sola. Con alguien, la ficha se enciende. */}
      <ul aria-label="Estado de la sala" className="grid grid-cols-3 gap-2">
        {QUICK_STATUSES.map((status) => (
          <li
            key={status}
            data-count={counts[status]}
            className={`numerals grid min-w-0 content-start gap-1 rounded-xl border-(length:--stroke-quiet) p-2.5 text-sm leading-tight font-semibold break-words before:content-[attr(data-count)_/_''] before:font-display before:text-3xl before:leading-none before:font-extrabold ${
              counts[status] > 0 ? "border-edge bg-accent text-on-accent" : "border-line bg-surface-2 text-muted"
            }`}
          >
            {`${QUICK_STATUS_LABELS[status]}: ${counts[status]}`}
          </li>
        ))}
      </ul>
      <Button variant="ghost" disabled={disabled || clearing} onClick={() => void clear()} className="justify-self-start">
        Limpiar
      </Button>
    </div>
  );
}
