import type { ReactNode } from "react";

export function Card({ tone = "dark", className = "", children }: { tone?: "dark" | "light"; className?: string; children: ReactNode }) {
  const t = tone === "dark" ? "border-line bg-surface text-fg" : "border-slate-300 bg-white text-ink";
  return <div className={`rounded-2xl border p-5 ${t} ${className}`}>{children}</div>;
}
