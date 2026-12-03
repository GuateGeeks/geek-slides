import { Countdown } from "../../components/Countdown";
import { QrCode } from "../../components/QrCode";
import { usePresenceCount } from "../presenter/usePresenceCount";
import { displayUrl } from "./JoinBar";

type Props = {
  sessionId: string;
  title: string;
  url: string;
  code: string;
  timer: { endsAtMs: number; totalSec: number } | null;
};

/** Sala de espera: lo único que importa es que la sala sepa cómo entrar. */
export function Lobby({ sessionId, title, url, code, timer }: Props) {
  const connected = usePresenceCount(sessionId);
  return (
    <main className="relative grid h-full grid-cols-[minmax(0,1fr)_auto] items-center gap-[5vw] px-[6vw] py-[7vh]">
      {timer ? (
        <div className="projector-timer absolute right-[6vw] top-[5vh]">
          <Countdown endsAtMs={timer.endsAtMs} totalSec={timer.totalSec} size="lg" label="Empezamos en" />
        </div>
      ) : null}
      <div className="grid min-w-0 content-center gap-[6vh]">
        <h1 className="max-w-[16ch] font-display text-[clamp(3rem,6vw,7rem)] font-extrabold leading-[0.95] tracking-[-0.03em] text-balance">
          {title}
        </h1>
        <div className="grid gap-[2.5vh]">
          <p className="text-[clamp(1.5rem,2.4vw,2.75rem)] leading-tight text-muted">
            Entra en <span className="font-semibold text-fg">{displayUrl(url)}</span> con el código
          </p>
          <p className="font-display text-[clamp(3rem,7vw,8rem)] font-extrabold text-fg">
            <span className="sr-only">{code}</span>
            <span aria-hidden="true" className="flex flex-wrap gap-[0.12em]">
              {[...code].map((c, i) => (
                <span key={i} className="join-key">
                  {c}
                </span>
              ))}
            </span>
          </p>
        </div>
        <p className="flex items-center gap-3 text-[clamp(1.25rem,1.8vw,2rem)] text-muted">
          <span aria-hidden="true" className="inline-block size-3 rounded-full bg-primary" />
          <span className="font-semibold tabular-nums text-fg">{`${connected} ${connected === 1 ? "conectado" : "conectados"}`}</span>
        </p>
      </div>
      <div className="rounded-3xl bg-white p-4">
        <QrCode value={url} label={`Código QR para unirse: ${url}`} size={360} />
      </div>
    </main>
  );
}
