import type { ActivityResults, PublicActivity } from "@geek-slides/shared";

export function TextList({ results }: { results: ActivityResults; activity: PublicActivity }) {
  if (results.type !== "free-text") return null;
  return (
    <div className="grid gap-[0.75em]">
      <p className="numerals text-[0.875em] font-semibold opacity-80">
        {results.approvedCount} {results.approvedCount === 1 ? "aprobado" : "aprobados"} de {results.respondents}{" "}
        {results.respondents === 1 ? "respuesta" : "respuestas"}
      </p>
      {results.items.length === 0 ? (
        <p>Todavía no hay textos aprobados</p>
      ) : (
        <ul className="grid gap-[0.5em]">
          {results.items.map((item) => (
            <li key={item.id} className="rounded-[0.5em] border border-current/30 bg-current/5 p-[0.75em]">
              <p className="whitespace-pre-wrap break-words">{item.text}</p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
