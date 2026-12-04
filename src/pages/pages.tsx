import { useState, type ReactNode } from "react";
import { Link, Outlet } from "react-router";
import { Button, buttonClasses, keyShapeClasses } from "../components/Button";
import { ErrorBanner } from "../components/ErrorBanner";
import { GeekyStill } from "../components/geeky/GeekyStill";
import { PAGE_TITLE } from "../components/Layout";
import { signInPresenter } from "../features/auth/signIn";
import { useAuthUser } from "../features/auth/useAuthUser";
import { AppError } from "../lib/errors";

/** Enlace de texto de las herramientas: subrayado, con el alto de un objetivo táctil. */
const TEXT_LINK =
  "inline-flex min-h-11 items-center rounded-lg font-semibold text-primary-fg underline decoration-2 underline-offset-4 focus-visible:focus-ring";

export function HomePage() {
  return (
    <div className="grid gap-5">
      <h1 className={PAGE_TITLE}>Geek Slides</h1>
      {/* Tecla principal: la forma de una tecla grande con el relleno primary y la tinta fija. */}
      <Link to="/join" className={`${keyShapeClasses("lg")} border-(length:--stroke) border-edge bg-primary text-ink`}>
        Unirme a una sesión
      </Link>
      <Link to="/presentations" className={buttonClasses("ghost", "lg")}>
        Mis presentaciones
      </Link>
    </div>
  );
}

export function Proximamente({ title }: { title: string }) {
  return (
    <section className="grid gap-2">
      <h1 className={PAGE_TITLE}>{title}</h1>
      <p className="text-muted">Próximamente</p>
    </section>
  );
}

/**
 * Espera del chunk del proyector. Es una página de herramienta (clara): lleva el Geeky estático con su montura
 * original, nunca el animado, para no pedir Geeky Live antes de tiempo.
 */
export function ProjectorLoading() {
  return (
    <div className="grid justify-items-center gap-4 px-4 py-8 text-center">
      <div className="size-(--geeky-lg) text-geeky">
        <GeekyStill className="block size-full" />
      </div>
      <p role="status" className="text-xl font-semibold">Cargando proyector…</p>
    </div>
  );
}

export function ProjectorLoadError() {
  return (
    <section className="grid gap-4 py-8">
      <ErrorBanner message="No pudimos cargar el proyector." />
      <Button className="justify-self-start" onClick={() => window.location.reload()}>Reintentar</Button>
    </section>
  );
}

export function NotFoundPage() {
  return (
    <section className="grid gap-2">
      <h1 className={PAGE_TITLE}>Página no encontrada</h1>
      <p>
        <Link to="/" className={TEXT_LINK}>
          Volver al inicio
        </Link>
      </p>
    </section>
  );
}

/**
 * Espera de las herramientas del presentador: la pinta la puerta mientras llega la cuenta y la ruta del panel
 * mientras llega su chunk (al abrir `/control/…` directamente). Es el mismo aviso para que no haya salto entre ambas.
 */
export function PresenterLoading() {
  return <p role="status" className="font-semibold text-muted">Cargando…</p>;
}

/** Ruta protegida: exige usuario con Google (no anónimo). */
export function PresenterGate({ children }: { children?: ReactNode }) {
  const { user, loading } = useAuthUser();
  const [error, setError] = useState<string | null>(null);
  if (loading) return <PresenterLoading />;
  if (!user || user.isAnonymous) {
    return (
      <section className="grid gap-4">
        <h1 className={PAGE_TITLE}>Inicia sesión con Google</h1>
        <p className="text-muted">Necesitas una cuenta de presentador para entrar aquí.</p>
        <ErrorBanner message={error} />
        <Button
          size="lg"
          className="justify-self-start"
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

// Marcadores de posición: las tareas 12 y siguientes los reemplazan.
export const EditorPage = () => <Proximamente title="Editor" />;
