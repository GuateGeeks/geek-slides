import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { MAX_PRESENTATION_BYTES, parsePresentation } from "@geek-slides/shared";
import { Button, buttonClasses, keyShapeClasses } from "../../components/Button";
import { Card } from "../../components/Card";
import { ErrorBanner } from "../../components/ErrorBanner";
import { CARD_TITLE, PAGE_TITLE, SECTION_TITLE } from "../../components/Layout";
import { callFunction } from "../../lib/callFunction";
import { AppError } from "../../lib/errors";
import { useAuthUser } from "../auth/useAuthUser";
import { useMySessions } from "./useMySessions";
import { usePresentations } from "./usePresentations";

const STATUS_LABEL = { lobby: "En espera", live: "En vivo", ended: "Finalizada" } as const;
/** «Panel» y «Reporte»: enlaces con forma de tecla quieta. */
const LINK_CLASS = buttonClasses("ghost");
/** Fila de una lista (presentación o sesión): tarjeta con el texto a un lado y sus acciones al otro. */
const ROW_CLASS = "flex flex-wrap items-center justify-between gap-x-4 gap-y-3";
/**
 * Campo de archivo (spec 7.6, herramienta). El botón nativo sale en el idioma del navegador («Choose File»), así que
 * el `<input>` queda oculto a la vista pero no al teclado ni al lector de pantalla (`sr-only`, con su etiqueta
 * «Importar presentación (JSON)»), y el disparador visible es una segunda `<label>` con forma de tecla quieta y el
 * texto «Elegir archivo». Esa tecla es solo visual (`aria-hidden`): pinta el foco y el estado deshabilitado del input
 * con `peer-*`, y el clic en ella abre el selector como el de cualquier etiqueta.
 */
const FILE_INPUT = "peer sr-only focus-visible:focus-ring";
const FILE_TRIGGER =
  `${keyShapeClasses("md")} border-(length:--stroke-quiet) border-line-strong bg-surface-2 text-fg ` +
  "peer-focus-visible:focus-ring peer-disabled:translate-y-1 peer-disabled:cursor-not-allowed peer-disabled:text-muted peer-disabled:shadow-[0_2px_0_var(--color-edge)] " +
  // `peer-disabled:` no anula el recorrido de `active:` (otro selector): deshabilitada, pulsarla no la hunde más.
  "peer-disabled:active:translate-y-1 peer-disabled:active:shadow-[0_2px_0_var(--color-edge)]";
const FILE_FIELD = "flex min-h-14 w-full flex-wrap items-center gap-x-4 gap-y-2 rounded-key border-(length:--stroke-quiet) border-line-strong bg-surface p-2";

/** Signo de un aviso: dibujo decorativo en un disco, nunca texto (el mensaje queda entero y solo). */
function Sign({ kind, className }: { kind: "check" | "cross"; className: string }) {
  return (
    <span aria-hidden="true" className={`grid size-7 shrink-0 place-items-center rounded-full ${className}`}>
      <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" focusable="false">
        <path d={kind === "check" ? "M5 12.5l4.5 4.5L19 7.5" : "M6 6l12 12M18 6L6 18"} />
      </svg>
    </span>
  );
}

