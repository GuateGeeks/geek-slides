// Guardas de movimiento para lo que se anima desde JavaScript (spec 8.3): el interruptor global
// de CSS no alcanza a Geeky Live, a la Web Animations API ni a la vibración, así que cada pieza
// pregunta aquí por su cuenta.

export type MotionToken = "instant" | "fast" | "base" | "slow" | "epic";

/** Valores de respaldo: los mismos de `--duration-*` en `theme.css`, por si el tema aún no está cargado. */
const FALLBACK_MS: Record<MotionToken, number> = { instant: 100, fast: 150, base: 240, slow: 420, epic: 900 };
const TOKENS = Object.keys(FALLBACK_MS) as MotionToken[];

let cached: Record<MotionToken, number> | null = null;

/** La persona pidió menos movimiento. Sin `matchMedia` (jsdom, navegadores antiguos) el movimiento está permitido. */
export function prefersReducedMotion(): boolean {
  if (typeof window === "undefined") return false;
  return window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
}

/** «240ms» → 240, «0.24s» → 240; cualquier otra cosa, `null`. */
function parseDuration(value: string): number | null {
  const match = /^(\d+(?:\.\d+)?|\.\d+)(ms|s)$/.exec(value.trim());
  if (!match) return null;
  const amount = Number(match[1]);
  return match[2] === "s" ? amount * 1000 : amount;
}

function readTokens(): Record<MotionToken, number> {
  const out = { ...FALLBACK_MS };
  if (typeof document === "undefined" || typeof getComputedStyle !== "function") return out;
  try {
    const style = getComputedStyle(document.documentElement);
    for (const token of TOKENS) {
      const ms = parseDuration(style.getPropertyValue(`--duration-${token}`));
      if (ms !== null) out[token] = ms;
    }
  } catch {
    /* sin estilos calculados valen los de respaldo */
  }
  return out;
}

/** Duración de un token de movimiento en milisegundos. Lee `--duration-*` del documento una sola vez. */
export function motionMs(token: MotionToken): number {
  cached ??= readTokens();
  return cached[token];
}

/** La Web Animations API existe en este elemento (jsdom no la tiene: allí no se anima). */
export function canAnimate(el: Element): boolean {
  return typeof el.animate === "function";
}
