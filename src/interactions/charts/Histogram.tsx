import { Fragment } from "react";
import { BEFORE_COLOR, NOW_COLOR } from "./palette";

export interface HistogramBar {
  label: string;
  count: number;
  /** Conteo de la serie «Antes» para esta barra. */
  baseline?: number;
}

const fmt = (n: number) => n.toLocaleString("es");
const pctOf = (n: number, total: number) => (total > 0 ? Math.round((n / total) * 100) : 0);
// Trama de «Antes»: en em (3 px con letra de 16 px), para que en el proyector se siga viendo como trama y no como un gris.
const hatch = (color: string) => `repeating-linear-gradient(45deg, ${color} 0 0.1875em, transparent 0.1875em 0.375em)`;

/** Diferencia con signo: «+1,1», «−0,4» (U+2212) o «0». */
export function signedDiff(now: number, before: number): string {
  const d = Math.round((now - before) * 100) / 100;
  if (d === 0) return "0";
  return `${d > 0 ? "+" : "−"}${fmt(Math.abs(d))}`;
}

type Side = "left" | "right";

interface Mark {
  kind: "ahora" | "antes";
  /** Posición en % del ancho del gráfico. */
  at: number;
  label: string;
  /** Ancho que ocupa la etiqueta, en % de un gráfico estrecho (18 em, el del teléfono): estimación conservadora. */
  room: number;
}

const towardCenter = (at: number): Side => (at > 50 ? "left" : "right");

/**
 * Lado de la etiqueta de cada media si caben en una sola franja (hacia fuera del par, o hacia dentro junto a un borde);
 * null si chocarían, y entonces va una franja por media.
 */
function sharedSides(marks: Mark[]): Side[] | null {
  if (marks.length === 1) return [towardCenter(marks[0]!.at)];
  const [a, b] = marks as [Mark, Mark];
  const [l, r] = a.at <= b.at ? [a, b] : [b, a];
  const sideL: Side = l.at >= l.room ? "left" : "right";
  const sideR: Side = 100 - r.at >= r.room ? "right" : "left";
  const between = (sideL === "right" ? l.room : 0) + (sideR === "left" ? r.room : 0);
  if (between > 0 && r.at - l.at < between) return null;
  return a === l ? [sideL, sideR] : [sideR, sideL];
}

/**
 * Franja de marcas bajo el eje: triángulo que apunta al valor, trazo corto (discontinuo para «antes») y etiqueta.
 * Nunca pasa sobre los conteos de las barras.
 */
function MeanRow({ marks, sides }: { marks: Mark[]; sides: Side[] }) {
  return (
    <div className="relative h-[1.5em]">
      {marks.map((m, i) => (
        <Fragment key={m.kind}>
          <span
            className={`absolute top-0 size-[0.75em] -translate-x-1/2 bg-current [clip-path:polygon(50%_0,100%_100%,0_100%)] ${m.kind === "antes" ? "opacity-60" : ""}`}
            style={{ left: `${m.at}%` }}
          />
          <span
            data-mean={m.kind}
            className={`absolute top-[0.75em] h-[0.6em] -translate-x-1/2 border-l-2 border-current ${m.kind === "antes" ? "border-dashed" : ""}`}
            style={{ left: `${m.at}%` }}
          />
          <span
            className="absolute top-[0.3em] whitespace-nowrap leading-none"
            style={sides[i] === "left" ? { right: `calc(${100 - m.at}% + 0.6em)` } : { left: `calc(${m.at}% + 0.6em)` }}
          >
            {m.label}
          </span>
        </Fragment>
      ))}
    </div>
  );
}

const PLOT_H = 10; // em de alto del área de barras (160 px con letra de 16 px; crece con el contexto)
// Con «antes» el gráfico es más bajo: así la comparación, con su franja de medias y su pie, cabe en el panel del proyector.
const PLOT_H_COMPARE = 8.5;
const MANY = 12; // sobre este número de barras los conteos pasan a solo lectores de pantalla

