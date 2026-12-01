import type { ButtonHTMLAttributes } from "react";

type Variant = "primary" | "secondary";

export function Button({ variant = "primary", className = "", ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  const tone =
    variant === "primary"
      ? "bg-indigo-700 text-white hover:bg-indigo-800"
      : "bg-white text-slate-900 border border-slate-400 hover:bg-slate-100";
  return (
    <button
      type="button"
      className={`inline-flex min-h-11 items-center justify-center rounded-lg px-4 py-2 font-semibold focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-indigo-400 disabled:opacity-50 ${tone} ${className}`}
      {...rest}
    />
  );
}
