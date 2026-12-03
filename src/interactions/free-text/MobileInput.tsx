import { useState } from "react";
import type { FreeTextConfig } from "@geek-slides/shared";
import { Button } from "../../components/Button";
import type { MobileInputProps } from "../registry";

export function MobileInput({ activity, disabled, onSubmit }: MobileInputProps) {
  const { maxLength } = activity.config as FreeTextConfig;
  const [text, setText] = useState("");
  const valid = text.trim() !== "";
  return (
    <form
      className="grid gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (!disabled && valid) onSubmit({ text });
      }}
    >
      <label htmlFor={`txt-${activity.id}`} className="text-xl font-bold">
        {activity.prompt}
      </label>
      <textarea
        id={`txt-${activity.id}`}
        className="min-h-36 w-full rounded-lg border-2 border-line bg-ink px-4 py-3 text-lg text-fg focus-visible:border-primary focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-secondary"
        value={text}
        maxLength={maxLength}
        onChange={(e) => setText(e.target.value)}
      />
      <p className="numerals text-right text-sm text-muted">
        {text.length}/{maxLength}
      </p>
      <Button type="submit" size="lg" disabled={disabled || !valid}>
        Enviar
      </Button>
    </form>
  );
}
