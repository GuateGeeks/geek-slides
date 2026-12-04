import { lazy, Suspense, useRef, type ReactNode } from "react";
import { Scenery } from "../../components/Scenery";
import { FIT_BALLOON, useFitBalloon } from "./fitBalloon";
import { HERO } from "./liveLayout";

/*
 * El logo (su SVG y `prepareLogoSvg`) se carga aparte: la pantalla final es lo último que ve el teléfono y el chunk de
 * entrada no tiene margen (presupuesto de la spec 14). Comparte chunk con el proyector, que también lo usa. Mientras
 * llega, un hueco con la proporción del `viewBox` (193.48 × 39.77) guarda su sitio: nada salta.
 */
const BrandLogo = lazy(() => import("../../components/brand/BrandLogo").then((m) => ({ default: m.BrandLogo })));
const LOGO = "mt-3 block w-40 self-center";

/**
 * Pantalla final del teléfono (spec 11.1, V-telefono-15): un cierre, no una página vacía. Como el «Gracias» del
 * proyector, un solo bloque centrado en el alto libre: el Geeky héroe con su frase de despedida (`mascot`, globo
 * ajustado a su texto) y sus dos bloques, el texto de siempre como titular grande sobre el tablero y, debajo, el
 * logo de GuateGeeks (7.9: en línea, sin placa ni giro). Al pie de la pantalla, el tercer bloque y el confeti quieto.
 * Las capas de escenografía llegan a los bordes de la pantalla: en una columna centrada (pantalla ancha) no hay
 * borde por el que salirse y no se pintan.
 * - El titular parte por las frases (`text-pretty`): con `balance` salía «La sesión / terminó. ¡Gracias / …».
 * - El bloque se centra un poco por encima de la mitad (`pb-28`, el alto de la franja del pie): el aire de abajo lo
 *   ocupan el sol y el confeti, y arriba no queda una banda de puntos vacía.
 */
export function EndScreen({ mascot }: { mascot: ReactNode }) {
  const hero = useRef<HTMLDivElement>(null);
  useFitBalloon(hero);
  return (
    <div className="relative flex flex-1 flex-col justify-center-safe gap-5 pb-28">
      <div ref={hero} className={`relative ${HERO} ${FIT_BALLOON}`}>
        {/* Capa anclada al héroe (no a la página): los bloques siguen a Geeky cuando el bloque se centra. */}
        <div className="absolute -inset-x-4 -top-6 h-80 sm:hidden">
          <Scenery variant="phone-ended" />
        </div>
        {mascot}
      </div>
      <p className="text-center font-display text-[2.5rem] leading-[0.95] font-extrabold tracking-[-0.02em] text-pretty font-stretch-[80%] motion-safe:animate-rise">
        La sesión terminó. ¡Gracias por participar!
      </p>
      <Suspense fallback={<span aria-hidden="true" className={`${LOGO} aspect-[193.48/39.77]`} />}>
        <BrandLogo className={LOGO} />
      </Suspense>
      {/* Pie (spec 7.5): el tercer bloque, el sol, sale por la esquina inferior izquierda; dos piezas de confeti quietas
          junto al borde derecho. Nada bajo el texto ni en el margen libre del logo, también a 360 × 640. */}
      <div className="absolute -inset-x-4 -bottom-6 h-44 sm:hidden">
        <Scenery variant="phone-ended-foot" />
      </div>
    </div>
  );
}
