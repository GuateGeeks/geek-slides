import type { CSSProperties } from "react";
import type { ActivityResults, PublicActivity, PublicQuizConfig, ResponseValue } from "@geek-slides/shared";
import { BarList, BarRow, LetterKey, ResultTag } from "../multiple-choice/ResultsBars";

/*
 * Coreografía del veredicto (spec 8.5). Acertó: «¡Correcto!» (`rise`) → «+N» (`stamp`) → las barras crecen.
 * Falló: «La respuesta era …» (`rise`) → las barras crecen. Las barras esperan con `--grow-wait`, hecho de tokens.
 */
const WAIT_AFTER_VERDICT = "var(--duration-base)";
const WAIT_AFTER_GAIN = "calc(var(--duration-base) + var(--duration-slow))";

/**
 * Resultados de un quiz revelado. Al revelar, los colores de opción ceden a los de estado (spec 7.3): la correcta va
 * en `success` con «✓ » y «Correcta»; el resto, en `line-strong`. El color nunca va solo.
 *
 * `own` solo llega en el teléfono: añade el veredicto (`role="status"`), los puntos ganados y «Tu respuesta» en la
 * fila elegida; si falló, esa fila lleva además «✕ » y su tecla en `danger`, pero el titular no lleva rojo.
 * `stage` lo pasa el proyector. Ni este componente ni ningún otro de resultados monta a Geeky.
 * Con un rótulo corto, «✓ Correcta» (y «Tu respuesta») van en la línea del rótulo, antes de «conteo · %», en todas las
 * superficies: la fila correcta no queda más alta que las demás (V-herramientas-19). Si no caben, parten la línea.
 */
export function QuizResults({
  results,
  activity,
  own,
  stage = false,
  caption,
}: {
  results: ActivityResults;
  activity: PublicActivity;
  own?: ResponseValue | null;
  stage?: boolean;
  /** La pregunta en pequeño, entre el veredicto y las barras (teléfono): el veredicto queda arriba, como en la maqueta. */
  caption?: string;
}) {
  if (results.type !== "quiz") return null;
  const { options, points } = activity.config as PublicQuizConfig;
  const chosen = own && "optionIds" in own ? own.optionIds[0] : undefined;
  const correct = options.find((o) => o.id === results.correctOptionId);
  const hit = chosen !== undefined && chosen === results.correctOptionId;
  // Un estado público antiguo puede no traer `points`: sin puntos no hay «+N».
  const gain = hit && typeof points === "number" && points > 0 ? points : null;
  const wait = chosen === undefined ? undefined : gain !== null ? WAIT_AFTER_GAIN : WAIT_AFTER_VERDICT;

  return (
    // Contenedor: el veredicto y los puntos se encogen con él en un teléfono estrecho (nunca dependen de la letra
    // condensada para caber). Columna de ancho acotado: un rótulo largo parte la línea en vez de ensanchar la página.
    <div className="@container grid w-full grid-cols-[minmax(0,1fr)] gap-[0.75em]" style={wait ? ({ "--grow-wait": wait } as CSSProperties) : undefined}>
      {chosen !== undefined &&
        (hit ? (
          <div className="grid grid-cols-[minmax(0,1fr)] gap-[0.25em]">
            <p role="status" className="font-display text-[min(3.75em,19cqw)] leading-[0.95] font-extrabold tracking-[-0.02em] text-balance font-stretch-[80%] motion-safe:animate-rise">
              ¡Correcto!
            </p>
            {gain !== null ? (
              // El recorte lateral evita que el `stamp` (que arranca al doble de tamaño) ensanche la página.
              <p data-gain="" className="flex flex-wrap items-baseline gap-x-[0.625em] overflow-x-clip text-accent-fg">
                <b
                  className={`numerals leading-[0.86] font-extrabold tracking-[-0.02em] motion-safe:animate-stamp motion-safe:[animation-delay:var(--duration-base)] ${
                    gain >= 1000 ? "text-[min(5.25em,27cqw)]" : "text-[min(6.75em,34cqw)]"
                  }`}
                >
                  +{gain}
                </b>{" "}
                <span className="font-display text-[1.5em] leading-none font-bold font-stretch-[90%]">puntos</span>
              </p>
            ) : null}
          </div>
        ) : (
          <p role="status" className="font-display text-[1.75em] leading-[1.15] font-bold text-balance break-words font-stretch-[88%] motion-safe:animate-rise">
            {`La respuesta era ${correct?.label ?? ""}`}
          </p>
        ))}
      {caption ? <p className="text-[1.0625em] leading-snug font-bold text-muted text-balance break-words">{caption}</p> : null}
      <BarList stage={stage} rows={options.length}>
        {options.map((o, i) => {
          const count = results.counts[o.id] ?? 0;
          // Con 0 respuestas publicadas igual se ven las opciones y cuál era la correcta.
          const pct = results.respondents > 0 ? Math.round((count / results.respondents) * 100) : 0;
          const isCorrect = o.id === results.correctOptionId;
          const isChosen = o.id === chosen;
          const miss = isChosen && !isCorrect;
          return (
            <BarRow
              key={o.id}
              stage={stage}
              index={i}
              keycap={
                <LetterKey
                  index={i}
                  stage={stage}
                  className={isCorrect ? "border-edge bg-success text-on-success" : miss ? "border-edge bg-danger text-on-danger" : "border-line-strong bg-surface-2 text-fg"}
                />
              }
              label={o.label}
              labelClassName={isCorrect ? "font-bold" : "font-semibold text-muted"}
              // «✓ Correcta» y «Tu respuesta» van con su rótulo aunque sea largo (V-herramientas-19).
              inlineTags
              tags={
                isCorrect || isChosen ? (
                  <>
                    {isCorrect ? (
                      <ResultTag tone="success" stage={stage} stamp glyph="✓ ">
                        Correcta
                      </ResultTag>
                    ) : null}
                    {isChosen ? (
                      <ResultTag tone="outline" stage={stage} glyph={miss ? "✕ " : undefined}>
                        Tu respuesta
                      </ResultTag>
                    ) : null}
                  </>
                ) : null
              }
              count={count}
              pct={pct}
              barClassName={isCorrect ? "bg-success" : "bg-line-strong"}
            />
          );
        })}
      </BarList>
      <p className="numerals font-semibold text-muted">{results.respondents === 0 ? "Nadie respondió" : `${results.correctCount} de ${results.respondents} acertaron`}</p>
    </div>
  );
}
