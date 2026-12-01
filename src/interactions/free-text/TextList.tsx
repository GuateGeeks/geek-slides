import type { ActivityResults, PublicActivity } from "@geek-slides/shared";

export function TextList({ results }: { results: ActivityResults; activity: PublicActivity }) {
  if (results.type !== "free-text") return null;
  return (
    <div className="grid gap-3">
      <p className="text-sm font-semibold text-slate-600">
        {results.approvedCount} {results.approvedCount === 1 ? "aprobado" : "aprobados"} de {results.respondents}{" "}
        {results.respondents === 1 ? "respuesta" : "respuestas"}
      </p>
      {results.items.length === 0 ? (
        <p>Todavía no hay textos aprobados</p>
      ) : (
        <ul className="grid gap-2">
          {results.items.map((item) => (
            <li key={item.id} className="rounded-lg border border-slate-300 bg-white p-3">
              <p className="whitespace-pre-wrap break-words">{item.text}</p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