/**
 * Histograma vertical en HTML/CSS propio. Ejes, texto y contornos heredan `currentColor`; los rellenos salen de
 * `palette.ts` («Ahora» sólido en el tono 1, «Antes» en `line-strong` con trama: el color nunca va solo).
 * Con `baseline` dibuja «Antes» junto a «Ahora». `min`/`step` posicionan las marcas de media.
 * Las columnas crecen como las barras (spec 8.2, «crecer»), a lo alto y con los mismos tokens.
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
  const plotH = compare ? PLOT_H_COMPARE : PLOT_H;
  // Deja sitio al texto del conteo: «n · p %» puede ocupar dos líneas; en la comparación solo se ve el número.
  const barArea = plotH - (compare ? 1.25 : 2.25);
  const h = (n: number) => `${(n / peak) * barArea}em`;
  const markerPct = (v: number) => (((v - (min ?? 0)) / (step ?? 1) + 0.5) / bars.length) * 100;
  const canMark = min !== undefined && step !== undefined && step > 0;
  const marks: Mark[] = [];
  if (canMark && mean != null) marks.push({ kind: "ahora", at: markerPct(mean), label: "Media", room: 20 });
  if (canMark && baselineMean != null) marks.push({ kind: "antes", at: markerPct(baselineMean), label: "Media antes", room: 32 });
  const shared = marks.length > 0 ? sharedSides(marks) : null;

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
      <ul className="flex items-end gap-[0.25em] border-b border-current/40" style={{ height: `${plotH + (many ? 0 : 1.25)}em` }}>
        {bars.map((b) => (
          <li key={b.label} className="flex h-full min-w-0 flex-1 flex-col justify-end">
            <div className="flex items-end justify-center gap-[0.125em]" style={{ height: `${plotH}em` }}>
              {compare ? (
                <div className="flex h-full min-w-0 flex-1 flex-col justify-end">
                  {/* Dos columnas por valor: a la vista solo el conteo, para que quepa; la serie la dicen la trama y la leyenda. */}
                  <span className={many ? "sr-only" : "numerals text-center text-[0.75em]"}>
                    <span className="sr-only">
                      Antes {b.baseline ?? 0} · {pctOf(b.baseline ?? 0, baseTotal)} %
                    </span>
                    <span aria-hidden="true">{b.baseline ?? 0}</span>
                  </span>
                  <div
                    aria-hidden="true"
                    className="rounded-t border border-b-0 border-current/40 motion-safe:transition-[height] motion-safe:duration-(--duration-slow) motion-safe:ease-standard"
                    style={{ height: h(b.baseline ?? 0), background: hatch(BEFORE_COLOR) }}
                  />
                </div>
              ) : null}
              <div className="flex h-full min-w-0 flex-1 flex-col justify-end">
                <span className={many ? "sr-only" : "numerals text-center text-[0.75em]"}>
                  {compare ? (
                    <>
                      <span className="sr-only">
                        Ahora {b.count} · {pctOf(b.count, total)} %
                      </span>
                      <span aria-hidden="true">{b.count}</span>
                    </>
                  ) : (
                    `${b.count} · ${pctOf(b.count, total)} %`
                  )}
                </span>
                <div
                  aria-hidden="true"
                  className="rounded-t border border-b-0 border-current/60 motion-safe:transition-[height] motion-safe:duration-(--duration-slow) motion-safe:ease-standard"
                  style={{ height: h(b.count), background: NOW_COLOR }}
                />
              </div>
            </div>
            <span className="numerals mt-[0.25em] text-center text-[0.875em] font-medium">{b.label}</span>
          </li>
        ))}
      </ul>
      {marks.length > 0 ? (
        // Bajo las etiquetas del eje, en su propia franja: la marca nunca pasa sobre los conteos de las barras.
        <div data-mean-track="" aria-hidden="true" className="-mt-[0.4em] grid gap-[0.15em] text-[0.875em] font-semibold">
          {shared ? <MeanRow marks={marks} sides={shared} /> : marks.map((m) => <MeanRow key={m.kind} marks={[m]} sides={[towardCenter(m.at)]} />)}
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
