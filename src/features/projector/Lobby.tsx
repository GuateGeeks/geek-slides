import type { CSSProperties, ReactNode } from "react";
import { BrandLogo } from "../../components/brand/BrandLogo";
import { Countdown } from "../../components/Countdown";
import { QrCode } from "../../components/QrCode";
import { Scenery } from "../../components/Scenery";
import { ClockChip } from "./ClockChip";
import { displayUrl } from "./JoinBar";

type Props = {
  title: string;
  url: string;
  code: string;
  timer: { endsAtMs: number; totalSec: number } | null;
  /** Cuenta de presencia: la escucha la página (un solo oyente por pestaña). */
  connected: number;
  /** Hueco `sala` de Geeky (spec 9.10): al pie de la columna izquierda, con su globo al lado. */
  mascot?: ReactNode;
};

/*
 * Tecla del código: crema con tinta y contorno; no se pulsa, así que no lleva caída. 122 × 142 px con cifra de
 * 104 px a 1920 × 1080; el tamaño de letra del párrafo manda y la tecla se mide en em.
 */
const KEY =
  "grid h-[1.365em] w-[1.173em] place-items-center rounded-[0.23em] border-(length:--stroke) border-edge bg-inverse text-on-inverse " +
  "motion-safe:animate-drop-in motion-safe:stagger";

/** Cámara: dibujo decorativo junto a la instrucción del QR. */
function CameraIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="size-[1.22em] shrink-0 text-accent-fg"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      focusable="false"
    >
      <path d="M4 8h3l1.6-2.5h6.8L17 8h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1Z" />
      <circle cx="12" cy="13.2" r="3.4" />
    </svg>
  );
}

/**
 * Sala de espera: lo único que importa es que la sala sepa cómo entrar. Columna izquierda: logo, título, la
 * dirección y el código en teclas, y Geeky al pie. Columna derecha: el cronómetro «Empezamos en» (si lo hay),
 * el QR sobre su loseta blanca con dos bloques detrás, la instrucción y cuántas personas hay conectadas.
 * Las medidas van en `vw` y `vh` sobre la maqueta de 1920 × 1080.
 */
export function Lobby({ title, url, code, timer, connected, mascot }: Props) {
  return (
    <main className="flex h-full gap-[5vw] pt-[5.5vh] pr-[5.4vw] pb-[5.2vh] pl-[5.83vw]">
      <div className="flex min-w-0 flex-1 flex-col">
        <BrandLogo className="block w-[clamp(12rem,17vw,21rem)] shrink-0" />
        <h1 className="mt-[4vh] font-display text-[clamp(3rem,min(6.67vw,11.85vh),8rem)] leading-[0.9] font-extrabold tracking-[-0.025em] text-balance font-stretch-[78%] motion-safe:animate-rise">
          {title}
        </h1>
        <p className="mt-[4vh] text-[clamp(1.5rem,2.08vw,2.5rem)] leading-tight text-muted">
          Entra en <span className="font-bold text-fg">{displayUrl(url)}</span> con el código
        </p>
        <p className="mt-[1.85vh] text-[clamp(3rem,min(5.42vw,9.63vh),6.5rem)] leading-none font-extrabold">
          <span className="sr-only">{code}</span>
          <span aria-hidden="true" className="flex flex-wrap gap-[0.154em]">
            {[...code].map((c, i) => (
              <span key={i} data-join-key="" className={KEY} style={{ "--i": i } as CSSProperties}>
                {c}
              </span>
            ))}
          </span>
        </p>
        {/* La caja de Geeky tiene aire alrededor del personaje: los márgenes negativos lo arriman al borde, como en la maqueta. */}
        <div className="mt-auto -mb-[3.7vh] -ml-[1vw] [--geeky-stage:clamp(10rem,22vh,15rem)]">{mascot}</div>
      </div>
      <div className="flex w-[32.3vw] shrink-0 flex-col items-end">
        {timer ? (
          <ClockChip labelled className="shrink-0">
            <Countdown endsAtMs={timer.endsAtMs} size="lg" label="Empezamos en" />
          </ClockChip>
        ) : null}
        {/* Sin fondo propio: la loseta blanca la pinta el QR y los dos bloques van detrás de ella. */}
        <div className="relative isolate mt-[2.8vh] mr-[0.8vw] w-[min(30.73vw,54.6vh)] shrink-0">
          <Scenery variant="projector-qr" />
          <QrCode value={url} label={`Código QR para unirse: ${url}`} size={590} className="h-auto w-full" />
        </div>
        <p className="mt-[3.2vh] flex items-center gap-[0.45em] self-center text-[clamp(1.375rem,1.875vw,2.25rem)] leading-tight font-semibold">
          <CameraIcon />
          Apunta la cámara de tu teléfono
        </p>
        {/* Se remonta con cada valor para hacer `tick`: un solo nodo de texto, nunca el viejo y el nuevo a la vez. */}
        <p
          key={connected}
          className="numerals mt-auto self-center pt-[1.5vh] text-[clamp(2.25rem,3.96vw,4.75rem)] leading-none font-extrabold whitespace-nowrap text-success-fg motion-safe:animate-tick"
        >
          {`${connected} ${connected === 1 ? "conectado" : "conectados"}`}
        </p>
      </div>
    </main>
  );
}
