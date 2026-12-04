import { useState, type CSSProperties, type ReactNode } from "react";
import type { ActivityResults, MultipleChoiceConfig, PublicActivity } from "@geek-slides/shared";
import { Donut } from "../charts/Donut";
import { seriesColor } from "../charts/palette";

const LEADER = "Más votada";

/*
 * Piezas de «Barras» (spec 7.6) que comparten los tres resultados con barras: opción múltiple (aquí), quiz y voto
 * entre equipos. Una fila es: tecla decorativa (letra o número), rótulo con sus etiquetas, «conteo · %» y la barra
 * sobre su pista.
 *
 * Contrato de marcado: el elemento cuyo texto suelto es el rótulo y el del «conteo · %» son hijos del mismo `<li>`.
 * `tests/e2e/flujo.spec.ts` (que no se edita) localiza cada fila subiendo un nivel desde el rótulo y busca ahí el
 * conteo. Por eso el rótulo no lleva un elemento propio dentro de una celda: su texto cuelga del elemento que es hijo
 * de la fila y la etiqueta que lo acompaña va dentro, como elemento hijo.
 *
 * Todo mide en em: el anfitrión fija la letra base y la fila crece con ella. Hay dos juegos de proporciones porque la
 * spec 7.2 fija tamaños distintos en cada superficie:
 * - sin `stage` (teléfono, panel y reportes; base de 16 px): rótulo 17 px, conteo 18 px, etiquetas 14 px, tecla de 30 px.
 * - con `stage` (panel del proyector; base de unos 42 px a 1920): rótulo 38 px, conteo 60 px, etiquetas 30 px, tecla de 60 px.
 */
interface BarLook {
  list: string;
  row: string;
  key: string;
  /** Rótulo: su letra y la separación con las etiquetas que lleva dentro (en em del rótulo). */
  label: string;
  /** Devuelve a las etiquetas que van dentro del rótulo la letra base de la fila (1 / la letra del rótulo). */
  inlineTags: string;
  /** Separaciones de la línea de etiquetas que va bajo el rótulo (en em de la fila). */
  tagRow: string;
  value: string;
  /** Medidas de la etiqueta. Las repite `BADGE_SIZE` de charts/Donut.tsx (este módulo lo importa, no al revés): se cambian a la vez. */
  tag: string;
}

const LOOK: Record<"base" | "stage", BarLook> = {
  base: {
    list: "grid gap-[0.75em]",
    row: "gap-x-[0.625em] gap-y-[0.375em]",
    key: "size-[1.875em] rounded-[0.5625em] text-[1em]",
    // 8 px y 6 px, como `tagRow`, pero en em del rótulo (17 px).
    label: "gap-x-[0.47em] gap-y-[0.35em] text-[1.0625em] leading-[1.2]",
    inlineTags: "text-[0.9412em]",
    tagRow: "gap-x-[0.5em] gap-y-[0.375em]",
    value: "text-[1.125em]",
    tag: "min-h-[1.72em] rounded-[0.5em] px-[0.64em] text-[0.875em]",
  },
  stage: {
    list: "grid gap-[0.52em]",
    row: "gap-x-[0.47em] gap-y-[0.24em]",
    key: "size-[1.77em] rounded-[0.47em] text-[0.8em]",
    label: "gap-x-[0.44em] gap-y-[0.22em] text-[0.9em] leading-[1.1]",
    inlineTags: "text-[1.1111em]",
    tagRow: "gap-x-[0.4em] gap-y-[0.2em]",
    value: "text-[1.42em]",
    tag: "min-h-[1.47em] rounded-[0.33em] px-[0.53em] text-[0.71em]",
  },
};

const lookOf = (stage: boolean): BarLook => (stage ? LOOK.stage : LOOK.base);

/** Borde de las piezas de resultados: 0.08em (spec 7.2), con un mínimo de 2 px para que no se pierda a 16 px. */
const RESULT_STROKE = "border-[length:max(0.08em,2px)]";

