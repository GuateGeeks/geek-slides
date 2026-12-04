import type { ReactNode } from "react";

const TONES = {
  quiet: "border-line-strong bg-surface-2 text-fg",
  success: "border-edge bg-success text-on-success",
  warning: "border-edge bg-warning text-on-warning",
  secondary: "border-edge bg-secondary text-on-secondary",
  inverse: "border-edge bg-inverse text-on-inverse",
} as const;

const DOTS = {
  success: "bg-success",
  warning: "bg-warning",
  danger: "bg-danger",
} as const;

/**
 * Ficha (spec 7.6): pastilla quieta para un estado o un conteo («Conectado», «31 respuestas», «En vivo»).
 * No se pulsa, así que no lleva caída. El punto de estado es decorativo (`aria-hidden`): el significado va
 * siempre en el texto, que queda entero como único nodo de texto de la ficha.
 * Las medidas van en em y el tamaño de letra sale de `--chip-size` (15 px si nadie la fija: ficha de 36 px de alto):
 * para agrandarla, el anfitrión pasa `className="[--chip-size:1.75rem]"` o la fija en un contenedor (se hereda). Una
 * utilidad `text-*` en `className` no sirve: según su sitio en la hoja de estilos puede perder contra la del componente.
 */
export function Chip({
  tone = "quiet",
  dot,
  className = "",
  children,
}: {
  tone?: keyof typeof TONES;
  dot?: keyof typeof DOTS;
  className?: string;
  children: ReactNode;
}) {
  return (
    <span
      data-chip
      className={`inline-flex min-h-[2.4em] items-center gap-[0.53em] rounded-full border-(length:--stroke-quiet) px-[0.93em] text-[length:var(--chip-size,0.9375rem)] leading-none font-bold whitespace-nowrap ${TONES[tone]} ${className}`.trim()}
    >
      {dot ? <span aria-hidden="true" className={`size-[0.67em] shrink-0 rounded-full ${DOTS[dot]}`} /> : null}
      {children}
    </span>
  );
}
