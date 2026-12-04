import { useId, useState } from "react";
import { useNavigate, useParams } from "react-router";
import { aggregate, isModerated, orderSlides, type Interaction, type Team } from "@geek-slides/shared";
import { Button } from "../../components/Button";
import { Card } from "../../components/Card";
import { Chip } from "../../components/Chip";
import { ErrorBanner } from "../../components/ErrorBanner";
import { PAGE_TITLE, SECTION_TITLE } from "../../components/Layout";
import { callFunction } from "../../lib/callFunction";
import { AppError } from "../../lib/errors";
import { getInteractionUi } from "../../interactions/registry";
import { TYPE_LABEL } from "../../interactions/typeLabels";
import { groupTexts, type TextRecord } from "../presenter/textGroups";
import { useSessionDoc } from "../sessions/useSessionDoc";
import { useVersion } from "../sessions/useVersion";
import { downloadText } from "./download";
import { useAllResponses, type ReportRecord } from "./useAllResponses";

const STATUS_LABEL = { lobby: "En espera", live: "En vivo", ended: "Finalizada" } as const;
/** Ficha de estado con los mismos tonos que la cabecera del panel (spec 11.3). */
const STATUS_TONE = { lobby: "quiet", live: "success", ended: "inverse" } as const;

type Format = "csv" | "json";

export function ReportsPage() {
  const { sessionId = "" } = useParams();
  const navigate = useNavigate();
  const { session, loaded: sessionLoaded, error: sessionError, retry: retrySession } = useSessionDoc(sessionId);
  const { version, error: versionError, retry: retryVersion } = useVersion(session?.presentationId, session?.versionId);
  const { records, loaded, error: responsesError, retry: retryResponses } = useAllResponses(sessionId);
  const [downloading, setDownloading] = useState<Format | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  const ended = session?.status === "ended";
  const ready = loaded && !responsesError;
  const activities = orderSlides(version?.slides ?? []).flatMap((s) => (s.interaction ? [s.interaction] : []));

  async function download(format: Format) {
    if (downloading || !ready) return;
    setDownloading(format);
    setFailure(null);
    try {
      const res = await callFunction<object, { filename: string; contentType: string; content: string }>("exportSession", { sessionId, format });
      downloadText(res.filename, res.contentType, res.content);
    } catch (err) {
      setFailure((err instanceof AppError ? err : new AppError("UNAVAILABLE")).message);
    } finally {
      setDownloading(null);
    }
  }

  async function remove() {
    if (deleting || !ended || !ready) return;
    if (!window.confirm("¿Borrar la sesión? Se eliminarán sus respuestas y no se puede deshacer.")) return;
    setDeleting(true);
    setFailure(null);
    try {
      await callFunction<object, { deleted: true }>("deleteSession", { sessionId });
      navigate("/presentations");
    } catch (err) {
      setFailure((err instanceof AppError ? err : new AppError("UNAVAILABLE")).message);
      setDeleting(false);
    }
  }

  if (sessionLoaded && !session && !sessionError) return <p role="status" className={SECTION_TITLE}>La sesión ya no existe</p>;

  return (
    <section className="grid gap-6" aria-label="Reporte de la sesión">
      <div className="grid justify-items-start gap-3">
        <h1 className={`${PAGE_TITLE} [overflow-wrap:anywhere]`}>{version?.title ? `Reporte: ${version.title}` : "Reporte"}</h1>
        {/* Estado en ficha y fechas en una sola línea apagada: la cabecera se lee de un vistazo. */}
        {session && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <Chip tone={STATUS_TONE[session.status]}>{STATUS_LABEL[session.status]}</Chip>
            {(session.createdAt || session.updatedAt) && (
              <p className="flex flex-wrap gap-x-2 text-muted">
                {session.createdAt && <span>Creada: {new Date(session.createdAt.toMillis()).toLocaleString("es")}</span>}
                {session.createdAt && session.updatedAt && <span aria-hidden="true">·</span>}
                {session.updatedAt && <span>Última actividad: {new Date(session.updatedAt.toMillis()).toLocaleString("es")}</span>}
              </p>
            )}
          </div>
        )}
      </div>
      <LoadError error={sessionError} message="No pudimos cargar la sesión." onRetry={retrySession} />
      <LoadError error={versionError} message="No pudimos cargar la presentación." onRetry={retryVersion} />
      <LoadError error={responsesError} message="No pudimos cargar las respuestas." onRetry={retryResponses} />
      <ErrorBanner message={failure} />
      {/* Teclas quietas (ninguna es «la acción siguiente» de la página). Las descargas van juntas; borrar, que no se
          deshace, va aparte y con texto danger (además pide confirmación). */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="ghost" disabled={!ready || downloading !== null} onClick={() => void download("csv")}>
            Descargar CSV
          </Button>
          <Button variant="ghost" disabled={!ready || downloading !== null} onClick={() => void download("json")}>
            Descargar JSON
          </Button>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {session && !ended && <p id="delete-hint" className="text-sm text-muted">Finaliza la sesión para poder borrarla</p>}
          <Button
            variant="ghost"
            className="text-danger-fg! disabled:text-muted!"
            disabled={!ended || !ready || deleting}
            aria-describedby={session && !ended ? "delete-hint" : undefined}
            onClick={() => void remove()}
          >
            Borrar sesión
          </Button>
        </div>
      </div>
      {!loaded && !responsesError && <p role="status" className="font-semibold text-muted">Cargando respuestas…</p>}
      {loaded && !responsesError && activities.map((interaction) => (
        <ActivityReport
          key={interaction.id}
          interaction={interaction}
          records={records.filter((r) => r.activityId === interaction.id)}
          allRecords={records}
          teams={version?.settings?.teams ?? null}
        />
      ))}
    </section>
  );
}

