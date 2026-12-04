import { useState } from "react";
import type { ScaleConfig } from "@geek-slides/shared";
import { SubmitBar } from "../../components/SubmitBar";
import type { MobileInputProps } from "../registry";
import { scaleValues } from "./values";

const fmt = (n: number) => n.toLocaleString("es");
const MAX_BUTTONS = 11;
const SLIDER_KEYS = new Set(["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End", "PageUp", "PageDown"]);
const toValue = (el: HTMLInputElement) => Number(Number(el.value).toFixed(10));

/** Pregunta de una entrada (spec 11.1): 26 px en la tipografía de titulares; entra con `rise` al abrirse la actividad. */
const PROMPT = "font-display text-[1.625rem] leading-[1.12] font-bold font-stretch-[88%] tracking-[-0.01em] text-balance break-words motion-safe:animate-rise";

/*
 * Tecla de la escala (spec 11.1): tecla quieta de 56 px con el radio nativo fuera de la vista; dentro del `<label>` el
 * único texto es el valor. La elegida pasa a `primary` con tinta y se hunde: con el relleno, el hundido y el estado
 * nativo del radio basta, sin subrayado. Se pulsa con `travel`.
 */
const KEY =
  "numerals flex min-h-14 min-w-14 cursor-pointer items-center justify-center rounded-key border-(length:--stroke-quiet) border-line-strong bg-surface-2 px-2 text-[1.375rem] leading-none font-extrabold text-fg shadow-key-sm select-none " +
  "active:translate-y-(--drop-sm) active:shadow-none " +
  "has-[:checked]:translate-y-0.5 has-[:checked]:border-edge has-[:checked]:bg-primary has-[:checked]:text-on-primary has-[:checked]:shadow-[0_2px_0_var(--color-edge)] " +
  "has-[:focus-visible]:focus-ring has-[:disabled]:cursor-default " +
  // Con colores forzados el relleno y la caída desaparecen: la elegida toma el par del sistema Highlight.
  "forced-colors:has-[:checked]:forced-color-adjust-none forced-colors:has-[:checked]:bg-[Highlight] forced-colors:has-[:checked]:text-[HighlightText] " +
  "motion-safe:transition-[translate,box-shadow,background-color] motion-safe:duration-(--duration-fast) motion-safe:ease-standard motion-safe:active:duration-(--duration-instant) motion-safe:active:ease-responsive";

const ENDS = "flex justify-between gap-4 text-sm font-semibold text-muted";

export function MobileInput({ activity, disabled, onSubmit, answered, own }: MobileInputProps) {
  const config = activity.config as ScaleConfig;
  const values = scaleValues(config);
  // Sin tocar nada vale lo enviado (`own`, que puede llegar después del primer pintado): tras recargar se ve marcado.
  const [touched, setValue] = useState<number | null>(null);
  const sent = own && "value" in own && values.includes(own.value) ? own.value : null;
  const value = touched ?? sent;
  const asRange = values.length > MAX_BUTTONS;
  const labelId = `scale-${activity.id}`;
  return (
    // Columna flex y no rejilla: un elemento `sticky` dentro de una rejilla no sale de su fila.
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (!disabled && value !== null) onSubmit({ value });
      }}
    >
      {asRange ? (
        <div className="grid gap-3">
          <label htmlFor={labelId} className={PROMPT}>
            {activity.prompt}
          </label>
          {/* El deslizador va sobre un pozo. */}
          <div className="rounded-key border-(length:--stroke-quiet) border-line-strong bg-well px-4 py-1.5">
            <input
              id={labelId}
              type="range"
              disabled={disabled}
              className="block h-11 w-full cursor-pointer accent-primary focus-visible:focus-ring disabled:cursor-default"
              min={config.min}
              max={config.max}
              step={config.step}
              value={value ?? config.min}
              aria-valuetext={value === null ? "Sin elegir" : `Valor: ${fmt(value)}`}
              aria-describedby={`${labelId}-min ${labelId}-max`}
              onChange={(e) => setValue(toValue(e.currentTarget))}
              // Elegir el mínimo sin moverlo no dispara change: una interacción en el sitio también cuenta.
              onPointerUp={(e) => {
                const v = toValue(e.currentTarget);
                setValue((cur) => cur ?? v);
              }}
              onKeyUp={(e) => {
                if (!SLIDER_KEYS.has(e.key)) return;
                const v = toValue(e.currentTarget);
                setValue((cur) => cur ?? v);
              }}
            />
          </div>
          <p className={ENDS}>
            <span id={`${labelId}-min`}>{config.minLabel}</span>
            <span id={`${labelId}-max`}>{config.maxLabel}</span>
          </p>
          <p className={`numerals text-2xl leading-none font-extrabold ${value === null ? "text-muted" : "text-fg"}`}>
            {value === null ? "Elige un valor" : `Valor: ${fmt(value)}`}
          </p>
        </div>
      ) : (
        // Se bloquea con «Enviar», como el deslizador: lo elegido es lo enviado.
        <fieldset disabled={disabled} className="grid min-w-0 grid-cols-1 gap-3">
          <legend className={`mb-4 ${PROMPT}`}>{activity.prompt}</legend>
          {/* Fila de teclas que se reparte el ancho: las etiquetas de los extremos quedan bajo la primera y la última. */}
          <div className="grid grid-cols-[repeat(auto-fit,minmax(3.5rem,1fr))] gap-2 pb-(--drop-sm)">
            {values.map((v) => (
              <label key={v} className={KEY}>
                <input type="radio" name={labelId} className="sr-only" checked={value === v} disabled={disabled} onChange={() => setValue(v)} />
                <span>{fmt(v)}</span>
              </label>
            ))}
          </div>
          <p className={ENDS}>
            <span>{config.minLabel}</span>
            <span>{config.maxLabel}</span>
          </p>
        </fieldset>
      )}
      <SubmitBar disabled={disabled || value === null} sticky={!answered} once={!activity.allowUpdate} />
    </form>
  );
}
