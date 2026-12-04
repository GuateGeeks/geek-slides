import type { ButtonHTMLAttributes } from "react";

/** `ghost` es la tecla quieta: misma forma, relleno de superficie y borde fino. */
export type ButtonVariant = "primary" | "secondary" | "ghost";
/** Alto mínimo: 48 px (`md`) y 60 px (`lg`). */
export type ButtonSize = "md" | "lg";

/*
 * Tecla (spec 7.6). Caída dura debajo = se puede pulsar.
 * - `travel` (8.2): al pulsar baja `--drop` y pierde la sombra (instant · responsive); al soltar vuelve (fast · spring).
 *   Con movimiento reducido cambia sin transición: toda clase de movimiento lleva `motion-safe:`.
 * - Deshabilitada: superficie, texto apagado, hundida 4 px con caída de 2 px y sin recorrido (`disabled:` va después
 *   de `active:` en la hoja y gana). Nunca se vuelve transparente. El grosor del borde no cambia con el estado,
 *   para que una tecla no cambie de tamaño al activarse.
 */
const SHAPE =
  "inline-flex cursor-pointer select-none items-center justify-center gap-2 rounded-key py-2 text-center font-display leading-[1.1] font-extrabold font-stretch-[90%] " +
  "focus-visible:focus-ring " +
  "active:translate-y-(--drop) active:shadow-none " +
  "motion-safe:transition-[translate,box-shadow] motion-safe:duration-(--duration-fast) motion-safe:ease-spring " +
  "motion-safe:active:duration-(--duration-instant) motion-safe:active:ease-responsive " +
  "disabled:translate-y-1 disabled:cursor-not-allowed disabled:border-line-strong disabled:bg-surface-2 disabled:text-muted disabled:shadow-[0_2px_0_var(--color-edge)]";

const SIZES: Record<ButtonSize, string> = {
  md: "min-h-12 px-4 text-lg shadow-key-sm",
  lg: "min-h-15 px-6 text-[1.375rem] shadow-key",
};

const COLORS: Record<ButtonVariant, string> = {
  primary: "border-(length:--stroke) border-edge bg-primary text-on-primary",
  secondary: "border-(length:--stroke) border-edge bg-secondary text-on-secondary",
  ghost: "border-(length:--stroke-quiet) border-line-strong bg-surface-2 text-fg",
};

/** Forma de tecla sin colores: radio, tipografía, alto, caída, `travel`, foco y aspecto deshabilitado. Para <a>, <label> y <summary> con aspecto de tecla. */
export function keyShapeClasses(size: ButtonSize = "md"): string {
  return `${SHAPE} ${SIZES[size]}`;
}

/** Clases completas de una tecla: la forma más el borde, el relleno y el texto de la variante. */
export function buttonClasses(variant: ButtonVariant = "primary", size: ButtonSize = "md"): string {
  return `${keyShapeClasses(size)} ${COLORS[variant]}`;
}

export function Button({
  variant = "primary",
  size = "md",
  className = "",
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant; size?: ButtonSize }) {
  return <button type="button" className={`${buttonClasses(variant, size)} ${className}`.trim()} {...rest} />;
}
