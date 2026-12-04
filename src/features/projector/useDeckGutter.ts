import { useCallback, useEffect, useState } from "react";

/** El slide escalado: Reveal escribe su ancho, alto, posición y escala en el `style` de este elemento. */
const SLIDES = ".reveal .slides";

/**
 * Margen libre a la derecha del slide dentro del contenedor del deck, en px (spec 9.10): borde derecho del
 * contenedor − borde derecho de `.reveal .slides`. Ahí vive Geeky en el hueco `stage`.
 *
 * `ref` es un ref de callback: el contenedor no existe en los primeros renders. Vuelve a medir, en un solo
 * `requestAnimationFrame`, cuando cambia el tamaño del contenedor, cuando aparece (o se va) `.slides` y cuando
 * Reveal reescribe su `style`. No le pide eventos a Reveal. Vale 0 mientras no se puede medir (sin contenedor,
 * sin `.slides`, sin `ResizeObserver` como en jsdom): con 0 Geeky usa la barra.
 */
export function useDeckGutter(): { ref: (el: HTMLElement | null) => void; gutterPx: number } {
  const [host, setHost] = useState<HTMLElement | null>(null);
  const [gutterPx, setGutterPx] = useState(0);
  const ref = useCallback((el: HTMLElement | null) => setHost(el), []);

  useEffect(() => {
    if (!host || typeof ResizeObserver !== "function" || typeof MutationObserver !== "function") {
      setGutterPx(0);
      return;
    }
    let frame: number | null = null;
    let watched: Element | null = null;
    let styleObserver: MutationObserver | null = null;

    /** El observador del `style` sigue al `.slides` actual (Reveal lo vuelve a crear si cambia el deck). */
    const watch = (slides: Element | null) => {
      if (slides === watched) return;
      styleObserver?.disconnect();
      styleObserver = null;
      watched = slides;
      if (!slides) return;
      styleObserver = new MutationObserver(schedule);
      styleObserver.observe(slides, { attributes: true, attributeFilter: ["style"] });
    };
    const measure = () => {
      frame = null;
      const slides = host.querySelector(SLIDES);
      watch(slides);
      const gutter = slides ? host.getBoundingClientRect().right - slides.getBoundingClientRect().right : 0;
      setGutterPx(Number.isFinite(gutter) && gutter > 0 ? Math.round(gutter) : 0);
    };
    function schedule() {
      if (frame === null) frame = requestAnimationFrame(measure);
    }

    const sizeObserver = new ResizeObserver(schedule);
    sizeObserver.observe(host);
    // El subárbol cambia por muchas cosas (Geeky vive en este contenedor): solo interesa que `.slides` sea otro.
    const treeObserver = new MutationObserver(() => {
      if (host.querySelector(SLIDES) !== watched) schedule();
    });
    treeObserver.observe(host, { childList: true, subtree: true });
    schedule();

    return () => {
      sizeObserver.disconnect();
      treeObserver.disconnect();
      styleObserver?.disconnect();
      if (frame !== null) cancelAnimationFrame(frame);
    };
  }, [host]);

  return { ref, gutterPx };
}
