import { useState } from "react";
import type { PublicQuizConfig } from "@geek-slides/shared";
import { Button } from "../../components/Button";
import type { MobileInputProps } from "../registry";

export function MobileInput({ activity, disabled, onSubmit }: MobileInputProps) {
  const { options } = activity.config as PublicQuizConfig;
  const [selected, setSelected] = useState<string | null>(null);
  return (
    <form
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (!disabled && selected !== null) onSubmit({ optionIds: [selected] });
      }}
    >
      <fieldset className="grid gap-3">
        <legend className="mb-2 text-xl font-bold">{activity.prompt}</legend>
        {options.map((o) => (
          <label
            key={o.id}
            className="flex min-h-14 cursor-pointer items-center gap-3 rounded-lg border-2 border-slate-400 bg-white px-4 py-3 text-lg text-ink has-[:checked]:border-secondary has-[:checked]:bg-secondary/10 has-[:checked]:font-semibold has-[:focus-visible]:ring-4 has-[:focus-visible]:ring-secondary dark-ctx:border-2 dark-ctx:border-line dark-ctx:bg-ink dark-ctx:text-fg dark-ctx:has-[:checked]:border-primary dark-ctx:has-[:checked]:bg-primary/15 dark-ctx:has-[:checked]:font-semibold"
          >
            <input
              type="radio"
              name={`quiz-${activity.id}`}
              className="size-6 shrink-0 accent-primary"
              checked={selected === o.id}
              onChange={() => setSelected(o.id)}
            />
            <span>{o.label}</span>
          </label>
        ))}
      </fieldset>
      <Button type="submit" size="lg" disabled={disabled || selected === null}>
        Enviar
      </Button>
    </form>
  );
}
