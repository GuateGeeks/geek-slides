import { useState } from "react";
import type { WordCloudConfig } from "@geek-slides/shared";
import { Button } from "../../components/Button";
import type { MobileInputProps } from "../registry";

const FIELD =
  "min-h-11 w-full rounded-lg border border-slate-400 bg-white px-3 py-2 text-ink focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary dark-ctx:min-h-12 dark-ctx:border-2 dark-ctx:border-line dark-ctx:bg-ink dark-ctx:text-lg dark-ctx:text-fg dark-ctx:placeholder:text-muted dark-ctx:focus-visible:border-primary dark-ctx:focus-visible:ring-secondary";

export function MobileInput({ activity, disabled, onSubmit }: MobileInputProps) {
  const { maxWords, maxWordLength } = activity.config as WordCloudConfig;
  const [words, setWords] = useState<string[]>(() => Array.from({ length: maxWords }, () => ""));
  const filled = words.map((w) => w.trim()).filter((w) => w !== "");
  const single = maxWords === 1;
  const set = (i: number, v: string) => setWords((ws) => ws.map((w, j) => (j === i ? v : w)));
  return (
    <form
      className="grid gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (!disabled && filled.length > 0) onSubmit({ words: filled });
      }}
    >
      {single ? (
        <label htmlFor={`wc-${activity.id}-0`} className="text-xl font-bold">
          {activity.prompt}
        </label>
      ) : (
        <p className="text-xl font-bold">{activity.prompt}</p>
      )}
      {words.map((w, i) => (
        <div key={i} className="grid gap-1">
          {!single && (
            <label htmlFor={`wc-${activity.id}-${i}`} className="text-sm font-semibold">
              Palabra {i + 1}
            </label>
          )}
          <input
            id={`wc-${activity.id}-${i}`}
            type="text"
            className={FIELD}
            value={w}
            maxLength={maxWordLength}
            autoComplete="off"
            onChange={(e) => set(i, e.target.value)}
          />
          <p className="numerals text-sm text-slate-600 dark-ctx:text-muted">
            {w.length}/{maxWordLength}
          </p>
        </div>
      ))}
      <Button type="submit" size="lg" disabled={disabled || filled.length === 0}>
        Enviar
      </Button>
    </form>
  );
}
