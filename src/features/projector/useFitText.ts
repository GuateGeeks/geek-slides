import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

/** Margen de seguridad: el contenido encogido queda un 2 % por debajo del alto disponible. */
const SLACK = 0.98;
/** Solo se agranda si el cambio es apreciable: un vaivén de unas décimas de px no repinta la letra. */
const GROW_STEP = 0.03;

const round = (n: number) => Math.round(n * 1000) / 1000;

/**
 * Encoge la letra de un panel del proyector hasta que cabe en su alto (C5, C6): nadie puede desplazar el proyector,
 * así que un panel con ocho equipos o una tabla de puntos completa no debe quedar cortada con una barra de desplazamiento.
 *
 * - `room`: la caja de alto fijo donde debe caber (su `clientHeight`).
 * - `box`: lo que se desplazaría si no cupiera (su `scrollHeight`); puede ser la misma `room`.
 * - `inner`: lo que se escala. Su letra pasa a `s` em del padre, con `s` entre `min` y `max`; con `s = max` no lleva
 *   estilo en línea y manda su clase (que debe dar `max` em). Todo lo de dentro mide en em, así que crece y encoge entero.
 *
 * Se mide antes de pintar (sin parpadeo) en cada render, y otra vez cuando cambia el alto disponible o el contenido
 * (`ResizeObserver`; por ejemplo, al terminar de cargar las fuentes). Solo se agranda cuando cambia el alto disponible o
 * se vuelve a pintar el panel, nunca por un cambio de su propio contenido: así un rótulo que parte línea al crecer no
 * entra en un vaivén. Sin medidas (jsdom) no hace nada.
 */
export function useFitText({ min, max = 1 }: { min: number; max?: number }): {
  room: (el: HTMLElement | null) => void;
  box: (el: HTMLElement | null) => void;
  inner: (el: HTMLElement | null) => void;
} {
  const [room, setRoom] = useState<HTMLElement | null>(null);
  const [box, setBox] = useState<HTMLElement | null>(null);
  const [inner, setInner] = useState<HTMLElement | null>(null);
  const scale = useRef(max);

  const fit = useCallback(
    (grow: boolean) => {
      if (!room || !box || !inner) return;
      const avail = room.clientHeight;
      const height = inner.scrollHeight;
      if (!(avail > 0) || !(height > 0)) return;
      const need = box === room ? height : box.scrollHeight;
      // Lo que no escala (el relleno y el borde de la tarjeta) se descuenta del alto disponible.
      const overhead = box === room ? 0 : Math.max(0, need - height);
      const current = scale.current;
      const natural = height / current;
      const target = round(Math.min(max, Math.max(min, ((avail - overhead) / natural) * SLACK)));
      const overflowing = need > avail + 1;
      if (overflowing ? target < current - 0.005 : grow && target > current + GROW_STEP) {
        scale.current = target;
        inner.style.fontSize = target >= max ? "" : `${target}em`;
      }
    },
    [room, box, inner, min, max],
  );

  // Un `inner` nuevo nace sin estilo en línea: vuelve a la escala de su clase.
  useLayoutEffect(() => {
    scale.current = max;
  }, [inner, max]);
  // Cada render puede traer otro contenido (llegan votos, cambia el título): se mide antes de pintar.
  useLayoutEffect(() => fit(true));

  useEffect(() => {
    if (!room || !inner || typeof ResizeObserver !== "function") return;
    let frame: number | null = null;
    let grow = false;
    const schedule = (allowGrow: boolean) => {
      grow ||= allowGrow;
      if (frame !== null) return;
      frame = requestAnimationFrame(() => {
        frame = null;
        const next = grow;
        grow = false;
        fit(next);
      });
    };
    const roomObserver = new ResizeObserver(() => schedule(true));
    const innerObserver = new ResizeObserver(() => schedule(false));
    roomObserver.observe(room);
    innerObserver.observe(inner);
    return () => {
      roomObserver.disconnect();
      innerObserver.disconnect();
      if (frame !== null) cancelAnimationFrame(frame);
    };
  }, [room, inner, fit]);

  return { room: setRoom, box: setBox, inner: setInner };
}
