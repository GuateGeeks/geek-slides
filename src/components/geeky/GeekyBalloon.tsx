import { useEffect, useRef, useState } from "react";
import { clipLine } from "../../lib/geeky/lines";
import { motionMs } from "../../lib/motion";
import { balloonMs } from "./timing";

export type GeekyBalloonSide = "end" | "below" | "above";

const SIDE_CLASS: Record<GeekyBalloonSide, string> = {
  end: "geeky-balloon--end",
  below: "geeky-balloon--below",
  above: "geeky-balloon--above",
};

/** Largo máximo de una frase del globo, en unidades UTF-16 (igual que `GEEKY_SAY_MAX`). */
const MAX_CHARS = 90;

/**
 * Globo de Geeky (spec 9.6): en flujo normal, hermano flex de la caja; nunca flota ni tapa un control.
 * La frase tiene vida propia (`balloonMs`), contada desde `at` (cuándo empezó su señal) si llega: un globo que se
 * monta después, porque Geeky cambió de hueco, solo muestra lo que le queda, y nada si ya se cumplió. Una frase
 * nueva la sustituye al instante. Decorativo por defecto:
 * con `announce` lo anuncia una sola región, la que ya lo contiene o, si no hay, él mismo (`role="status"`).
 * El texto es siempre un nodo de texto.
 */
export function GeekyBalloon({
  text,
  turn,
  side = "end",
  announce = false,
  at,
}: {
  text: string | null;
  turn?: string | number;
  /** `Date.now()` de cuando empezó la señal de la frase. Sin él, la frase vive entera desde que llega. */
  at?: number;
  side?: GeekyBalloonSide;
  announce?: boolean;
}) {
  const el = useRef<HTMLSpanElement>(null);
  const hasText = useRef(false);
  const [shown, setShown] = useState<string | null>(null);
  const [visible, setVisible] = useState(false);
  const [selfLive, setSelfLive] = useState(false);

  useEffect(() => {
    // Tras desvanecerse se quita el texto: un globo invisible no debe casar con localizadores ni lectores.
    const exitMs = motionMs("base");
    const clipped = text ? clipLine(text, MAX_CHARS) : "";
    // Lo que le queda a la frase: si ya se le acabó la vida (otro montaje, mucho después), no se pinta.
    const stay = clipped ? balloonMs(clipped) - (at === undefined ? 0 : Math.max(0, Date.now() - at)) : 0;
    const line = stay > 0 ? clipped : "";
    const clear = () => {
      hasText.current = false;
      setShown(null);
    };
    if (!line) {
      setVisible(false);
      // sin nada pintado no hace falta ningún temporizador
      if (!hasText.current) return;
      const gone = setTimeout(clear, exitMs);
      return () => clearTimeout(gone);
    }
    hasText.current = true;
    setShown(line);
    setVisible(true);
    const hide = setTimeout(() => setVisible(false), stay);
    const gone = setTimeout(clear, stay + exitMs);
    return () => {
      clearTimeout(hide);
      clearTimeout(gone);
    };
  }, [text, turn, at]);

  useEffect(() => {
    if (!announce) {
      setSelfLive(false);
      return;
    }
    const region = el.current?.parentElement?.closest("[aria-live]");
    setSelfLive(!region || region.getAttribute("aria-live") === "off");
  }, [announce]);

  return (
    <span className="geeky-balloon-slot">
      <span
        ref={el}
        data-geeky-balloon=""
        data-visible={visible}
        aria-hidden={announce ? undefined : true}
        role={announce && selfLive ? "status" : undefined}
        className={`geeky-balloon ${SIDE_CLASS[side]}`}
      >
        {shown}
      </span>
    </span>
  );
}
