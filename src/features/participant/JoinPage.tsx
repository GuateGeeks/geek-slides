import { useEffect, useState, type FormEvent } from "react";
import { useNavigate, useSearchParams } from "react-router";
import { Button } from "../../components/Button";
import { ErrorBanner } from "../../components/ErrorBanner";
import { Scenery } from "../../components/Scenery";
import { Geeky } from "../../components/geeky/Geeky";
import { callFunction } from "../../lib/callFunction";
import { AppError } from "../../lib/errors";
import { useGeekyDirector } from "../../lib/geeky/useGeekyDirector";
import { ensureAnonymous } from "../auth/signIn";
// Teléfono bajo, o con el teclado ya abierto: la misma consulta que usa `Layout` para quitar el splash.
import { isShortViewport } from "./liveLayout";

/** Lo que tarda «Unirme» en parecer lento: entonces Geeky piensa. */
const JOIN_PENDING_MS = 800;
const JOIN_CONTEXT = { screen: "join", controlsNearby: false };

/* Campo (spec 7.6) en el escenario: pozo, borde fino `line-strong`, alto mínimo de 56 px y foco como contorno real. */
const FIELD =
  "min-h-14 w-full rounded-[0.875rem] border-(length:--stroke-quiet) border-line-strong bg-well px-4 text-fg placeholder:text-muted focus-visible:focus-ring";
/* El código es el pozo grande: Atkinson 800 con espaciado de 0.3em (la sangría compensa el del último carácter) y borde inferior `primary`. */
const CODE_FIELD = `${FIELD} border-b-4 border-b-primary py-3 text-center indent-[0.3em] text-4xl font-extrabold tracking-[0.3em] uppercase`;
const ALIAS_FIELD = `${FIELD} text-lg font-semibold`;
/*
 * Héroe compacto (teléfono bajo, o tras un error): `md` con el globo al lado. Los anteojos ocupan la franja central de
 * la caja: se recorta un 25 % arriba y abajo, y el globo reserva tres líneas (las frases de /join caben en tres).
 */
const COMPACT_HERO = "w-full [&>.geeky-stage]:my-[calc(var(--geeky-md)*-0.25)] [&>.geeky-balloon-slot]:[min-block-size:calc(3*1.3em+1.25rem)]";

export function JoinPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [code, setCode] = useState((params.get("code") ?? "").toUpperCase());
  const [alias, setAlias] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Se decide una vez, al montar: si el teclado encoge la ventana después, ni Geeky se recrea ni el campo se mueve.
  // Por eso todo lo que depende de la altura sale de este valor y no de una media query en las clases. Un error
  // también lo compacta (y así se queda): con el aviso, el héroe grande sacaría «Unirme» de la primera pantalla.
  const [short, setShort] = useState(isShortViewport);
  const { direction, emit } = useGeekyDirector("phone", "neutral", "join", JOIN_CONTEXT);

  // Señal de entrada: saluda una vez y queda en reposo.
  useEffect(() => {
    emit({ type: "appEntered" });
  }, [emit]);

  // Unirse tarda: Geeky piensa. Si la respuesta llega antes, no pasa nada.
  useEffect(() => {
    if (!pending) return;
    const timer = setTimeout(() => emit({ type: "joinPending" }), JOIN_PENDING_MS);
    return () => clearTimeout(timer);
  }, [pending, emit]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (pending) return;
    setPending(true);
    setError(null);
    try {
      await ensureAnonymous();
      const trimmed = alias.trim();
      const res = await callFunction<{ code: string; alias?: string }, { sessionId: string }>("joinSession", {
        code,
        ...(trimmed ? { alias: trimmed } : {}),
      });
      navigate(`/s/${res.sessionId}`);
    } catch (err) {
      setError(err instanceof AppError ? err.message : new AppError("UNAVAILABLE").message);
      setShort(true);
      setPending(false);
      // El aviso lleva el motivo; Geeky solo niega con la cabeza.
      emit({ type: "joinFailed" });
    }
  }

  return (
    // Tablero con la banda de puntos arriba, sangrado contra el margen de `Layout` (`px-4 py-6`): Geeky queda
    // a 2rem del borde superior y centrado, donde lo deja el splash. En pantallas anchas los puntos se apagan
    // hacia los lados para no cortarse en el borde de la columna.
    <div className={`board board--top -mx-4 -mt-6 px-4 pb-2 sm:[--board-mask:radial-gradient(ellipse_60%_24rem_at_50%_0,black,transparent)] ${short ? "pt-6" : "pt-8"}`}>
      {short ? (
        // Teléfono bajo (o tras un error): un solo bloque, el lila, asoma por el borde derecho a la altura del rótulo
        // «Geek Slides», que deja libre ese lado. El disco se oculta: quedaría detrás de Geeky, que en fila va a la izquierda.
        <div className="absolute inset-x-0 top-1 h-[11rem] sm:hidden [&_[data-block]:nth-child(2)]:hidden">
          <Scenery variant="phone-ended" />
        </div>
      ) : (
        // Escenografía detrás del héroe grande (la primera pantalla también promete color): dos bloques quietos que
        // salen por los bordes, junto a Geeky y por encima del título, nunca bajo un texto ni un campo. Anclada al
        // tablero, subida 2.5rem respecto a la pantalla final (que usa las mismas medidas). Sin ella en pantalla ancha.
        <div className="absolute inset-x-0 -top-10 h-96 sm:hidden">
          <Scenery variant="phone-ended" />
        </div>
      )}
      <div className="mx-auto grid max-w-md gap-3">
        {/* Héroe: `lg` con el globo debajo; en un teléfono bajo (o tras un error), `md` con el globo al lado, para no empujar el campo del código. */}
        <Geeky {...direction} size={short ? "md" : "lg"} balloon={short ? "end" : "below"} className={short ? COMPACT_HERO : "justify-self-center"} />
        <form onSubmit={submit} className="grid gap-4">
          <div className="grid gap-2">
            <p className={`font-display leading-none font-extrabold font-stretch-[80%] ${short ? "text-4xl" : "text-5xl"}`}>Geek Slides</p>
            <h1 className="font-display text-2xl leading-tight font-bold font-stretch-[90%] text-balance">Unirme a una sesión</h1>
            <p className="text-[1.0625rem] text-muted">Escribe el código que aparece en la pantalla principal.</p>
          </div>
          <ErrorBanner message={error} />
          <label className="grid gap-2 font-bold">
            Código de sesión
            <input
              className={CODE_FIELD}
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              autoCapitalize="characters"
              autoComplete="off"
              spellCheck={false}
              maxLength={12}
              required
            />
          </label>
          <label className="grid gap-2 font-bold">
            Alias (opcional)
            <input className={ALIAS_FIELD} value={alias} onChange={(e) => setAlias(e.target.value)} maxLength={40} autoComplete="off" />
          </label>
          <p className="text-sm leading-relaxed text-muted">
            Guardamos tu alias opcional y tus respuestas hasta 30 días después de la sesión. Si das un alias, puede aparecer en la tabla de puntos.
          </p>
          <Button type="submit" size="lg" disabled={pending || code.trim() === ""}>
            Unirme
          </Button>
        </form>
      </div>
    </div>
  );
}
