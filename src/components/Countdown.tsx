import { useNow } from "../lib/useNow";

export function formatRemaining(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

type State = "ok" | "warn" | "danger" | "done";

function stateOf(ms: number): State {
  if (ms <= 0) return "done";
  if (ms <= 10_000) return "danger";
  if (ms <= 120_000) return "warn";
  return "ok";
}

function spoken(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  const part = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
  return `Tiempo restante: ${part(m, "minuto", "minutos")} ${part(s, "segundo", "segundos")}`;
}

/*
 * El reloj pinta su propio estado (spec 8.4). La forma de pastilla es la misma en los cuatro estados (el borde
 * existe siempre y solo cambia de color), así que nada se mueve al pasar de uno a otro.
 * - `ok`: solo la cifra, sobre la ficha que pone quien lo aloja.
 * - `warn` (≤ 120 s): pastilla warning con contorno.
 * - `danger` (≤ 10 s): pastilla danger con franjas y un `pop` por segundo. Son diez iteraciones declaradas por la
 *   clase: el componente se vuelve a dibujar cuatro veces por segundo y no las reinicia porque la clase no cambia.
 * - `done`: pozo con borde danger. El color nunca va solo: franjas, escala y el texto «¡Tiempo!».
 */
const STATES: Record<State, string> = {
  ok: "border-transparent text-ink dark-ctx:text-fg",
  warn: "border-edge bg-warning text-on-warning",
  danger: "border-edge bg-danger [background-image:var(--pattern-stripes)] text-on-danger motion-safe:animate-pop",
  done: "border-danger bg-well text-danger-fg",
};

// `lg`: 44 px en el teléfono y 84 px en un proyector de 1920 px de ancho (4.375vw).
const SIZES = {
  sm: { box: "text-[1.625rem]", label: "text-sm" },
  lg: { box: "text-[clamp(2.75rem,4.375vw,5.25rem)]", label: "text-[max(0.875rem,0.34em)]" },
} as const;

export function Countdown({ endsAtMs, size = "sm", label }: { endsAtMs: number; size?: "sm" | "lg"; label?: string }) {
  const now = useNow();
  const remaining = endsAtMs - now;
  const state = stateOf(remaining);
  // Sobre la pastilla de warning o danger la etiqueta toma la tinta del estado: `muted` no llegaría a 4.5:1.
  const labelTone = state === "warn" || state === "danger" ? "" : " text-muted";
  return (
    <div
      role="timer"
      data-state={state}
      aria-label={state === "done" ? "¡Tiempo!" : spoken(remaining)}
      className={`numerals inline-flex min-w-[2.9em] flex-col items-center justify-center border-(length:--stroke) px-[0.5em] py-[0.14em] font-extrabold leading-none motion-safe:transition-[background-color] motion-safe:duration-(--duration-fast) motion-safe:ease-standard ${label ? "gap-[0.12em] rounded-[0.4em]" : "rounded-full"} ${SIZES[size].box} ${STATES[state]}`}
    >
      {label ? <span className={`font-sans font-semibold font-stretch-normal leading-tight ${SIZES[size].label}${labelTone}`}>{label}</span> : null}
      <span>{state === "done" ? "¡Tiempo!" : formatRemaining(remaining)}</span>
    </div>
  );
}
