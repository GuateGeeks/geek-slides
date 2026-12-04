import { useState } from "react";
import type { FreeTextConfig } from "@geek-slides/shared";
import { SubmitBar } from "../../components/SubmitBar";
import type { MobileInputProps } from "../registry";

/** Pregunta de una entrada (spec 11.1): 26 px en la tipografía de titulares; entra con `rise` al abrirse la actividad. */
const PROMPT = "font-display text-[1.625rem] leading-[1.12] font-bold font-stretch-[88%] tracking-[-0.01em] text-balance break-words motion-safe:animate-rise";

/** Campo (spec 7.6): pozo en el escenario y superficie en la herramienta clara, con el mismo borde; el foco es un contorno real. */
const FIELD =
  "w-full rounded-key border-(length:--stroke-quiet) border-line-strong bg-surface px-4 text-lg font-semibold text-fg placeholder:text-muted focus-visible:focus-ring dark-ctx:bg-well";

export function MobileInput({ activity, disabled, onSubmit }: MobileInputProps) {
  const { maxLength } = activity.config as FreeTextConfig;
  const [text, setText] = useState("");
  const valid = text.trim() !== "";
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (!disabled && valid) onSubmit({ text });
      }}
    >
      <label htmlFor={`txt-${activity.id}`} className={PROMPT}>
        {activity.prompt}
      </label>
      <textarea
        id={`txt-${activity.id}`}
        className={`min-h-36 resize-none py-3 leading-snug ${FIELD}`}
        value={text}
        maxLength={maxLength}
        onChange={(e) => setText(e.target.value)}
      />
      <p className="numerals text-right text-sm font-semibold text-muted">
        {text.length}/{maxLength}
      </p>
      {/* Entrada con teclado: «Enviar» va siempre en el flujo, para que el teclado en pantalla no lo monte sobre el campo. */}
      <SubmitBar disabled={disabled || !valid} sticky={false} once={!activity.allowUpdate} />
    </form>
  );
}
