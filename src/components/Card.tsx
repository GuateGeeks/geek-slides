import type { ReactNode } from "react";

/** Tarjeta o panel (spec 7.5): superficie con borde fino. No se pulsa, así que no lleva caída. */
export function Card({ className = "", children }: { className?: string; children: ReactNode }) {
  return <div className={`rounded-card border-(length:--stroke-quiet) border-line bg-surface p-5 text-fg ${className}`.trim()}>{children}</div>;
}
