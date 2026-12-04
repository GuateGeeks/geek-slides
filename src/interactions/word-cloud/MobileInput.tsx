import { useState } from "react";
import type { WordCloudConfig } from "@geek-slides/shared";
import { SubmitBar } from "../../components/SubmitBar";
import type { MobileInputProps } from "../registry";

/** Pregunta de una entrada (spec 11.1): 26 px en la tipografía de titulares; entra con `rise` al abrirse la actividad. */
const PROMPT = "font-display text-[1.625rem] leading-[1.12] font-bold font-stretch-[88%] tracking-[-0.01em] text-balance break-words motion-safe:animate-rise";

/** Campo (spec 7.6): pozo en el escenario y superficie en la herramienta clara, con el mismo borde; el foco es un contorno real. */
const FIELD =
  "min-h-14 w-full rounded-key border-(length:--stroke-quiet) border-line-strong bg-surface px-4 text-lg font-semibold text-fg placeholder:text-muted focus-visible:focus-ring dark-ctx:bg-well";

export function MobileInput({ activity, disabled, onSubmit }: MobileInputProps) {
  const { maxWords, maxWordLength } = activity.config as WordCloudConfig;
  const [words, setWords] = useState<string[]>(() => Array.from({ length: maxWords }, () => ""));
  const filled = words.map((w) => w.trim()).filter((w) => w !== "");
  const single = maxWords === 1;
  const set = (i: number, v: string) => setWords((ws) => ws.map((w, j) => (j === i ? v : w)));
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (!disabled && filled.length > 0) onSubmit({ words: filled });
      }}
    >
      {single ? (
        <label htmlFor={`wc-${activity.id}-0`} className={PROMPT}>
          {activity.prompt}
        </label>
      ) : (
        <p className={PROMPT}>{activity.prompt}</p>
      )}
      {words.map((w, i) => (
        <div key={i} className="grid gap-1.5">
          {!single && (
            <label htmlFor={`wc-${activity.id}-${i}`} className="text-[0.9375rem] font-bold text-muted">
              Palabra {i + 1}
            </label>
          )}
          <input
            id={`wc-${activity.id}-${i}`}
            type="text"
            className={FIELD}
            value={w}
            maxLength={maxWordLength}
            autoComplete="off"
            onChange={(e) => set(i, e.target.value)}
          />
          <p className="numerals text-right text-sm font-semibold text-muted">
            {w.length}/{maxWordLength}
          </p>
        </div>
      ))}
      {/* Entrada con teclado: «Enviar» va siempre en el flujo, para que el teclado en pantalla no lo monte sobre el campo. */}
      <SubmitBar disabled={disabled || filled.length === 0} sticky={false} once={!activity.allowUpdate} />
    </form>
  );
}
