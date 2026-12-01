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
        className="min-h-32 w-full rounded-lg border border-slate-400 bg-white px-3 py-2 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-indigo-400"
        value={text}
        maxLength={maxLength}
        onChange={(e) => setText(e.target.value)}
      />
      <p className="text-sm text-slate-700">
        {text.length}/{maxLength}
      </p>
      <Button type="submit" disabled={disabled || !valid}>
        Enviar
      </Button>
    </form>
  );
}
