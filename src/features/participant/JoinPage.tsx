import { useState, type FormEvent } from "react";
import { useNavigate, useSearchParams } from "react-router";
import { Button } from "../../components/Button";
import { ErrorBanner } from "../../components/ErrorBanner";
import { callFunction } from "../../lib/callFunction";
import { AppError } from "../../lib/errors";
import { ensureAnonymous } from "../auth/signIn";

const inputCls =
  "min-h-11 w-full rounded-lg border border-slate-400 bg-white px-3 py-2 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-indigo-400";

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
    <form onSubmit={submit} className="grid gap-4">
      <h1 className="text-2xl font-bold">Unirme a una sesión</h1>
      <ErrorBanner message={error} />
      <label className="grid gap-1 font-medium">
        Código de sesión
        <input
          className={`${inputCls} text-xl uppercase tracking-widest`}
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase())}
          autoCapitalize="characters"
          autoComplete="off"
          spellCheck={false}
          maxLength={12}
          required
        />
      </label>
      <label className="grid gap-1 font-medium">
        Alias (opcional)
        <input className={inputCls} value={alias} onChange={(e) => setAlias(e.target.value)} maxLength={40} autoComplete="off" />
      </label>
      <p className="text-sm text-slate-700">Guardamos tu alias opcional y tus respuestas hasta 30 días después de la sesión.</p>
      <Button type="submit" disabled={pending || code.trim() === ""}>
        Unirme
      </Button>
    </form>
  );
}
