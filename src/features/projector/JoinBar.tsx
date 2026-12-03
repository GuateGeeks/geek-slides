import { QrCode } from "../../components/QrCode";

/** URL para leer en voz alta o teclear: sin protocolo ni query (el código va aparte y el QR lleva la URL completa). */
export function displayUrl(url: string): string {
  try {
    const u = new URL(url);
    return `${u.host}${u.pathname}`;
  } catch {
    return url;
  }
}

/** Barra inferior discreta mientras la sesión está en vivo. `responses` solo con la actividad abierta. */
export function JoinBar({ url, code, responses }: { url: string; code: string; responses: number | null }) {
  return (
    <footer className="flex items-center gap-8 border-t border-line bg-surface px-8 py-3">
      <p className="min-w-0 flex-1 text-[clamp(1.25rem,1.8vw,2.25rem)] leading-tight text-muted">
        Entra en <span className="font-semibold text-fg">{displayUrl(url)}</span> con el código{" "}
        <span className="font-display font-extrabold tracking-wide text-primary">{code}</span>
      </p>
      {responses !== null ? (
        <p className="shrink-0 rounded-full border border-line px-5 py-1 font-display text-[clamp(1.25rem,1.8vw,2.25rem)] font-bold tabular-nums text-fg">
          {`${responses} ${responses === 1 ? "respuesta" : "respuestas"}`}
        </p>
      ) : null}
      <QrCode value={url} label={`Código QR para unirse: ${url}`} size={96} />
    </footer>
  );
}