/** Pista: pozo de 1em de alto con 0.12em de relleno interior. */
const TRACK = "h-[1em] rounded-full bg-well p-[0.12em]";

/*
 * «Crecer» (spec 8.2): las tres clases exactas, todas con `motion-safe:`. El primer pintado crece desde cero por la
 * regla `[data-bar]` de theme.css. En el escenario las barras crecen escalonadas (8.5): cada fila espera su turno con
 * el índice de `--i` (topado en 4) y, si el anfitrión lo pide, además `--grow-wait`. En las herramientas claras
 * crecen todas a la vez (8.6). El turno es solo de la entrada: la lista pone `--grow-turn` a 0 cuando termina de
 * crecer la primera barra y, desde ahí, cada actualización en vivo mueve su barra sin esperar.
 */
const GROW =
  "motion-safe:transition-[width] motion-safe:duration-(--duration-slow) motion-safe:ease-standard " +
  "dark-ctx:motion-safe:[transition-delay:calc((var(--grow-wait,0ms)_+_min(var(--i,0),4)_*_var(--stagger))_*_var(--grow-turn,1))]";

/*
 * `stamp` de una etiqueta (8.2), solo en el escenario: llega cuando ha terminado de crecer la última barra. `--n` es
 * el índice de la última fila y lo pone la lista. No depende de `--grow-turn`: cambiarle el retraso a una animación
 * en curso la movería.
 */
const STAMP_AFTER_BARS =
  "dark-ctx:motion-safe:animate-stamp " +
  "dark-ctx:motion-safe:[animation-delay:calc(var(--grow-wait,0ms)_+_var(--duration-slow)_+_min(var(--n,0),4)_*_var(--stagger))]";

const TAG_TONES = {
  inverse: "bg-inverse text-on-inverse",
  success: "bg-success text-on-success",
  outline: `${RESULT_STROKE} border-line-strong text-fg`,
} as const;

/**
 * Etiqueta (spec 7.6): «Más votada» (`inverse`), «Correcta» (`success`), «Tu respuesta» (`outline`). Sin giro.
 * El texto queda entero en un solo elemento: sin `glyph` es la propia etiqueta; con `glyph` (un signo de texto
 * decorativo, «✓ » o «✕ ») va en su `<span>`, junto al del signo, que es `aria-hidden`.
 */
export function ResultTag({
  tone,
  stage = false,
  stamp = false,
  glyph,
  children,
}: {
  tone: keyof typeof TAG_TONES;
  stage?: boolean;
  /** Entra con `stamp` cuando las barras han terminado de crecer. */
  stamp?: boolean;
  glyph?: string;
  children: string;
}) {
  const className = `inline-flex shrink-0 items-center gap-[0.3em] leading-none font-bold whitespace-nowrap ${lookOf(stage).tag} ${TAG_TONES[tone]} ${stamp ? STAMP_AFTER_BARS : ""}`.trim();
  if (glyph === undefined) return <span className={className}>{children}</span>;
  return (
    <span className={className}>
      <span aria-hidden="true">{glyph}</span>
      <span>{children}</span>
    </span>
  );
}

/** Largo máximo de un rótulo (en caracteres) para que su etiqueta vaya dentro de él, a su lado si cabe. */
const INLINE_TAG_MAX_LABEL = 20;

const KEY_SHAPE = "numerals grid shrink-0 place-items-center leading-none font-extrabold";

/**
 * Tecla de la letra de una opción (A, B, C…): decorativa, porque la identidad la llevan el rótulo, el conteo y el
 * porcentaje. Con `color` es la tecla de la serie; la letra va en la tinta de la paleta (`on-sky`: «sky» es el tono 2,
 * y su tinta, blanca sobre el paso profundo y oscura sobre el vivo, sirve a los ocho, spec 7.3). Sin `color`, el
 * aspecto lo da `className` (los estados del quiz).
 */
