import type { ActivityResults, PublicActivity } from "@geek-slides/shared";

const MIN_EM = 1;
const MAX_EM = 4;

/** Tamaño en em entre 1 y 4 según count/máximo; sin diferencias, tamaño medio. */
function sizeEm(count: number, min: number, max: number): number {
  if (max === min) return (MIN_EM + MAX_EM) / 2;
  return Number((MIN_EM + ((count - min) / (max - min)) * (MAX_EM - MIN_EM)).toFixed(2));
}

export function WordCloud({ results }: { results: ActivityResults; activity: PublicActivity }) {
  if (results.type !== "word-cloud") return null;
  if (results.respondents === 0) return <p>Sin respuestas todavía</p>;
  if (results.words.length === 0) return <p>Respuestas recibidas: esperando aprobación</p>;
  const counts = results.words.map((w) => w.count);
  const max = Math.max(...counts);
  const min = Math.min(...counts);
  // El tamaño y el número «: n» llevan el dato; el color solo hereda (currentColor).
  return (
    <ul aria-label="Nube de palabras" className="flex flex-wrap items-baseline justify-center gap-x-5 gap-y-2 font-display font-bold leading-tight">
      {results.words.map((w) => (
        <li
          key={w.text}
          style={{ fontSize: `${sizeEm(w.count, min, max)}em` }}
          className="max-w-full break-words motion-safe:animate-word-in"
        >
          {w.text}: {w.count}
        </li>
      ))}
    </ul>
  );
}
