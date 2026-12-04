import { useEffect, type RefObject } from "react";

/**
 * Clases del contenedor del Geeky héroe: el globo reparte la frase en líneas parejas (`text-wrap: balance`).
 * Va con `useFitBalloon` en el mismo contenedor: sin él, un globo partido seguiría midiendo su ancho máximo.
 */
export const FIT_BALLOON = "[&_[data-geeky-balloon]]:text-balance";

/**
 * Ajusta el ancho del globo a su línea más larga (V-telefono-6 / N3). CSS no encoge una caja cuyo texto parte en
 * varias líneas: el globo se quedaría en su ancho máximo con medio globo vacío a la derecha. Con una sola línea el
 * globo ya se ajusta a su contenido y no se toca; vacío o si no se puede medir (jsdom), vuelve al ancho del tema.
 * Solo escribe `inline-size` en línea: las líneas que ya caben siguen cabiendo, así que no hay otro reparto.
 */
export function fitBalloon(balloon: HTMLElement): void {
  balloon.style.removeProperty("inline-size");
  const text = balloon.firstChild;
  if (text === null || text.nodeType !== Node.TEXT_NODE || (text.textContent ?? "") === "") return;
  if (typeof document.createRange !== "function") return;
  const range = document.createRange();
  range.selectNodeContents(text);
  const rects = typeof range.getClientRects === "function" ? Array.from(range.getClientRects()) : [];
  const lines = new Set(rects.map((rect) => Math.round(rect.top)));
  if (lines.size < 2) return;
  const left = Math.min(...rects.map((rect) => rect.left));
  const right = Math.max(...rects.map((rect) => rect.right));
  const style = getComputedStyle(balloon);
  const px = (value: string) => Number.parseFloat(value) || 0;
  const frame = px(style.paddingLeft) + px(style.paddingRight) + px(style.borderLeftWidth) + px(style.borderRightWidth);
  // `border-box` en toda la app (preflight); 1 px de holgura para que el redondeo no parta otra línea.
  balloon.style.inlineSize = `${Math.ceil(right - left + frame) + 1}px`;
}

/**
 * Mantiene ajustado el globo que haya dentro de `ref`: al montar, cada vez que cambia su texto (o Geeky se vuelve a
 * montar) y al cambiar el tamaño de la ventana. Solo observa nodos y texto, no atributos: su propia escritura no
 * lo vuelve a disparar. El observador corre como microtarea, antes del siguiente pintado: no hay un fotograma ancho.
 */
export function useFitBalloon(ref: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    const fit = () => {
      const balloon = root.querySelector<HTMLElement>("[data-geeky-balloon]");
      if (balloon) fitBalloon(balloon);
    };
    fit();
    const observer = typeof MutationObserver === "function" ? new MutationObserver(fit) : null;
    observer?.observe(root, { subtree: true, childList: true, characterData: true });
    window.addEventListener("resize", fit);
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", fit);
    };
  }, [ref]);
}
