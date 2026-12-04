import type { ReactNode } from "react";
import { Chip } from "../../components/Chip";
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

/**
 * Barra de unión mientras la sesión está en vivo: `surface` opaca con una línea arriba. `responses` solo con la
 * actividad abierta; su pastilla se remonta con cada valor (`key`) para hacer `tick`, y sigue siendo un solo nodo
 * de texto. `mascot` es el hueco `bar` de Geeky (spec 9.10): entre el texto y el QR, con su sitio reservado para
 * que la barra no cambie al llegar o irse.
 */
export function JoinBar({ url, code, responses, mascot }: { url: string; code: string; responses: number | null; mascot?: ReactNode }) {
  return (
    <footer className="relative z-30 flex items-center gap-[1.5vw] border-t-(length:--stroke-quiet) border-line bg-surface py-3 pr-[2.5vw] pl-[5.83vw]">
      <p className="min-w-0 text-[clamp(1.25rem,1.67vw,2rem)] leading-tight text-muted">
        Entra en <span className="font-bold text-fg">{displayUrl(url)}</span> con el código{" "}
        <span className="ms-[0.5em] text-[1.25em] leading-none font-extrabold tracking-widest whitespace-nowrap text-accent-fg">{code}</span>
      </p>
      {responses !== null ? (
        <Chip key={responses} className="numerals shrink-0 [--chip-size:clamp(1.125rem,1.46vw,1.75rem)] motion-safe:animate-tick">
          {`${responses} ${responses === 1 ? "respuesta" : "respuestas"}`}
        </Chip>
      ) : null}
      <div className="ms-auto flex shrink-0 items-center gap-[1.5vw]">
        <span className="grid size-(--geeky-md) place-items-center">{mascot}</span>
        <QrCode value={url} label={`Código QR para unirse: ${url}`} size={96} />
      </div>
    </footer>
  );
}
