export interface DonutSegment {
  label: string;
  value: number;
  color: string;
  /** Texto breve junto a la etiqueta de la leyenda (p. ej. «Más votada»). */
  badge?: string;
}

const R = 48;
const C = 2 * Math.PI * R;
const GAP = 2;

const pctOf = (value: number, total: number) => (total > 0 ? Math.round((value / total) * 100) : 0);

/*
 * Etiqueta de la leyenda («Más votada»): la misma pieza `inverse` de las barras (spec 7.6), a 14 px en teléfono y
 * panel y a 30 px en el proyector (`stage`). En el escenario entra con `stamp`; en las herramientas claras, de golpe.
 *
 * `BADGE_SIZE` repite las medidas de `LOOK.*.tag` de multiple-choice/ResultsBars.tsx y `BADGE`, su tono `inverse`: no
 * se importan porque ese módulo importa este. Se cambian a la vez; `ResultsBars.test.tsx` falla si dejan de coincidir.
 */
const BADGE = "inline-flex shrink-0 items-center bg-inverse leading-none font-bold whitespace-nowrap text-on-inverse dark-ctx:motion-safe:animate-stamp";
const BADGE_SIZE = {
  base: "min-h-[1.72em] rounded-[0.5em] px-[0.64em] text-[0.875em]",
  stage: "min-h-[1.47em] rounded-[0.33em] px-[0.53em] text-[0.71em]",
} as const;

/**
 * Dona en SVG propio. Los arcos llevan el color de su serie (los dos pasos de la paleta) sobre un contorno en `edge`;
 * el anillo de fondo, el total y la muestra de la leyenda heredan `currentColor`. Cada segmento va en la leyenda con
 * texto: el color nunca es el único canal. `stage` (proyector) solo ajusta medidas: una dona algo menor, para que la leyenda quepa debajo, y la etiqueta a 30 px.
 */
export function Donut({ segments, total, stage = false }: { segments: DonutSegment[]; total: number; stage?: boolean }) {
  const sum = segments.reduce((a, s) => a + s.value, 0);
  const drawn = segments.filter((s) => s.value > 0);
  const gap = drawn.length > 1 ? GAP : 0;
  const ariaLabel = segments.map((s) => `${s.label}: ${s.value} (${pctOf(s.value, total)} %)`).join(", ");
  let offset = 0;
  return (
    // La leyenda va al lado de la dona si caben las dos; si no, debajo y a todo el ancho.
    <div className="flex flex-wrap items-center justify-center gap-x-[1.5em] gap-y-[1em]">
      <svg role="img" aria-label={ariaLabel} viewBox="0 0 120 120" className={`shrink-0 ${stage ? "size-[9em]" : "size-[11em]"}`}>
        <g transform="rotate(-90 60 60)" fill="none" strokeWidth="20">
          <circle cx="60" cy="60" r={R} stroke="currentColor" strokeOpacity="0.12" />
          {drawn.map((s, i) => {
            const len = (s.value / sum) * C;
            const dash = `${Math.max(len - gap, 0.01)} ${C}`;
            // Contorno en `edge` bajo el arco (spec 11.2): la tinta sobre fondo claro, el borde oscuro de las piezas vivas en el escenario.
            const el = (
              <g key={i}>
                <circle data-outline="" cx="60" cy="60" r={R} stroke="var(--color-edge)" strokeWidth="22" strokeDasharray={dash} strokeDashoffset={-offset} />
                <circle
                  data-segment=""
                  cx="60"
                  cy="60"
                  r={R}
                  stroke={s.color}
                  strokeDasharray={dash}
                  strokeDashoffset={-offset}
                  className="motion-safe:transition-[stroke-dasharray] motion-safe:duration-(--duration-slow) motion-safe:ease-standard"
                />
              </g>
            );
            offset += len;
            return el;
          })}
        </g>
        <text x="60" y="60" textAnchor="middle" dominantBaseline="central" fill="currentColor" fontSize="22" fontWeight="700" className="numerals">
          {total}
        </text>
      </svg>
      <ul className="grid min-w-0 flex-[1_1_12em] gap-[0.5em]">
        {segments.map((s, i) => (
          <li key={i} className="flex items-center gap-[0.5em] font-semibold">
            <span aria-hidden="true" className="inline-block size-[0.75em] shrink-0 rounded-[0.2em] border border-current/60" style={{ background: s.color }} />
            <span className="min-w-0 leading-[1.2] break-words">{s.label}</span>
            {s.badge ? <span className={`${BADGE} ${stage ? BADGE_SIZE.stage : BADGE_SIZE.base}`}>{s.badge}</span> : null}
            <span className="numerals ml-auto shrink-0 pl-[0.75em] font-extrabold whitespace-nowrap">
              {s.value} · {pctOf(s.value, total)} %
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
