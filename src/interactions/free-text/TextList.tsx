import type { ActivityResults, PublicActivity } from "@geek-slides/shared";

/**
 * Textos aprobados: una ficha `surface-2` por texto, con el borde de las piezas de resultados (0.08em, mínimo 2 px).
 * Son texto de los asistentes: se pintan como texto plano, con sus saltos de línea, y parten la línea aunque no
 * tengan espacios.
 */
export function TextList({ results }: { results: ActivityResults; activity: PublicActivity }) {
  if (results.type !== "free-text") return null;
  return (
    // Columna de ancho acotado: una palabra larga parte la línea en vez de ensanchar la lista.
    <div className="grid grid-cols-[minmax(0,1fr)] gap-[0.75em]">
      <p className="numerals text-[0.875em] font-semibold text-muted">
        {results.approvedCount} {results.approvedCount === 1 ? "aprobado" : "aprobados"} de {results.respondents}{" "}
        {results.respondents === 1 ? "respuesta" : "respuestas"}
      </p>
      {results.items.length === 0 ? (
        <p className="font-semibold text-muted">Todavía no hay textos aprobados</p>
      ) : (
        <ul className="grid grid-cols-[minmax(0,1fr)] gap-[0.5em]">
          {results.items.map((item) => (
            <li key={item.id} className="rounded-[0.6em] border-[length:max(0.08em,2px)] border-line bg-surface-2 px-[0.8em] py-[0.65em] leading-[1.35]">
              <p className="whitespace-pre-wrap break-words">{item.text}</p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