export function PresentationsPage() {
  const { user } = useAuthUser();
  const { items, loading, error: listError } = usePresentations(user?.uid ?? "");
  const mine = useMySessions(user?.uid ?? null);
  const titles = new Map(items.map((p) => [p.id, p.title]));
  const navigate = useNavigate();
  const [issues, setIssues] = useState<string[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [fileName, setFileName] = useState<string | null>(null);
  const [sessionError, setSessionError] = useState<string | null>(null);

  async function onFile(file: File | undefined) {
    setIssues([]);
    setMessage(null);
    setFileName(file?.name ?? null);
    if (!file) return;
    if (file.size > MAX_PRESENTATION_BYTES) return setIssues(["El archivo supera 1 MB"]);
    let json: unknown;
    try {
      json = JSON.parse(await file.text());
    } catch {
      return setIssues(["El archivo no es JSON válido"]);
    }
    const parsed = parsePresentation(json);
    if (!parsed.ok) return setIssues(parsed.issues);
    setBusy(true);
    try {
      await callFunction("importPresentation", { presentation: json as object });
      setMessage("Presentación importada");
    } catch (e) {
      const serverIssues = e instanceof AppError ? e.details?.issues : undefined;
      setIssues(
        Array.isArray(serverIssues) && serverIssues.length > 0
          ? serverIssues.map(String)
          : [e instanceof AppError ? e.message : "No pudimos importar la presentación."],
      );
    } finally {
      setBusy(false);
    }
  }

  async function createSession(presentationId: string, versionId: string) {
    setSessionError(null);
    setBusy(true);
    try {
      const r = await callFunction<{ presentationId: string; versionId: string }, { sessionId: string }>("createSession", {
        presentationId,
        versionId,
      });
      navigate(`/control/${r.sessionId}`);
    } catch (e) {
      setSessionError(e instanceof AppError ? e.message : "No pudimos crear la sesión.");
      setBusy(false);
    }
  }

  return (
    <section className="grid gap-6">
      <h1 className={PAGE_TITLE}>Mis presentaciones</h1>

      <div className="grid gap-2">
        <label htmlFor="import-file" className="font-semibold">
          Importar presentación (JSON)
        </label>
        <div className={FILE_FIELD}>
          <input
            id="import-file"
            type="file"
            accept=".json,application/json"
            disabled={busy}
            onChange={(e) => void onFile(e.target.files?.[0])}
            className={FILE_INPUT}
          />
          <label htmlFor="import-file" aria-hidden="true" className={FILE_TRIGGER}>
            Elegir archivo
          </label>
          {fileName !== null && <span className="min-w-0 font-semibold [overflow-wrap:anywhere]">{fileName}</span>}
        </div>
        {issues.length > 0 && (
          // Validación: lista de problemas del archivo en un bloque con borde danger (no es un fallo de la app).
          <div role="alert" className="flex items-start gap-3 rounded-key border-(length:--stroke) border-danger bg-surface px-4 py-3 text-fg">
            <Sign kind="cross" className="bg-danger text-on-danger" />
            <ul className="grid min-w-0 flex-1 list-disc gap-1 self-center pl-5 font-semibold marker:text-danger [overflow-wrap:anywhere]">
              {issues.map((i, n) => (
                <li key={n}>{i}</li>
              ))}
            </ul>
          </div>
        )}
        {message && (
          <p role="status" className="flex items-center gap-3 rounded-key border-(length:--stroke) border-edge bg-success px-4 py-3 font-semibold text-on-success">
            {/* ✓ en disco de tinta (spec 7.6 y maqueta), sobre el bloque success. */}
            <Sign kind="check" className="bg-ink text-success" />
            {message}
          </p>
        )}
      </div>

      <ErrorBanner message={listError ?? sessionError} />
      {loading ? (
        <p role="status" className="font-semibold text-muted">Cargando…</p>
      ) : items.length === 0 ? (
        <p className="text-muted">Aún no tienes presentaciones. Importa un archivo JSON para empezar.</p>
      ) : (
        <ul className="grid gap-3">
          {items.map((p) => (
            <li key={p.id}>
              <Card className={ROW_CLASS}>
                <div className="min-w-0">
                  <p className={`text-xl [overflow-wrap:anywhere] ${CARD_TITLE}`}>{p.title}</p>
                  <p className="text-sm font-semibold text-muted">{p.label}</p>
                </div>
                <Button disabled={busy} onClick={() => void createSession(p.id, p.latestVersionId)} aria-label={`Crear sesión: ${p.title}`}>
                  Crear sesión
                </Button>
              </Card>
            </li>
          ))}
        </ul>
      )}

      <section aria-labelledby="my-sessions" className="grid gap-3">
        <h2 id="my-sessions" className={SECTION_TITLE}>
          Mis sesiones
        </h2>
        {mine.error ? (
          <div className="grid justify-items-start gap-2">
            <ErrorBanner message={mine.error.message} />
            <Button onClick={mine.retry}>Reintentar</Button>
          </div>
        ) : !mine.loaded ? (
          <p role="status" className="font-semibold text-muted">Cargando sesiones…</p>
        ) : mine.sessions.length === 0 ? (
          <p className="rounded-card border-(length:--stroke-quiet) border-dashed border-line-strong px-5 py-4 text-muted">Todavía no has creado sesiones</p>
        ) : (
          <ul className="grid gap-3">
            {mine.sessions.map((s) => (
              <li key={s.id}>
                <Card className={ROW_CLASS}>
                  <div className="min-w-0">
                    <p className={`text-xl [overflow-wrap:anywhere] ${CARD_TITLE}`}>{titles.get(s.presentationId) ?? "Presentación sin título"}</p>
                    <p className="text-sm text-muted">
                      Código {s.joinCode} · {STATUS_LABEL[s.status] ?? s.status} · {new Date(s.createdAtMs).toLocaleString("es")}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-3">
                    <Link to={`/control/${s.id}`} className={LINK_CLASS}>
                      Panel
                    </Link>
                    <Link to={`/reports/${s.id}`} className={LINK_CLASS}>
                      Reporte
                    </Link>
                  </div>
                </Card>
              </li>
            ))}
          </ul>
        )}
      </section>
    </section>
  );
}
