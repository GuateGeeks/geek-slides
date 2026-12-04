/**
 * Aviso de error (spec 7.6): bloque danger con los tokens del contexto (claro u oscuro) y un ✕ en disco.
 * El signo es un dibujo decorativo, no texto: `role="alert"` anuncia el mensaje entero y solo.
 */
export function ErrorBanner({ message }: { message: string | null | undefined }) {
  if (!message) return null;
  return (
    <div role="alert" className="flex items-center gap-3 rounded-key border-(length:--stroke) border-edge bg-danger px-4 py-3 font-semibold text-on-danger">
      <span aria-hidden="true" className="grid size-7 shrink-0 place-items-center rounded-full bg-on-danger text-danger">
        <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="3.6" strokeLinecap="round" focusable="false">
          <path d="M6 6l12 12M18 6L6 18" />
        </svg>
      </span>
      {message}
    </div>
  );
}
