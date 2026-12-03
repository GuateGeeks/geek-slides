import { useState } from "react";
import { isHttpsUrl, type TeamLinkConfig } from "@geek-slides/shared";
import { Button } from "../../components/Button";
import type { MobileInputProps } from "../registry";

const FIELD =
  "min-h-11 w-full rounded-lg border border-slate-400 bg-white px-3 py-2 text-ink focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary dark-ctx:min-h-12 dark-ctx:border-2 dark-ctx:border-line dark-ctx:bg-ink dark-ctx:text-lg dark-ctx:text-fg dark-ctx:placeholder:text-muted dark-ctx:focus-visible:border-primary dark-ctx:focus-visible:ring-secondary";

export function MobileInput({ activity, disabled, onSubmit, teams, teamId }: MobileInputProps) {
  const { noteMaxLength } = activity.config as TeamLinkConfig;
  const [url, setUrl] = useState("");
  const [note, setNote] = useState("");
  // Se avisa en el teléfono, sin llamar al servidor: su rechazo sería un mensaje genérico.
  const [invalid, setInvalid] = useState(false);
  if (!teams || teams.length === 0 || !teamId) return <p className="text-xl font-bold">Aún no tienes equipo.</p>;
  const cleanUrl = url.trim();
  return (
    <form
      className="grid gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (disabled || cleanUrl === "") return;
        if (!isHttpsUrl(cleanUrl)) {
          setInvalid(true);
          return;
        }
        onSubmit({ url: cleanUrl, note: note.trim() });
      }}
    >
      <p className="text-xl font-bold">{activity.prompt}</p>
      <div className="grid gap-1">
        <label htmlFor={`tl-${activity.id}-url`} className="text-sm font-semibold">
          Enlace
        </label>
        <input
          id={`tl-${activity.id}-url`}
          type="url"
          inputMode="url"
          className={FIELD}
          value={url}
          maxLength={500}
          placeholder="https://"
          autoComplete="off"
          aria-invalid={invalid || undefined}
          aria-describedby={invalid ? `tl-${activity.id}-url-error` : undefined}
          onChange={(e) => {
            setUrl(e.target.value);
            setInvalid(false);
          }}
        />
        {invalid && (
          <p id={`tl-${activity.id}-url-error`} role="alert" className="text-sm font-semibold text-red-700 dark-ctx:text-danger">
            El enlace debe empezar con https://
          </p>
        )}
      </div>
      {noteMaxLength > 0 && (
        <div className="grid gap-1">
          <label htmlFor={`tl-${activity.id}-note`} className="text-sm font-semibold">
            Nota (opcional)
          </label>
          <input
            id={`tl-${activity.id}-note`}
            type="text"
            className={FIELD}
            value={note}
            maxLength={noteMaxLength}
            autoComplete="off"
            onChange={(e) => setNote(e.target.value)}
          />
          <p className="numerals text-sm text-slate-600 dark-ctx:text-muted">
            {note.length}/{noteMaxLength}
          </p>
        </div>
      )}
      <p className="text-sm text-slate-600 dark-ctx:text-muted">Una entrega por equipo: la última aprobada reemplaza a la anterior</p>
      <Button type="submit" size="lg" disabled={disabled || cleanUrl === ""}>
        Enviar
      </Button>
    </form>
  );
}
