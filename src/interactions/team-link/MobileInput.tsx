import { useState } from "react";
import { isHttpsUrl, type TeamLinkConfig } from "@geek-slides/shared";
import { SubmitBar } from "../../components/SubmitBar";
import type { MobileInputProps } from "../registry";

/** Pregunta de una entrada (spec 11.1): 26 px en la tipografía de titulares; entra con `rise` al abrirse la actividad. */
const PROMPT = "font-display text-[1.625rem] leading-[1.12] font-bold font-stretch-[88%] tracking-[-0.01em] text-balance break-words motion-safe:animate-rise";

/**
 * Campo (spec 7.6): pozo en el escenario y superficie en la herramienta clara, con el mismo borde; el foco es un
 * contorno real. Con error (`aria-invalid`) el borde pasa a `danger`; el texto del error va debajo.
 */
const FIELD =
  "min-h-14 w-full rounded-key border-(length:--stroke-quiet) border-line-strong bg-surface px-4 text-lg font-semibold text-fg placeholder:text-muted focus-visible:focus-ring aria-invalid:border-danger dark-ctx:bg-well";

const FIELD_LABEL = "text-[0.9375rem] font-bold text-muted";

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
      className="flex flex-col gap-3"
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
      <p className={PROMPT}>{activity.prompt}</p>
      <div className="grid gap-1.5">
        <label htmlFor={`tl-${activity.id}-url`} className={FIELD_LABEL}>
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
          <p id={`tl-${activity.id}-url-error`} role="alert" className="text-sm font-semibold text-danger-fg">
            El enlace debe empezar con https://
          </p>
        )}
      </div>
      {noteMaxLength > 0 && (
        <div className="grid gap-1.5">
          <label htmlFor={`tl-${activity.id}-note`} className={FIELD_LABEL}>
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
          <p className="numerals text-right text-sm font-semibold text-muted">
            {note.length}/{noteMaxLength}
          </p>
        </div>
      )}
      <p className="text-sm font-semibold text-muted">Una entrega por equipo: la última aprobada reemplaza a la anterior</p>
      {/* Entrada con teclado: «Enviar» va siempre en el flujo, para que el teclado en pantalla no lo monte sobre el campo. */}
      <SubmitBar disabled={disabled || cleanUrl === ""} sticky={false} once={!activity.allowUpdate} />
    </form>
  );
}
