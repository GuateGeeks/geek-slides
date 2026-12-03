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
            className="flex min-h-14 cursor-pointer items-center gap-3 rounded-lg border-2 border-line bg-ink px-4 py-3 text-lg text-fg has-[:checked]:border-primary has-[:checked]:bg-primary/15 has-[:checked]:font-semibold has-[:focus-visible]:ring-4 has-[:focus-visible]:ring-secondary"
          >
            <input
              type={single ? "radio" : "checkbox"}
              name={`opt-${activity.id}`}
              className="size-6 shrink-0 accent-primary"
              checked={selected.includes(o.id)}
              onChange={() => toggle(o.id)}
            />
            <span>{o.label}</span>
          </label>
        ))}
      </fieldset>
      <Button type="submit" size="lg" disabled={disabled || !valid}>
        Enviar
      </Button>
    </form>
  );
}
