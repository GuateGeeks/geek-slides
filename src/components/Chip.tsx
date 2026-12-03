import type { ReactNode } from "react";

// El color es solo un adorno junto al texto; nunca lleva el significado por sí solo.
export function Chip({ color, children }: { color?: string; children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-3 py-1 text-sm font-semibold text-fg">
      {color ? <span aria-hidden="true" className="inline-block size-3 rounded-full" style={{ backgroundColor: color }} /> : null}
      {children}
    </span>
  );
}