function ActivityReport({ interaction, records, allRecords, teams }: { interaction: Interaction; records: ReportRecord[]; allRecords: ReportRecord[]; teams: Team[] | null }) {
  const Results = getInteractionUi(interaction.type)?.Results;
  const n = records.length;
  const compareWith = interaction.type === "scale" ? interaction.config.compareWith : undefined;
  const baseline = compareWith ? allRecords.filter((r) => r.activityId === compareWith) : undefined;
  return (
    <article aria-label={interaction.prompt}>
      <Card className="grid gap-3">
        <h2 className={`${SECTION_TITLE} [overflow-wrap:anywhere]`}>{interaction.prompt}</h2>
        <p className="text-sm font-semibold text-muted">
          {TYPE_LABEL[interaction.type]} · {n} {n === 1 ? "respuesta" : "respuestas"}
        </p>
        {/* Sin respuestas, tres listas vacías solo serían ruido: la gráfica ya lo dice, y el texto libre (que no tiene
            gráfica) lo dice aquí. */}
        {isModerated(interaction.type) && n > 0 && <TextGroups records={records} />}
        {interaction.type === "free-text" && n === 0 && <p>Sin respuestas todavía</p>}
        {/* El texto libre ya se ve completo en los grupos: su resultado agregado repetiría los aprobados. */}
        {interaction.type !== "free-text" && Results && (
          <Results results={aggregate(interaction, records, { teams: teams ?? undefined, baseline })} activity={interaction} teams={teams} />
        )}
      </Card>
    </article>
  );
}

function TextGroups({ records }: { records: ReportRecord[] }) {
  const uid = useId();
  const { pending, approved, hidden } = groupTexts(records);
  const group = (id: string, title: string, rows: TextRecord[]) => (
    <section aria-labelledby={id} className="grid gap-2">
      <h3 id={id} className="font-bold">{`${title} (${rows.length})`}</h3>
      <ul className="grid gap-2">
        {rows.map((r) => (
          <li key={r.id} className="rounded-key border-(length:--stroke-quiet) border-line bg-surface-2 p-3">
            <p className="whitespace-pre-wrap break-words">{r.text}</p>
          </li>
        ))}
      </ul>
    </section>
  );
  return (
    <div className="grid gap-4">
      {group(`${uid}-pending`, "Pendientes", pending)}
      {group(`${uid}-approved`, "Aprobados", approved)}
      {group(`${uid}-hidden`, "Ocultos", hidden)}
    </div>
  );
}

function LoadError({ error, message, onRetry }: { error: AppError | null; message: string; onRetry: () => void }) {
  if (!error) return null;
  return (
    <>
      <ErrorBanner message={message} />
      <Button className="justify-self-start" onClick={onRetry}>Reintentar</Button>
    </>
  );
}
