import type { ButtonHTMLAttributes } from "react";

type Variant = "primary" | "secondary" | "ghost";
type Size = "md" | "lg";
type Tone = "light" | "dark";

// Sin `tone`, el contraste se adapta a un ancestro `.theme-dark` (variante dark-ctx).
const VARIANTS: Record<Variant, { auto: string; light: string; dark: string }> = {
  primary: {
    auto: "bg-primary text-ink hover:brightness-110",
    light: "bg-primary text-ink hover:brightness-110",
    dark: "bg-primary text-ink hover:brightness-110",
  },
  secondary: {
    auto: "border border-slate-400 bg-white text-ink hover:bg-slate-100 dark-ctx:border-line dark-ctx:bg-surface dark-ctx:text-fg dark-ctx:hover:bg-line",
    light: "border border-slate-400 bg-white text-ink hover:bg-slate-100",
    dark: "border border-line bg-surface text-fg hover:bg-line",
  },
  ghost: {
    auto: "bg-transparent text-ink hover:bg-slate-200 dark-ctx:text-fg dark-ctx:hover:bg-line",
    light: "bg-transparent text-ink hover:bg-slate-200",
    dark: "bg-transparent text-fg hover:bg-line",
  },
};

const SIZES: Record<Size, string> = {
  md: "min-h-11 px-4 py-2 text-base",
  lg: "min-h-14 px-6 py-3 text-lg",
};

export function Button({
  variant = "primary",
  size = "md",
  tone,
  className = "",
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: Size; tone?: Tone }) {
  const colors = VARIANTS[variant][tone ?? "auto"];
  return (
    <button
      type="button"
      className={`inline-flex items-center justify-center rounded-lg font-semibold focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-secondary disabled:opacity-50 ${SIZES[size]} ${colors} ${className}`}
      {...rest}
    />
  );
}
