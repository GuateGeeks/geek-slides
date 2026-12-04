import type { CSSProperties } from "react";
import { Link } from "react-router";
import { buttonClasses, keyShapeClasses } from "../components/Button";
import { Ribbon } from "../components/Ribbon";

/*
 * El inicio va en su propio chunk (ruta `lazy` en `routes.tsx`): los teléfonos entran por `/join` y no lo necesitan,
 * y el chunk de entrada que bajan no tiene margen (presupuesto de la spec 14).
 */

/*
 * Bloques de color de la isla del inicio (spec 7.5): planos, con contorno `edge`, inclinados entre −9° y +6°, saliéndose
 * por el borde derecho de la isla, que los recorta. Ocupan solo la banda derecha que el texto deja libre
 * (`max-w-[calc(100%-6rem)]`): nunca pasan bajo una letra. Los colores son tokens: dentro de la isla leen el sol, el
 * coral y el cielo del escenario. Tres como mucho.
 */
const HOME_BLOCKS: readonly { color: string; round?: boolean; turn: number; box: CSSProperties }[] = [
  { color: "bg-accent", turn: -9, box: { right: "-3.25rem", top: "-2.25rem", width: "8.5rem", height: "6.75rem", borderRadius: "1.75rem" } },
  { color: "bg-sky", round: true, turn: 0, box: { right: "-2.5rem", bottom: "-2.75rem", width: "7rem", height: "7rem" } },
  { color: "bg-primary", turn: 6, box: { right: "-1.5rem", top: "calc(50% - 1.5rem)", width: "3.25rem", height: "3rem", borderRadius: "0.875rem" } },
];

/**
 * Inicio: la portada del presentador. La barra ya dice «Geek Slides» (con la marca quieta de Geeky, el único Geeky de
 * la pantalla, spec 9.10): aquí van un solo título, las dos entradas como teclas y una isla del escenario que cuenta
 * qué es Geek Slides, con sus bloques de color. Es una herramienta: todo quieto, sin entradas animadas (spec 11.3).
 */
export function HomePage() {
  return (
    <div className="grid gap-8 pt-4 pb-6 sm:gap-10 sm:pt-10">
      <div className="grid gap-3">
        <h1 className="font-display text-4xl leading-[1.05] font-extrabold text-balance font-stretch-[88%] sm:text-6xl">Tu charla, interactiva</h1>
        <p className="max-w-[40ch] text-lg text-muted">Entra con el código que ves en la pantalla, o prepara y presenta tu charla.</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        {/* Tecla principal: la forma de una tecla grande con el relleno primary y la tinta fija. */}
        <Link to="/join" className={`${keyShapeClasses("lg")} border-(length:--stroke) border-edge bg-primary text-ink`}>
          Unirme a una sesión
        </Link>
        <Link to="/presentations" className={buttonClasses("ghost", "lg")}>
          Mis presentaciones
        </Link>
      </div>
      {/* Qué es Geek Slides: una isla .theme-dark (como «Slide actual» en el panel) con el tablero de la sala. */}
      <section className="theme-dark relative isolate grid gap-4 overflow-clip rounded-card bg-canvas p-6 text-fg sm:p-8">
        <div data-scenery aria-hidden="true" className="pointer-events-none absolute inset-0 -z-1">
          {HOME_BLOCKS.map((block, i) => (
            <span
              key={i}
              data-block
              className={`absolute block border-(length:--stroke) border-edge ${block.color} ${block.round ? "rounded-full" : ""}`.trim()}
              style={{ ...block.box, rotate: `${block.turn}deg` }}
            />
          ))}
        </div>
        <Ribbon>Así funciona</Ribbon>
        <p className="max-w-[calc(100%-6rem)] font-display text-2xl leading-[1.15] font-extrabold text-balance font-stretch-[88%] sm:text-3xl">
          Tu público vota, pregunta y aplaude desde su teléfono, y el proyector lo muestra al momento.
        </p>
      </section>
    </div>
  );
}
