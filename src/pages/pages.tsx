import type { ReactNode } from "react";
import { Link, Outlet } from "react-router";
import { Button } from "../components/Button";
import { signInPresenter } from "../features/auth/signIn";
import { useAuthUser } from "../features/auth/useAuthUser";
import { AppError } from "../lib/errors";
import { ErrorBanner } from "../components/ErrorBanner";
import { useState } from "react";

const bigLink =
  "flex min-h-24 items-center justify-center rounded-xl px-6 py-4 text-xl font-bold focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-indigo-400";

export function HomePage() {
  return (
    <div className="grid gap-4">
      <h1 className="text-2xl font-bold">Geek Slides</h1>
      <Link to="/join" className={`${bigLink} bg-indigo-700 text-white hover:bg-indigo-800`}>
        Unirme a una sesión
      </Link>
      <Link to="/presentations" className={`${bigLink} border border-slate-400 bg-white hover:bg-slate-100`}>
        Mis presentaciones
      </Link>
    </div>
  );
}

export function Proximamente({ title }: { title: string }) {
  return (
    <section>
      <h1 className="text-2xl font-bold">{title}</h1>
      <p className="mt-2">Próximamente</p>
    </section>
  );
}

export function NotFoundPage() {
  return (
    <section>
      <h1 className="text-2xl font-bold">Página no encontrada</h1>
      <p className="mt-2">
        <Link to="/" className="underline">
          Volver al inicio
        </Link>
      </p>
    </section>
  );
}

/** Ruta protegida: exige usuario con Google (no anónimo). */
export function PresenterGate({ children }: { children?: ReactNode }) {
  const { user, loading } = useAuthUser();
  const [error, setError] = useState<string | null>(null);
  if (loading) return <p role="status">Cargando…</p>;
  if (!user || user.isAnonymous) {
    return (
      <section className="grid gap-4">
        <h1 className="text-2xl font-bold">Inicia sesión con Google</h1>
        <p>Necesitas una cuenta de presentador para entrar aquí.</p>
        <ErrorBanner message={error} />
        <Button
          onClick={() =>
            signInPresenter().catch((e: unknown) =>
              setError(e instanceof AppError ? e.message : "No pudimos iniciar sesión. Inténtalo de nuevo."),
            )
          }
        >
          Inicia sesión con Google
        </Button>
      </section>
    );
  }
  return <>{children ?? <Outlet />}</>;
}

// Marcadores de posición: las tareas 12-15 los reemplazan.
export const JoinPage = () => <Proximamente title="Unirme a una sesión" />;
export const ParticipantSessionPage = () => <Proximamente title="Sesión" />;
export const PresentationsPage = () => <Proximamente title="Mis presentaciones" />;
export const ControlPage = () => <Proximamente title="Panel de control" />;
export const PresentPage = () => <Proximamente title="Proyector" />;
export const EditorPage = () => <Proximamente title="Editor" />;
