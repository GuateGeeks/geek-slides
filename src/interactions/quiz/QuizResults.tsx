import type { ActivityResults, PublicActivity, PublicQuizConfig, ResponseValue } from "@geek-slides/shared";

/** Colores heredados (currentColor) y relleno primario con contorno: sirve sobre fondo oscuro (proyector, teléfono) y claro (panel, reportes). */
export function QuizResults({ results, activity, own }: { results: ActivityResults; activity: PublicActivity; own?: ResponseValue | null }) {
  if (results.type !== "quiz") return null;
  const { options } = activity.config as PublicQuizConfig;
  const chosen = own && "optionIds" in own ? own.optionIds[0] : undefined;
  const correct = options.find((o) => o.id === results.correctOptionId);
  // Tamaños en em: crecen con el contexto. La correcta se distingue por ✓, «Correcta», borde y relleno primario.
  return (
    <div className="grid gap-[0.75em]">
      {chosen !== undefined && (
        <p role="status" className="text-[1.25em] font-bold">
          {chosen === results.correctOptionId ? "¡Correcto!" : `La respuesta era ${correct?.label ?? ""}`}
        </p>
      )}
      <ul className="grid gap-[0.5em]">
        {options.map((o) => {
          const count = results.counts[o.id] ?? 0;
          // Con 0 respuestas publicadas igual se ven las opciones y cuál era la correcta.
          const pct = results.respondents > 0 ? Math.round((count / results.respondents) * 100) : 0;
          const isCorrect = o.id === results.correctOptionId;
          return (
            <li key={o.id} className={`rounded-[0.4em] p-[0.4em] ${isCorrect ? "border-2 border-current font-bold" : "border-2 border-transparent"}`}>
              <div className="flex items-baseline justify-between gap-[0.5em] font-medium">
                <span className="min-w-0">
                  {isCorrect && <span aria-hidden="true">✓ </span>}
                  {o.label}
                  {isCorrect && <span className="ml-[0.5em] rounded border border-current px-[0.35em] py-[0.05em] align-middle text-[0.7em] font-bold">Correcta</span>}
                </span>
                <span className="numerals shrink-0">
                  {count} · {pct} %
                </span>
              </div>
              <div aria-hidden="true" data-track="" className="mt-[0.3em] h-[0.75em] overflow-hidden rounded-full border border-current/60 bg-current/10">
                <div
                  data-bar=""
                  className={`h-full rounded-full motion-safe:transition-[width] motion-safe:duration-500 ${isCorrect ? "bg-primary" : "bg-current/40"} ${pct > 0 && pct < 100 ? "border-r-2 border-current" : ""}`}
                  style={{ width: `${pct}%` }}
                />
              </div>
            </li>
          );
        })}
      </ul>
      <p className="numerals font-semibold">
        {results.respondents === 0 ? "Nadie respondió" : `${results.correctCount} de ${results.respondents} acertaron`}
      </p>
    </div>
  );
}
