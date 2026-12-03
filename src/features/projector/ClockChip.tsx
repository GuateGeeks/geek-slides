import type { ReactNode } from "react";

/** El cronómetro del proyector siempre va en su propio chip arriba a la derecha, nunca dentro de un panel. */
export function ClockChip({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <div data-clock-chip="" className={`rounded-2xl border border-line bg-surface px-6 py-2 ${className}`}>
      {children}
    </div>
  );
}
