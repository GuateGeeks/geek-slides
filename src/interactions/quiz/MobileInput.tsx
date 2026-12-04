import { useState } from "react";
import type { PublicQuizConfig } from "@geek-slides/shared";
import { SubmitBar } from "../../components/SubmitBar";
import { OptionTile } from "../multiple-choice/MobileInput";
import type { MobileInputProps } from "../registry";

/** Pregunta de una entrada (spec 11.1): 26 px en la tipografía de titulares; entra con `rise` al abrirse la actividad. */
const PROMPT = "font-display text-[1.625rem] leading-[1.12] font-bold font-stretch-[88%] tracking-[-0.01em] text-balance break-words motion-safe:animate-rise";

export function MobileInput({ activity, disabled, onSubmit, answered, own }: MobileInputProps) {
  const { options } = activity.config as PublicQuizConfig;
  // Sin tocar nada vale lo enviado (`own`, que puede llegar después del primer pintado): tras recargar se ve marcada.
  const [touched, setSelected] = useState<string | null>(null);
  const sentId = own && "optionIds" in own ? (own.optionIds.find((id) => options.some((o) => o.id === id)) ?? null) : null;
  const selected = touched ?? sentId;
  return (
    // Columna flex y no rejilla: un elemento `sticky` dentro de una rejilla no sale de su fila.
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (!disabled && selected !== null) onSubmit({ optionIds: [selected] });
      }}
    >
      {/*
        Una sola columna que no crece con su contenido: un rótulo largo parte la línea en vez de ensanchar la ficha.
        Se bloquea con «Enviar»: tras enviar sin cambios permitidos, la marcada sigue siendo la enviada.
      */}
      <fieldset disabled={disabled} className="grid min-w-0 grid-cols-1 gap-3.5">
        <legend className={`mb-4 ${PROMPT}`}>{activity.prompt}</legend>
        {options.map((o, i) => (
          <OptionTile
            key={o.id}
            index={i}
            type="radio"
            name={`quiz-${activity.id}`}
            label={o.label}
            checked={selected === o.id}
            disabled={disabled}
            onChange={() => setSelected(o.id)}
          />
        ))}
      </fieldset>
      <SubmitBar disabled={disabled || selected === null} sticky={!answered} once={!activity.allowUpdate} />
    </form>
  );
}
