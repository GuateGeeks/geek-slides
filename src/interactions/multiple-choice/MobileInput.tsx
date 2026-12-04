import { useState, type CSSProperties } from "react";
import type { MultipleChoiceConfig } from "@geek-slides/shared";
import { SubmitBar } from "../../components/SubmitBar";
import { seriesColor } from "../charts/palette";
import type { MobileInputProps } from "../registry";

/** Pregunta de una entrada (spec 11.1): 26 px en la tipografía de titulares; entra con `rise` al abrirse la actividad. */
const PROMPT = "font-display text-[1.625rem] leading-[1.12] font-bold font-stretch-[88%] tracking-[-0.01em] text-balance break-words motion-safe:animate-rise";

/*
 * Opción (spec 7.6): ficha con caída, una por fila. En reposo es neutra; al elegirla se llena entera del color de la
 * opción (el de su barra en el proyector), con tinta encima, se hunde 4 px y el aro se marca con ✓. El grosor del
 * borde no cambia con el estado (la ficha no cambia de tamaño): el contorno grueso de la elegida es un anillo de sombra.
 * Entra con `drop-in` escalonado por `--i` (la utilidad `stagger` topa el índice en 4) y se pulsa con `travel`.
 */
const TILE =
  "group relative flex min-h-[66px] cursor-pointer items-center gap-[0.8125rem] rounded-key border-(length:--stroke-quiet) border-line-strong bg-surface py-2 pr-3.5 pl-[0.5625rem] text-[1.0625rem] leading-[1.22] font-semibold text-fg shadow-key select-none " +
  "active:translate-y-(--drop) active:shadow-none " +
  "has-[:checked]:translate-y-1 has-[:checked]:border-edge has-[:checked]:bg-(--option-color) has-[:checked]:font-bold has-[:checked]:text-ink has-[:checked]:shadow-[0_0_0_1px_var(--color-edge),0_2px_0_1px_var(--color-edge)] " +
  "has-[:focus-visible]:focus-ring has-[:disabled]:cursor-default " +
  "motion-safe:animate-drop-in motion-safe:stagger motion-safe:transition-[translate,box-shadow,background-color] motion-safe:duration-(--duration-fast) motion-safe:ease-standard motion-safe:active:duration-(--duration-instant) motion-safe:active:ease-responsive";

/*
 * El control nativo cubre la ficha entera, invisible: recibe el toque, el foco y el teclado, y un lector de pantalla lo
 * anuncia con el rótulo. No se recorta como `sr-only` porque un control recortado no recibe el clic directo y quien
 * marca la opción por su etiqueta (las pruebas de extremo a extremo) no podría pulsarlo.
 */
const NATIVE = "absolute inset-0 m-0 size-full cursor-pointer opacity-0";

/** Tecla de la letra: vacía en el DOM; la letra la pinta `::before` desde `data-letter`. Al elegir se invierte. */
const LETTER =
  "grid size-[2.625rem] shrink-0 place-items-center rounded-[0.6875rem] border-(length:--stroke-quiet) border-edge bg-(--option-color) font-display text-[1.375rem] leading-none font-extrabold text-ink before:content-[attr(data-letter)] " +
  "group-has-[:checked]:bg-ink group-has-[:checked]:text-(--option-color)";

const RING =
  "grid size-7 shrink-0 place-items-center rounded-full border-(length:--stroke-quiet) border-line-strong text-(--option-color) " +
  "group-has-[:checked]:border-ink group-has-[:checked]:bg-ink";

/**
 * Ficha de opción de opción múltiple y de quiz. Dentro del `<label>` el único texto es el rótulo: la letra, el aro y
 * el ✓ son dibujo (`aria-hidden`), así el nombre accesible de la opción sigue siendo su rótulo.
 */
export function OptionTile({
  index,
  type,
  name,
  label,
  checked,
  disabled = false,
  onChange,
}: {
  index: number;
  type: "radio" | "checkbox";
  name: string;
  label: string;
  checked: boolean;
  /** Además del `fieldset` deshabilitado: el control mismo no cambia (también donde no se hereda). */
  disabled?: boolean;
  onChange(): void;
}) {
  return (
    <label className={TILE} style={{ "--option-color": seriesColor(index), "--i": index } as CSSProperties}>
      <input type={type} name={name} className={NATIVE} checked={checked} disabled={disabled} onChange={onChange} />
      <span aria-hidden="true" data-letter={String.fromCharCode(65 + index)} className={LETTER} />
      <span className="min-w-0 flex-1 break-words">{label}</span>
      <span aria-hidden="true" data-ring="" className={RING}>
        <svg
          viewBox="0 0 24 24"
          focusable="false"
          fill="none"
          stroke="currentColor"
          strokeWidth="3.6"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="size-4 opacity-0 group-has-[:checked]:opacity-100 motion-safe:group-has-[:checked]:animate-stamp"
        >
          <path d="M5 12.5l4.6 4.6L19 7.5" />
        </svg>
      </span>
    </label>
  );
}

export function MobileInput({ activity, disabled, onSubmit, answered, own }: MobileInputProps) {
  const config = activity.config as MultipleChoiceConfig;
  // `null` = la persona aún no tocó nada: vale lo enviado (`own`, que puede llegar después del primer pintado).
  const [touched, setTouched] = useState<string[] | null>(null);
  const sentIds = own && "optionIds" in own ? own.optionIds.filter((id) => config.options.some((o) => o.id === id)) : [];
  const selected = touched ?? sentIds;
  const single = config.multiple === false;
  const toggle = (id: string) => setTouched(single ? [id] : selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id]);
  const valid = selected.length >= config.minSelections && selected.length <= config.maxSelections;
  return (
    // Columna flex y no rejilla: un elemento `sticky` dentro de una rejilla no sale de su fila.
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (!disabled && valid) onSubmit({ optionIds: selected });
      }}
    >
      {/*
        Una sola columna que no crece con su contenido: un rótulo largo parte la línea en vez de ensanchar la ficha.
        Se bloquea con «Enviar» (enviando, sin conexión o ya respondida sin cambios): lo marcado es lo enviado.
      */}
      <fieldset disabled={disabled} className="grid min-w-0 grid-cols-1 gap-3.5">
        <legend className={`mb-4 ${PROMPT}`}>{activity.prompt}</legend>
        {config.options.map((o, i) => (
          <OptionTile
            key={o.id}
            index={i}
            type={single ? "radio" : "checkbox"}
            name={`opt-${activity.id}`}
            label={o.label}
            checked={selected.includes(o.id)}
            disabled={disabled}
            onChange={() => toggle(o.id)}
          />
        ))}
      </fieldset>
      <SubmitBar disabled={disabled || !valid} sticky={!answered} once={!activity.allowUpdate} />
    </form>
  );
}
