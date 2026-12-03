import type { ActivityResults, PublicActivity, PublicQuizConfig, ResponseValue } from "@geek-slides/shared";

/** Colores heredados (currentColor) para funcionar sobre fondo oscuro (proyector, teléfono) y claro (panel, reportes). */
export function QuizResults({ results, activity, own }: { results: ActivityResults; activity: PublicActivity; own?: ResponseValue | null }) {
  if (results.type !== "quiz") return null;
  const { options } = activity.config as PublicQuizConfig;
  if (results.respondents === 0) return <p>Sin respuestas todavía</p>;
  const chosen = own && "optionIds" in own ? own.optionIds[0] : undefined;
  const correct = options.find((o) => o.id === results.correctOptionId);
  return (
    <div className="grid gap-3">
      {chosen !== undefined && (
        <p role="status" className="text-xl font-bold">
          {chosen === results.correctOptionId ? "¡Correcto!" : `La respuesta era ${correct?.label ?? ""}`}
        </p>
      )}
      <ul className="grid gap-3">
        {options.map((o) => {
          const count = results.counts[o.id] ?? 0;
          const pct = Math.round((count / results.respondents) * 100);
          const isCorrect = o.id === results.correctOptionId;
          return (
            <li key={o.id} className={isCorrect ? "rounded-lg border-2 border-current p-2 font-bold" : "p-2"}>
              <div className="flex justify-between gap-2 font-medium">
                <span>
                  {isCorrect && <span aria-hidden="true">✓ </span>}
                  {o.label}
                  {isCorrect && <span className="ml-2 text-sm font-bold uppercase">Correcta</span>}
                </span>
                <span>
                  {count} · {pct} %
                </span>
              </div>
              <div aria-hidden="true" className="mt-1 h-3 overflow-hidden rounded bg-current/20">
                <div
                  className={`h-full bg-current transition-[width] duration-500 motion-reduce:transition-none ${isCorrect ? "" : "opacity-50"}`}
                  style={{ width: `${pct}%` }}
                />
              </div>
            </li>
          );
        })}
      </ul>
      <p className="font-semibold">
        {results.correctCount} de {results.respondents} acertaron
      </p>
    </div>
  );
}
