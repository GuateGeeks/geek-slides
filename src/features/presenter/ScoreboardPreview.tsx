import { computeScoreboard, type Interaction, type Slide, type Team } from "@geek-slides/shared";
import { Button } from "../../components/Button";
import { Card } from "../../components/Card";
import { ErrorBanner } from "../../components/ErrorBanner";
import { Scoreboard } from "../projector/Scoreboard";
import { useMembers } from "./useMembers";
import { useQuizResponses } from "./useQuizResponses";

type Quiz = Extract<Interaction, { type: "quiz" }>;

/**
 * Vista previa privada de la tabla de puntos con los alias reales (calculada en el cliente con lo que el dueño ya puede leer)
 * y el interruptor que decide si el proyector muestra los alias. Los alias son texto sin moderar: se revisan aquí antes de proyectarlos.
 */
export function ScoreboardPreview({
  sessionId,
  slides,
  teams,
  teamsFormed,
  showAliases,
  disabled,
  onToggle,
}: {
  sessionId: string;
  slides: Slide[];
  teams: Team[] | null;
  teamsFormed: boolean;
  showAliases: boolean;
  disabled: boolean;
  onToggle: (enabled: boolean) => void;
}) {
  const quizzes = slides.flatMap((s) => (s.interaction?.type === "quiz" ? [s.interaction as Quiz] : []));
  const { members, error: membersError, retry: retryMembers } = useMembers(sessionId, true);
  const { responses, error: responsesError, retry: retryResponses } = useQuizResponses(
    sessionId,
    quizzes.map((q) => q.id),
  );
  const preview = computeScoreboard({ quizzes, responses, members, teams: teamsFormed ? teams : null, showAliases: true });
  const error = membersError ?? responsesError;

  return (
    // En pantalla estrecha comparte puesto con «Resultados (privados)»: van tras los controles (ver ControlPage).
    <section aria-labelledby="sb-preview-heading" className="order-9 lg:order-none">
      <Card className="grid gap-3">
        <h2 id="sb-preview-heading" className="font-display text-xl leading-[1.1] font-extrabold font-stretch-[88%]">
          Vista previa de la tabla (privada)
        </h2>
        <div className="grid gap-1">
          <label className="flex min-h-11 items-center gap-3 font-medium has-[:disabled]:text-muted">
            <input
              type="checkbox"
              className="size-6 shrink-0 accent-secondary focus-visible:focus-ring"
              checked={showAliases}
              disabled={disabled}
              aria-describedby="sb-preview-help"
              onChange={() => onToggle(!showAliases)}
            />
            Mostrar alias en la tabla del proyector
          </label>
          <p id="sb-preview-help" className="text-muted">
            Revisa los nombres antes de mostrarlos.
          </p>
        </div>
        {error ? (
          <>
            <ErrorBanner message="No pudimos cargar la vista previa." />
            <Button
              className="justify-self-start"
              onClick={() => {
                retryMembers();
                retryResponses();
              }}
            >
              Reintentar
            </Button>
          </>
        ) : (
          // Los rellenos de equipo de la tabla ya llevan su contorno de 2 px en edge (spec 7.3): sobre blanco lo necesitan.
          <Scoreboard scoreboard={preview} teams={teams} />
        )}
      </Card>
    </section>
  );
}