export function LetterKey({ index, stage = false, color, className = "" }: { index: number; stage?: boolean; color?: string; className?: string }) {
  return (
    <span
      aria-hidden="true"
      data-letter-key=""
      className={`${KEY_SHAPE} ${RESULT_STROKE} ${lookOf(stage).key} ${color ? "border-edge text-on-sky" : ""} ${className}`.replace(/\s+/g, " ").trim()}
      style={color ? { backgroundColor: color } : undefined}
    >
      {String.fromCharCode(65 + index)}
    </span>
  );
}

/**
 * Tecla del número de un equipo: decorativa (el número ya va en «Equipo N · Nombre»). Relleno del equipo con su
 * tinta y el contorno `border-2 border-edge` de todo relleno de equipo (spec 7.3).
 */
export function TeamKey({ number, stage = false, bg, fg }: { number: number; stage?: boolean; bg: string; fg: string }) {
  return (
    <span aria-hidden="true" data-team-key="" className={`${KEY_SHAPE} border-2 border-edge ${lookOf(stage).key}`} style={{ backgroundColor: bg, color: fg }}>
      {number}
    </span>
  );
}

/**
 * Lista de filas de barras. `rows` es el número de filas: sitúa el `stamp` de las etiquetas tras la última barra.
 * El escalonado es de la entrada (spec 8.5): al terminar la primera transición de una barra, la lista anula el turno
 * de todas (`--grow-turn: 0`). Las barras que aún esperan el suyo no se alteran: una transición ya creada conserva
 * su retraso.
 */
export function BarList({ stage = false, rows, children }: { stage?: boolean; rows: number; children: ReactNode }) {
  const [entered, setEntered] = useState(false);
  return (
    <ul
      className={lookOf(stage).list}
      style={{ "--n": Math.max(rows - 1, 0), ...(entered ? { "--grow-turn": 0 } : null) } as CSSProperties}
      onTransitionEnd={
        entered
          ? undefined
          : (event) => {
              if ((event.target as Element).hasAttribute("data-bar")) setEntered(true);
            }
      }
    >
      {children}
    </ul>
  );
}

/**
 * Fila de una barra. El rótulo es texto de quien escribió la presentación: se pinta como texto plano, suelto en su
 * elemento (hijo de la fila, como el conteo), y parte la línea aunque no tenga espacios, sin empujar el conteo.
 */
