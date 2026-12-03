import { useState } from "react";
import type { ScaleConfig } from "@geek-slides/shared";
import { Button } from "../../components/Button";
import type { MobileInputProps } from "../registry";
import { scaleValues } from "./values";

const fmt = (n: number) => n.toLocaleString("es");
const MAX_BUTTONS = 11;
const SLIDER_KEYS = new Set(["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End", "PageUp", "PageDown"]);
const toValue = (el: HTMLInputElement) => Number(Number(el.value).toFixed(10));

export function MobileInput({ activity, disabled, onSubmit }: MobileInputProps) {
  const config = activity.config as ScaleConfig;
  const values = scaleValues(config);
  const [value, setValue] = useState<number | null>(null);
  const asRange = values.length > MAX_BUTTONS;
  const labelId = `scale-${activity.id}`;
  return (
    <form
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (!disabled && value !== null) onSubmit({ value });
      }}
    >
      {asRange ? (
        <div className="grid gap-3">
          <label htmlFor={labelId} className="text-xl font-bold">
            {activity.prompt}
          </label>
          <input
            id={labelId}
            type="range"
            className="h-11 w-full accent-primary"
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
          <p className="flex justify-between gap-4 text-sm text-muted">
            <span id={`${labelId}-min`}>{config.minLabel}</span>
            <span id={`${labelId}-max`}>{config.maxLabel}</span>
          </p>
          <p className="numerals text-lg font-semibold">{value === null ? "Elige un valor" : `Valor: ${fmt(value)}`}</p>
        </div>
      ) : (
        <fieldset className="grid gap-3">
          <legend className="mb-2 text-xl font-bold">{activity.prompt}</legend>
          <div className="flex flex-wrap gap-2">
            {values.map((v) => (
              <label
                key={v}
                className="numerals flex min-h-14 min-w-14 cursor-pointer items-center justify-center gap-2 rounded-lg border-2 border-line bg-ink px-3 py-2 text-xl text-fg has-[:checked]:border-primary has-[:checked]:bg-primary has-[:checked]:font-bold has-[:checked]:text-ink has-[:checked]:underline has-[:focus-visible]:ring-4 has-[:focus-visible]:ring-secondary"
              >
                <input
                  type="radio"
                  name={labelId}
                  className="sr-only"
                  checked={value === v}
                  onChange={() => setValue(v)}
                />
                <span>{fmt(v)}</span>
              </label>
            ))}
          </div>
          <p className="flex justify-between gap-4 text-sm text-muted">
            <span>{config.minLabel}</span>
            <span>{config.maxLabel}</span>
          </p>
        </fieldset>
      )}
      <Button type="submit" size="lg" disabled={disabled || value === null}>
        Enviar
      </Button>
    </form>
  );
}
