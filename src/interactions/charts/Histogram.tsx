import { BEFORE_COLOR, NOW_COLOR } from "./palette";

export interface HistogramBar {
  label: string;
  count: number;
  /** Conteo de la serie «Antes» para esta barra. */
  baseline?: number;
}

const fmt = (n: number) => n.toLocaleString("es");
const pctOf = (n: number, total: number) => (total > 0 ? Math.round((n / total) * 100) : 0);
const hatch = (color: string) => `repeating-linear-gradient(45deg, ${color} 0 3px, transparent 3px 6px)`;

/** Diferencia con signo: «+1,1», «−0,4» (U+2212) o «0». */
export function signedDiff(now: number, before: number): string {
  const d = Math.round((now - before) * 100) / 100;
  if (d === 0) return "0";
  return `${d > 0 ? "+" : "−"}${fmt(Math.abs(d))}`;
}

/**
 * Marca de una media: triángulo que apunta al valor en el eje, un trazo corto (discontinuo para «antes»)
 * y la etiqueta hacia el centro para no salirse por los bordes.
 */
function MeanMark({ kind, at, label }: { kind: "ahora" | "antes"; at: number; label: string }) {
  const toLeft = at > 50;
  return (
    <div className="relative h-[1.8em]">
      <span
        className={`absolute top-0 size-[0.8em] -translate-x-1/2 bg-current [clip-path:polygon(50%_0,100%_100%,0_100%)] ${kind === "antes" ? "opacity-60" : ""}`}
        style={{ left: `${at}%` }}
      />
      <span
        data-mean={kind}
        className={`absolute top-[0.8em] h-[0.9em] -translate-x-1/2 border-l-2 border-current ${kind === "antes" ? "border-dashed" : ""}`}
        style={{ left: `${at}%` }}
      />
      <span
        className="absolute top-[0.55em] whitespace-nowrap leading-none"
        style={toLeft ? { right: `calc(${100 - at}% + 0.6em)` } : { left: `calc(${at}% + 0.6em)` }}
      >
        {label}
      </span>
    </div>
  );
}

const PLOT_H = 10; // em de alto del área de barras (160 px con letra de 16 px; crece con el contexto)
const MANY = 12; // sobre este número de barras los conteos pasan a solo lectores de pantalla

/**
 * Histograma vertical en HTML/CSS propio. Ejes y texto heredan `currentColor`.
 * Con `baseline` dibuja «Antes» (trama) junto a «Ahora» (sólido). `min`/`step` posicionan las marcas de media.
 */
export function Histogram({
  bars,
  mean,
  baselineMean,
  min,
  step,
}: {
  bars: HistogramBar[];
  mean?: number | null;
  baselineMean?: number | null;
  min?: number;
  step?: number;
}) {
  const compare = bars.some((b) => b.baseline !== undefined);
  const total = bars.reduce((a, b) => a + b.count, 0);
  const baseTotal = bars.reduce((a, b) => a + (b.baseline ?? 0), 0);
  const peak = Math.max(1, ...bars.map((b) => Math.max(b.count, b.baseline ?? 0)));
  const many = bars.length > MANY;
  const barArea = PLOT_H - 2.25; // deja sitio al texto del conteo (dos líneas con «Ahora/Antes»)
  const h = (n: number) => `${(n / peak) * barArea}em`;
  const markerPct = (v: number) => (((v - (min ?? 0)) / (step ?? 1) + 0.5) / bars.length) * 100;
  const canMark = min !== undefined && step !== undefined && step > 0;

  return (
    <div className="grid gap-[0.75em]">
      {compare ? (
        <div className="flex flex-wrap gap-[1em] text-[0.875em] font-medium">
          <span className="inline-flex items-center gap-[0.4em]">
            <span aria-hidden="true" className="size-[0.85em] rounded-sm border border-current/40" style={{ background: hatch(BEFORE_COLOR) }} />
            Antes
          </span>
          <span className="inline-flex items-center gap-[0.4em]">
            <span aria-hidden="true" className="size-[0.85em] rounded-sm border border-current/60" style={{ background: NOW_COLOR }} />
            Ahora
          </span>
        </div>
      ) : null}
      <ul className="flex items-end gap-[0.25em] border-b border-current/40" style={{ height: `${PLOT_H + (many ? 0 : 1.25)}em` }}>
        {bars.map((b) => (
          <li key={b.label} className="flex h-full min-w-0 flex-1 flex-col justify-end">
            <div className="flex items-end justify-center gap-[0.125em]" style={{ height: `${PLOT_H}em` }}>
              {compare ? (
                <div className="flex h-full min-w-0 flex-1 flex-col justify-end">
                  <span className={many ? "sr-only" : "numerals text-center text-[0.75em]"}>
                    Antes {b.baseline ?? 0} · {pctOf(b.baseline ?? 0, baseTotal)} %
                  </span>
                  <div
                    aria-hidden="true"
                    className="rounded-t border border-b-0 border-current/40 motion-safe:transition-[height] motion-safe:duration-500"
                    style={{ height: h(b.baseline ?? 0), background: hatch(BEFORE_COLOR) }}
                  />
                </div>
              ) : null}
              <div className="flex h-full min-w-0 flex-1 flex-col justify-end">
                <span className={many ? "sr-only" : "numerals text-center text-[0.75em]"}>
                  {compare ? "Ahora " : ""}
                  {b.count} · {pctOf(b.count, total)} %
                </span>
                <div
                  aria-hidden="true"
                  className="rounded-t border border-b-0 border-current/60 motion-safe:transition-[height] motion-safe:duration-500"
                  style={{ height: h(b.count), background: NOW_COLOR }}
                />
              </div>
            </div>
            <span className="numerals mt-[0.25em] text-center text-[0.875em] font-medium">{b.label}</span>
          </li>
        ))}
      </ul>
      {canMark && (mean != null || baselineMean != null) ? (
        // Bajo las etiquetas del eje, en su propia franja: la marca nunca pasa sobre los conteos de las barras.
        <div data-mean-track="" aria-hidden="true" className="grid gap-[0.2em] text-[0.875em] font-semibold">
          {mean != null ? <MeanMark kind="ahora" at={markerPct(mean)} label="Media" /> : null}
          {baselineMean != null ? <MeanMark kind="antes" at={markerPct(baselineMean)} label="Media antes" /> : null}
        </div>
      ) : null}
      {compare ? (
        <div className="flex flex-wrap items-baseline gap-[0.75em]">
          <p className="font-semibold">
            {mean == null ? "Sin respuestas ahora" : `Media ${fmt(mean)}`}
            {baselineMean == null ? " (antes sin respuestas)" : ` (antes ${fmt(baselineMean)})`}
          </p>
          {mean != null && baselineMean != null ? <span className="numerals text-[1.125em] font-bold">{signedDiff(mean, baselineMean)}</span> : null}
        </div>
      ) : null}
    </div>
  );
}
