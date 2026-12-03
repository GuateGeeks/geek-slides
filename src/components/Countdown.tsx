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

// Por defecto, colores para fondo claro (AA sobre blanco); dentro de `.theme-dark`, los del tema oscuro.
const COLORS: Record<State, string> = {
  ok: "text-ink dark-ctx:text-fg",
  warn: "text-amber-800 dark-ctx:text-accent",
  danger: "text-red-700 dark-ctx:text-danger motion-safe:animate-pulse",
  done: "text-red-700 dark-ctx:text-danger",
};

export function Countdown({ endsAtMs, size = "sm", label }: { endsAtMs: number; totalSec?: number; size?: "sm" | "lg"; label?: string }) {
  const now = useNow();
  const remaining = endsAtMs - now;
  const state = stateOf(remaining);
  const sizeCls = size === "lg" ? "text-7xl" : "text-2xl";
  return (
    <div
      role="timer"
      data-state={state}
      aria-label={state === "done" ? "¡Tiempo!" : spoken(remaining)}
      className={`inline-flex flex-col items-center font-display font-bold tabular-nums ${sizeCls} ${COLORS[state]}`}
    >
      {label ? <span className="text-sm font-semibold text-slate-600 dark-ctx:text-muted">{label}</span> : null}
      <span>{state === "done" ? "¡Tiempo!" : formatRemaining(remaining)}</span>
    </div>
  );
}
