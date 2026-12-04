import type { CSSProperties } from "react";
import type { ActivityResults, PublicActivity } from "@geek-slides/shared";
import { textColorOnDark } from "../charts/palette";

/** Peso 0–1 según count entre el mínimo y el máximo; sin diferencias, peso medio. */
function weightOf(count: number, min: number, max: number): number {
  if (max === min) return 0.5;
  return Number(((count - min) / (max - min)).toFixed(3));
}

/**
 * Tamaño entre 1 em y `--cloud-max` em (4 por defecto). El contenedor puede ampliar el rango
 * definiendo `--cloud-max` (el proyector lo hace en su panel ancho).
 */
const sizeOf = (w: number) => `calc(1em + ${w} * (var(--cloud-max, 4) - 1) * 1em)`;

/** El numeral es proporcionalmente mayor en las palabras pequeñas para que siga leyéndose; nunca baja de 14 px (spec 13). */
const countSizeOf = (w: number) => `max(0.875rem, ${(0.55 - 0.25 * w).toFixed(3)}em)`;

export function WordCloud({ results }: { results: ActivityResults; activity: PublicActivity }) {
  if (results.type !== "word-cloud") return null;
  if (results.respondents === 0) return <p>Sin respuestas todavía</p>;
  if (results.words.length === 0) return <p>Respuestas recibidas: esperando aprobación</p>;
  const counts = results.words.map((w) => w.count);
  const max = Math.max(...counts);
  const min = Math.min(...counts);
  // El tamaño y el numeral llevan el dato; el color solo varía la nube. En el escenario cada palabra toma uno de los
  // ocho tonos de la paleta (todos ≥ 4.5:1 como texto, spec 7.3); en la herramienta clara se queda en currentColor.
  // El numeral va en `muted`, nunca atenuado con opacidad. El nombre accesible es «palabra: n».
  return (
    <ul aria-label="Nube de palabras" className="flex flex-wrap items-baseline justify-center gap-x-[0.6em] gap-y-[0.15em] font-display font-bold leading-none">
      {results.words.map((w, i) => {
        const weight = weightOf(w.count, min, max);
        return (
          <li key={w.text} data-weight={weight} style={{ fontSize: sizeOf(weight) }} className="max-w-full break-words py-[0.08em] motion-safe:animate-word-in">
            <span className="sr-only">
              {w.text}: {w.count}
            </span>
            <span aria-hidden="true" data-word="" className="dark-ctx:text-(--word-color)" style={{ "--word-color": textColorOnDark(i) } as CSSProperties}>
              {w.text}
            </span>
            <sup aria-hidden="true" data-count="" className="numerals ml-[0.12em] align-super font-semibold text-muted" style={{ fontSize: countSizeOf(weight) }}>
              {w.count}
            </sup>
          </li>
        );
      })}
    </ul>
  );
}
