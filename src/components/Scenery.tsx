import type { CSSProperties } from "react";

export type SceneryVariant = "phone-lobby" | "phone-ended" | "phone-ended-foot" | "projector-qr" | "projector-ended";

type Block = { color: string; round?: boolean; turn: number; box: CSSProperties };
type Bit = { shape: string; box: CSSProperties; turn: number };

/*
 * Posiciones por pantalla (spec 7.5). Los bloques se salen siempre por un borde o quedan detrás de una pieza
 * opaca; nunca debajo de un texto ni detrás de Geeky, que va centrado. Giro entre −9° y +6°. Como mucho tres.
 * - Teléfono: en rem, pegados a los lados de la banda superior, junto al Geeky héroe (las medidas de la maqueta;
 *   la pantalla final usa las mismas, en espejo).
 * - Proyector, final: en las esquinas, en % de la pantalla.
 * - Proyector, QR: en % de la pila del QR, detrás de la loseta blanca (esa capa no recorta).
 * - Teléfono, pie de la pantalla final (`phone-ended-foot`): el tercer bloque de esa pantalla (con los dos de
 *   `phone-ended` del héroe, tres en total), medido desde el pie; la capa la coloca `EndScreen` en la franja de abajo.
 */
const BLOCKS: Record<SceneryVariant, readonly [Block] | readonly [Block, Block]> = {
  "phone-lobby": [
    { color: "bg-accent", turn: -9, box: { left: "-4.875rem", top: "6rem", width: "9.375rem", height: "7.375rem", borderRadius: "2.125rem" } },
    { color: "bg-sky", round: true, turn: 0, box: { right: "-4rem", top: "9.375rem", width: "7.75rem", height: "7.75rem" } },
  ],
  "phone-ended": [
    { color: "bg-secondary", turn: 6, box: { right: "-4.875rem", top: "6rem", width: "9.375rem", height: "7.375rem", borderRadius: "2.125rem" } },
    { color: "bg-primary", round: true, turn: 0, box: { left: "-4rem", top: "9.375rem", width: "7.75rem", height: "7.75rem" } },
  ],
  "phone-ended-foot": [
    { color: "bg-accent", turn: -9, box: { left: "-4.875rem", bottom: "-2.75rem", width: "9.375rem", height: "7.375rem", borderRadius: "2.125rem" } },
  ],
  "projector-qr": [
    { color: "bg-secondary", turn: 6, box: { top: "-1%", right: "-5.8%", bottom: "1%", left: "5.8%", borderRadius: "9.5%" } },
    { color: "bg-primary", round: true, turn: 0, box: { left: "-14.2%", bottom: "-4.7%", width: "32.2%", aspectRatio: "1" } },
  ],
  "projector-ended": [
    { color: "bg-accent", turn: -9, box: { left: "-4%", top: "-9%", width: "19%", aspectRatio: "5 / 4", borderRadius: "12%" } },
    { color: "bg-sky", round: true, turn: 0, box: { right: "-5%", bottom: "-12%", width: "17%", aspectRatio: "1" } },
  ],
};

// Confeti plano, quieto: en los márgenes de la sala de espera del teléfono y junto al borde derecho del pie de la
// pantalla final (nada bajo el texto ni en el margen libre del logo, también a 360 × 640).
const BITS: Partial<Record<SceneryVariant, readonly Bit[]>> = {
  "phone-lobby": [
    { shape: "bg-primary [clip-path:polygon(50%_0,100%_100%,0_100%)]", turn: 18, box: { right: "4.625rem", top: "6.5rem", width: "1.25rem", height: "1.25rem" } },
    {
      shape: "bg-success [clip-path:polygon(34%_0,66%_0,66%_34%,100%_34%,100%_66%,66%_66%,66%_100%,34%_100%,34%_66%,0_66%,0_34%,34%_34%)]",
      turn: 12,
      box: { left: "5.375rem", top: "14.125rem", width: "1.25rem", height: "1.25rem" },
    },
    { shape: "rounded-full bg-pink", turn: -24, box: { right: "5.5rem", top: "16.75rem", width: "1.25rem", height: "0.5rem" } },
  ],
  "phone-ended-foot": [
    { shape: "bg-sky [clip-path:polygon(50%_0,100%_100%,0_100%)]", turn: 18, box: { right: "3rem", bottom: "2rem", width: "1.25rem", height: "1.25rem" } },
    { shape: "rounded-full bg-pink", turn: -24, box: { right: "1.5rem", bottom: "4.5rem", width: "1.25rem", height: "0.5rem" } },
  ],
};

/**
 * Escenografía (spec 7.5): bloques de color plano inclinados y, en la sala de espera del teléfono y al pie de su
 * pantalla final, piezas de confeti quietas. Decorativa, estática y sin eventos de puntero. El padre lleva `relative isolate`: la capa
 * queda sobre su fondo (y sobre los puntos del tablero) y bajo todo su contenido.
 */
export function Scenery({ variant }: { variant: SceneryVariant }) {
  return (
    <div data-scenery aria-hidden="true" className={`pointer-events-none absolute inset-0 -z-1 ${variant === "projector-qr" ? "" : "overflow-clip"}`.trim()}>
      {BLOCKS[variant].map((block, i) => (
        <span
          key={i}
          data-block
          className={`absolute block border-(length:--stroke) border-edge ${block.color} ${block.round ? "rounded-full" : ""}`.trim()}
          style={{ ...block.box, rotate: `${block.turn}deg` }}
        />
      ))}
      {(BITS[variant] ?? []).map((bit, i) => (
        <span key={i} data-bit className={`absolute block ${bit.shape}`} style={{ ...bit.box, rotate: `${bit.turn}deg` }} />
      ))}
    </div>
  );
}
