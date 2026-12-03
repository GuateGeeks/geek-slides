import { useState, type FormEvent } from "react";
import { useNavigate, useSearchParams } from "react-router";
import { Button } from "../../components/Button";
import { ErrorBanner } from "../../components/ErrorBanner";
import { callFunction } from "../../lib/callFunction";
import { AppError } from "../../lib/errors";
import { ensureAnonymous } from "../auth/signIn";

const inputCls =
  "min-h-14 w-full rounded-xl border-2 border-line bg-surface px-4 py-3 text-lg text-fg placeholder:text-muted focus-visible:border-primary focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-secondary";

export function JoinPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [code, setCode] = useState((params.get("code") ?? "").toUpperCase());
  const [alias, setAlias] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
      setPending(false);
    }
  }

  return (
    <form onSubmit={submit} className="mx-auto grid max-w-md gap-6 pt-2">
      <div className="grid gap-2">
        <p className="font-display text-5xl leading-none font-extrabold tracking-tight">
          Geek Slides
        </p>
        <h1 className="text-xl font-semibold">Unirme a una sesión</h1>
        <p className="text-muted">Escribe el código que aparece en la pantalla principal.</p>
      </div>
      <ErrorBanner message={error} />
      <label className="grid gap-2 font-semibold">
        Código de sesión
        <input
          className={`${inputCls} border-b-4 border-b-primary text-center font-display text-4xl font-bold tracking-[0.3em] uppercase`}
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase())}
          autoCapitalize="characters"
          autoComplete="off"
          spellCheck={false}
          maxLength={12}
          required
        />
      </label>
      <label className="grid gap-2 font-semibold">
        Alias (opcional)
        <input className={inputCls} value={alias} onChange={(e) => setAlias(e.target.value)} maxLength={40} autoComplete="off" />
      </label>
      <p className="text-sm leading-relaxed text-muted">
        Guardamos tu alias opcional y tus respuestas hasta 30 días después de la sesión. Si das un alias, puede aparecer en la tabla de puntos.
      </p>
      <Button type="submit" size="lg" disabled={pending || code.trim() === ""}>
        Unirme
      </Button>
    </form>
  );
}
