import { useState } from "react";
import type { MultipleChoiceConfig } from "@geek-slides/shared";
import { Button } from "../../components/Button";
import type { MobileInputProps } from "../registry";

export function MobileInput({ activity, disabled, onSubmit }: MobileInputProps) {
  const config = activity.config as MultipleChoiceConfig;
  const [selected, setSelected] = useState<string[]>([]);
  const single = config.multiple === false;
  const toggle = (id: string) =>
    setSelected((cur) => (single ? [id] : cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));
  const valid = selected.length >= config.minSelections && selected.length <= config.maxSelections;
  return (
    <form
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (!disabled && valid) onSubmit({ optionIds: selected });
      }}
    >
      <fieldset className="grid gap-2">
        <legend className="mb-2 text-xl font-bold">{activity.prompt}</legend>
        {config.options.map((o) => (
          <label
            key={o.id}
            className="flex min-h-11 items-center gap-3 rounded-lg border border-slate-400 bg-white px-3 py-2 has-[:checked]:border-indigo-700 has-[:checked]:bg-indigo-50"
          >
            <input
              type={single ? "radio" : "checkbox"}
              name={`opt-${activity.id}`}
              className="size-5"
              checked={selected.includes(o.id)}
              onChange={() => toggle(o.id)}
            />
            <span>{o.label}</span>
          </label>
        ))}
      </fieldset>
      <Button type="submit" disabled={disabled || !valid}>
        Enviar
      </Button>
    </form>
  );
}
