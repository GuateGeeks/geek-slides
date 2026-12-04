import type { ReactNode } from "react";

const TONES = {
  accent: "bg-accent text-on-accent",
  success: "bg-success text-on-success",
} as const;

/**
 * Cinta (spec 7.5): la etiqueta de contexto de un slide o de una actividad (el `kicker`). Tira de color con
 * extremos de boleto y un giro leve; es el único estilo de etiqueta, sin mayúsculas espaciadas. No se pulsa:
 * no lleva caída. `success` es para «respuesta revelada».
 * Su único nodo de texto son los `children`, así que un localizador por texto encuentra el propio `<p>`.
 * Las medidas van en em y el tamaño de letra sale de `--ribbon-size` (15 px si nadie la fija): para agrandarla, el
 * anfitrión pasa `className="[--ribbon-size:1.75rem]"` o la fija en un contenedor (se hereda). Una utilidad `text-*`
 * en `className` no sirve: según su sitio en la hoja de estilos puede perder contra la del componente.
 * Una palabra más ancha que la cinta (teléfono estrecho, zoom) se parte: el recorte de los extremos la cortaría.
 */
export function Ribbon({ tone = "accent", className = "", children }: { tone?: keyof typeof TONES; className?: string; children: ReactNode }) {
  return (
    <p
      data-ribbon
      className={`inline-block w-fit max-w-full wrap-anywhere px-[1.05em] pt-[0.33em] pb-[0.27em] font-display text-[length:var(--ribbon-size,0.9375rem)] leading-[1.2] font-bold font-stretch-[92%] [clip-path:polygon(0_0,100%_0,calc(100%-0.45em)_50%,100%_100%,0_100%,0.45em_50%)] [rotate:-1.5deg] ${TONES[tone]} ${className}`.trim()}
    >
      {children}
    </p>
  );
}
