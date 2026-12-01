import type { Slide } from "../schema/presentation";

/** Orden de proyección: por columna `h`, luego por `v`. */
export function orderSlides(slides: Slide[]): Slide[] {
  return [...slides].sort((a, b) => a.h - b.h || a.v - b.v);
}

export function neighborSlideId(slides: Slide[], currentId: string, dir: "prev" | "next"): string | null {
  const ordered = orderSlides(slides);
  const i = ordered.findIndex((s) => s.id === currentId);
  if (i < 0) return null;
  return ordered[dir === "next" ? i + 1 : i - 1]?.id ?? null;
}
