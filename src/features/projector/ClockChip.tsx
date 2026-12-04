import type { ReactNode } from "react";

/*
 * La forma sigue a la del reloj que aloja (`Countdown size="lg"`): pastilla sin etiqueta; con etiqueta («Empezamos
 * en»), el mismo radio de 0.4em de su cifra más el grosor del borde de la ficha.
 */
const SHAPE = {
  pill: "rounded-full",
  labelled: "rounded-[calc(0.4em_+_var(--stroke-quiet))] text-[length:clamp(2.75rem,4.375vw,5.25rem)]",
} as const;

/**
 * Ficha del reloj del proyector (spec 8.4): siempre una pieza propia, nunca dentro de un panel. En calma el reloj
 * solo pinta la cifra y la ficha pone la pastilla `surface-2` con borde `line-strong`; en los demás estados
 * (`warn`, `danger`, `done`) el reloj pinta su propia pastilla y la ficha se retira. El borde existe siempre y
 * solo cambia de color, así que nada se mueve al cambiar de estado.
 */
export function ClockChip({ children, labelled = false, className = "" }: { children: ReactNode; labelled?: boolean; className?: string }) {
  return (
    <div
      data-clock-chip=""
      className={`inline-flex border-(length:--stroke-quiet) border-transparent has-[[data-state=ok]]:border-line-strong has-[[data-state=ok]]:bg-surface-2 ${SHAPE[labelled ? "labelled" : "pill"]} ${className}`.trim()}
    >
      {children}
    </div>
  );
}
