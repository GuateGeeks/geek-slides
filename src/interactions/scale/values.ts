import type { ScaleConfig } from "@geek-slides/shared";

/** Valores de la escala: `min + i*step` redondeados a 10 decimales (mismas claves que el servidor). */
export function scaleValues({ min, max, step }: Pick<ScaleConfig, "min" | "max" | "step">): number[] {
  const n = Math.round((max - min) / step);
  return Array.from({ length: n + 1 }, (_, i) => Number((min + i * step).toFixed(10)));
}