export function BarRow({
  stage = false,
  index,
  keycap,
  label,
  labelClassName = "font-semibold",
  tags,
  tagsBelow = false,
  inlineTags = false,
  count,
  pct,
  barClassName = "",
  barColor,
}: {
  stage?: boolean;
  /** Posición de la fila en la lista: escalona el crecimiento de su barra. */
  index: number;
  /** Tecla decorativa (`LetterKey` o `TeamKey`); sin ella el rótulo ocupa también su columna. */
  keycap?: ReactNode;
  label: string;
  labelClassName?: string;
  tags?: ReactNode;
  /** Las etiquetas van siempre en su propia línea, bajo el rótulo y hasta el borde derecho (el quiz en teléfono y panel). */
  tagsBelow?: boolean;
  /**
   * Las etiquetas van dentro del elemento del rótulo sea cual sea su largo; si no caben, `flex-wrap` las baja en ese
   * mismo elemento (el «✓ Correcta» del quiz, V-herramientas-19).
   */
  inlineTags?: boolean;
  count: number;
  pct: number;
  barClassName?: string;
  /** Color del relleno cuando no lo da una clase (serie o equipo). */
  barColor?: string;
}) {
  const look = lookOf(stage);
  // Con un rótulo corto la etiqueta va dentro de su elemento: a su lado si los dos caben en la línea («Sí, la creo ·
  // Más votada») y, si no, debajo (`flex-wrap`), sin estrechar el rótulo ni mover el conteo. Con uno largo va
  // siempre en su propia línea, salvo con `inlineTags`.
  const below = tagsBelow || (!inlineTags && label.length > INLINE_TAG_MAX_LABEL);
  // Sin tecla no hay sangría: lo que iría bajo el rótulo ocupa todo el ancho.
  const underLabel = keycap ? "col-start-2 -col-end-1" : "col-span-full";
  return (
    <li className={`grid grid-cols-[auto_minmax(0,1fr)_auto] items-center ${look.row}`} style={{ "--i": index } as CSSProperties}>
      {keycap}
      {/* El texto es un elemento flexible anónimo: `wrap-anywhere` le deja encogerse por debajo de su palabra más larga. */}
      <span className={`flex min-w-0 flex-wrap items-center wrap-anywhere ${look.label} ${labelClassName} ${keycap ? "" : "col-span-2"}`.replace(/\s+/g, " ").trim()}>
        {label}
        {tags && !below ? <span className={`contents ${look.inlineTags}`}>{tags}</span> : null}
      </span>
      <span className={`numerals shrink-0 leading-none font-extrabold whitespace-nowrap ${look.value}`}>
        {count} · {pct} %
      </span>
      {/* En su propia línea las etiquetas llegan hasta el borde derecho: no compiten con el conteo por el ancho. */}
      {tags && below ? <span className={`flex flex-wrap ${underLabel} ${look.tagRow}`}>{tags}</span> : null}
      {/* Teléfono y panel: la pista va sangrada bajo el rótulo. Proyector: a todo el ancho, como en la maqueta. */}
      <div aria-hidden="true" data-track="" className={`${TRACK} ${stage ? "col-span-full" : underLabel}`}>
        {/* Un valor pequeño sigue viéndose (mínimo de 0.3em); una barra vacía no deja ver ni su contorno. */}
        <div
          data-bar=""
          className={`h-full rounded-full ${GROW} ${pct > 0 ? "min-w-[0.3em]" : "invisible"} ${barClassName}`.trim()}
          style={{ width: `${pct}%`, backgroundColor: barColor }}
        />
      </div>
    </li>
  );
}

/** Resultados de opción múltiple: barras (o dona, según `resultMode`). `stage` lo pasa el proyector. */
export function ResultsBars({ results, activity, stage = false }: { results: ActivityResults; activity: PublicActivity; stage?: boolean }) {
  if (results.type !== "multiple-choice") return null;
  const options = (activity.config as MultipleChoiceConfig).options;
  if (results.respondents === 0) return <p>Sin respuestas todavía</p>;
  // «Más votada» solo si hay un único primer lugar con votos.
  const counts = options.map((o) => results.counts[o.id] ?? 0);
  const top = Math.max(...counts);
  const leaderId = top > 0 && counts.filter((c) => c === top).length === 1 ? options[counts.indexOf(top)]?.id : undefined;

  if (activity.type === "multiple-choice" && activity.resultMode === "donut") {
    return (
      <Donut
        stage={stage}
        total={results.respondents}
        segments={options.map((o, i) => ({
          label: o.label,
          value: results.counts[o.id] ?? 0,
          color: seriesColor(i),
          badge: o.id === leaderId ? LEADER : undefined,
        }))}
      />
    );
  }

  // El color de cada barra es el de su opción en el teléfono (spec 7.3); los dos pasos de la paleta pasan 3:1 sobre
  // el pozo sin contorno.
  return (
    <BarList stage={stage} rows={options.length}>
      {options.map((o, i) => {
        const count = results.counts[o.id] ?? 0;
        return (
          <BarRow
            key={o.id}
            stage={stage}
            index={i}
            keycap={<LetterKey index={i} stage={stage} color={seriesColor(i)} />}
            label={o.label}
            tags={
              o.id === leaderId ? (
                <ResultTag tone="inverse" stage={stage} stamp>
                  {LEADER}
                </ResultTag>
              ) : null
            }
            count={count}
            pct={Math.round((count / results.respondents) * 100)}
            barColor={seriesColor(i)}
          />
        );
      })}
    </BarList>
  );
}
