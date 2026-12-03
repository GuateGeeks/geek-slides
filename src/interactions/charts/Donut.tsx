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

/** Dona en SVG propio. Colores de ejes/texto heredados de `currentColor`; cada segmento va en la leyenda con texto. */
export function Donut({ segments, total }: { segments: DonutSegment[]; total: number }) {
  const sum = segments.reduce((a, s) => a + s.value, 0);
  const drawn = segments.filter((s) => s.value > 0);
  const gap = drawn.length > 1 ? GAP : 0;
  const ariaLabel = segments.map((s) => `${s.label}: ${s.value} (${pctOf(s.value, total)} %)`).join(", ");
  let offset = 0;
  return (
    <div className="flex flex-wrap items-center gap-[1.5em]">
      <svg role="img" aria-label={ariaLabel} viewBox="0 0 120 120" className="size-[11em] shrink-0">
        <g transform="rotate(-90 60 60)" fill="none" strokeWidth="20">
          <circle cx="60" cy="60" r={R} stroke="currentColor" strokeOpacity="0.12" />
          {drawn.map((s, i) => {
            const len = (s.value / sum) * C;
            const dash = `${Math.max(len - gap, 0.01)} ${C}`;
            // Contorno currentColor bajo el arco: da ≥ 3:1 contra fondo claro y oscuro sea cual sea el tono.
            const el = (
              <g key={i}>
                <circle data-outline="" cx="60" cy="60" r={R} stroke="currentColor" strokeWidth="22" strokeDasharray={dash} strokeDashoffset={-offset} />
                <circle
                  data-segment=""
                  cx="60"
                  cy="60"
                  r={R}
                  stroke={s.color}
                  strokeDasharray={dash}
                  strokeDashoffset={-offset}
                  className="motion-safe:transition-[stroke-dasharray] motion-safe:duration-500"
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
      <ul className="grid gap-[0.5em]">
        {segments.map((s, i) => (
          <li key={i} className="flex items-center gap-[0.5em] font-medium">
            <span aria-hidden="true" className="inline-block size-[0.75em] shrink-0 rounded-sm border border-current/60" style={{ background: s.color }} />
            <span>{s.label}</span>
            {s.badge ? <span className="rounded border border-current/60 px-[0.4em] py-[0.1em] text-[0.75em] font-semibold">{s.badge}</span> : null}
            <span className="numerals ml-auto pl-[0.75em]">
              {s.value} · {pctOf(s.value, total)} %
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
