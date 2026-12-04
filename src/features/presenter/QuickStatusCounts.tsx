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
      {/* Tres fichas lado a lado (maqueta `components-light.png`). La cifra grande sale de `data-count` y la etiqueta
          pequeña de `data-label`, las dos como contenido generado con texto alternativo vacío: la cifra se ve una sola
          vez. El único nodo de texto del elemento («Me perdí: 2») es lo que oye un lector de pantalla y por donde lo
          localizan las pruebas; no se pinta (letra de 1 px desplazada fuera de la ficha, que recorta), igual que la
          técnica clásica de sangría negativa. Con alguien, la ficha se enciende: es una isla `.theme-dark`, así que
          `bg-accent` / `text-on-accent` leen el sol del escenario con tinta (el mismo amarillo de la tecla pulsada del
          teléfono), y no el mostaza de la herramienta. */}
      <ul aria-label="Estado de la sala" className="grid grid-cols-3 gap-2">
        {QUICK_STATUSES.map((status) => (
          <li
            key={status}
            data-count={counts[status]}
            data-label={QUICK_STATUS_LABELS[status]}
            className={`numerals grid min-w-0 content-start overflow-hidden rounded-xl border-(length:--stroke-quiet) p-2.5 text-[1px] leading-none font-semibold indent-[-200vw] break-words before:indent-0 before:content-[attr(data-count)_/_''] before:font-display before:text-3xl before:leading-none before:font-extrabold after:mt-1 after:indent-0 after:content-[attr(data-label)_/_''] after:text-sm after:leading-tight ${
              counts[status] > 0 ? "theme-dark border-edge bg-accent text-on-accent" : "border-line bg-surface-2 text-muted"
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
