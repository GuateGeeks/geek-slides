import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { MAX_PRESENTATION_BYTES, parsePresentation } from "@geek-slides/shared";
import { Button } from "../../components/Button";
import { ErrorBanner } from "../../components/ErrorBanner";
import { callFunction } from "../../lib/callFunction";
import { AppError } from "../../lib/errors";
import { useAuthUser } from "../auth/useAuthUser";
import { useMySessions } from "./useMySessions";
import { usePresentations } from "./usePresentations";

const STATUS_LABEL = { lobby: "En espera", live: "En vivo", ended: "Finalizada" } as const;
const LINK_CLASS =
  "inline-flex min-h-11 items-center rounded border border-secondary px-4 font-semibold text-ink hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-secondary";

export function PresentationsPage() {
  const { user } = useAuthUser();
  const { items, loading, error: listError } = usePresentations(user?.uid ?? "");
  const mine = useMySessions(user?.uid ?? null);
  const titles = new Map(items.map((p) => [p.id, p.title]));
  const navigate = useNavigate();
  const [issues, setIssues] = useState<string[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sessionError, setSessionError] = useState<string | null>(null);

  async function onFile(file: File | undefined) {
    setIssues([]);
    setMessage(null);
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
      <h1 className="text-2xl font-bold">Mis presentaciones</h1>

      <div className="grid gap-2">
        <label htmlFor="import-file" className="font-semibold">
          Importar presentación (JSON)
        </label>
        <input
          id="import-file"
          type="file"
          accept=".json,application/json"
          disabled={busy}
          onChange={(e) => void onFile(e.target.files?.[0])}
          className="min-h-11 rounded border border-slate-400 bg-white p-2 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-secondary"
        />
        {issues.length > 0 && (
          <div role="alert" className="rounded-lg border border-red-700 bg-red-50 p-3 text-red-900">
            <span aria-hidden="true">⚠ </span>
            <ul className="list-disc pl-5">
              {issues.map((i, n) => (
                <li key={n}>{i}</li>
              ))}
            </ul>
          </div>
        )}
        {message && <p role="status">{message}</p>}
      </div>

      <ErrorBanner message={listError ?? sessionError} />
      {loading ? (
        <p role="status">Cargando…</p>
      ) : items.length === 0 ? (
        <p>Aún no tienes presentaciones. Importa un archivo JSON para empezar.</p>
      ) : (
        <ul className="grid gap-3">
          {items.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-300 bg-white p-4">
              <div>
                <p className="font-semibold">{p.title}</p>
                <p className="text-sm text-slate-700">{p.label}</p>
              </div>
              <Button disabled={busy} onClick={() => void createSession(p.id, p.latestVersionId)} aria-label={`Crear sesión: ${p.title}`}>
                Crear sesión
              </Button>
            </li>
          ))}
        </ul>
      )}

      <section aria-labelledby="my-sessions" className="grid gap-3">
        <h2 id="my-sessions" className="text-xl font-bold">
          Mis sesiones
        </h2>
        {mine.error ? (
          <div className="grid justify-items-start gap-2">
            <ErrorBanner message={mine.error.message} />
            <Button onClick={mine.retry}>Reintentar</Button>
          </div>
        ) : !mine.loaded ? (
          <p role="status">Cargando sesiones…</p>
        ) : mine.sessions.length === 0 ? (
          <p>Todavía no has creado sesiones</p>
        ) : (
          <ul className="grid gap-3">
            {mine.sessions.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-300 bg-white p-4">
                <div>
                  <p className="font-semibold">{titles.get(s.presentationId) ?? "Presentación sin título"}</p>
                  <p className="text-sm text-slate-700">
                    Código {s.joinCode} · {STATUS_LABEL[s.status] ?? s.status} · {new Date(s.createdAtMs).toLocaleString("es")}
                  </p>
                </div>
                <div className="flex gap-2">
                  <Link to={`/control/${s.id}`} className={LINK_CLASS}>
                    Panel
                  </Link>
                  <Link to={`/reports/${s.id}`} className={LINK_CLASS}>
                    Reporte
                  </Link>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </section>
  );
}
