import type { SessionStatus } from "@geek-slides/shared";
import { useNow } from "../../lib/useNow";

/**
 * Reloj de ritmo: minutos desde que empezó la sesión frente al minuto planificado del slide actual.
 * Una sesión antigua iniciada sin `startedAtMs` no muestra nada.
 */
export function PaceClock({ status, startedAtMs, plannedMinute }: { status: SessionStatus | undefined; startedAtMs: number | null; plannedMinute: number | null }) {
  const now = useNow(1000);
  if (status === "lobby") return <p className="font-semibold text-slate-600">Aún no empieza</p>;
  if (status !== "live" || startedAtMs === null) return null;
  const m = Math.max(0, Math.floor((now - startedAtMs) / 60_000));
  let line = `Vas en ${m} min`;
  let verdict: { text: string; cls: string } | null = null;
  if (plannedMinute !== null) {
    line += ` · plan ${plannedMinute}`;
    const d = m - plannedMinute;
    if (d > 1) {
      line += ` (+${d} min)`;
      verdict = { text: "Vas atrasado", cls: "border-amber-700 bg-amber-50 text-amber-900" };
    } else if (d < -1) {
      line += ` (−${-d} min)`;
      verdict = { text: "Vas adelantado", cls: "border-secondary bg-violet-50 text-violet-900" };
    }
  }
  return (
    <div className="grid justify-items-start gap-1.5">
      <p className="numerals text-xl font-bold leading-tight">{line}</p>
      {verdict && <p className={`rounded-full border px-2.5 py-0.5 text-sm font-semibold ${verdict.cls}`}>{verdict.text}</p>}
    </div>
  );
}
