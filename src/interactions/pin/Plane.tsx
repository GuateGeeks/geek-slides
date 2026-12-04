import { useState, type ReactNode } from "react";
import type { PinConfig } from "@geek-slides/shared";

const SIDE = "max-w-[6.5em] break-words text-[0.75em] leading-tight sm:max-w-[8em] sm:text-[0.875em]";

/**
 * Cuadrado con las cuatro etiquetas de eje; `x` crece a la derecha e `y` hacia arriba. Hereda el color del texto.
 * El plano es un pozo con la retícula de los ejes en `line-strong` (la spec 11.1 dice `line`, pero sobre el pozo
 * queda bajo 3:1 y es la única referencia de cuadrante); nunca se anima. Si lo de dentro recibe el foco
 * (la entrada del pin), el contorno se pinta en la caja del plano: dentro quedaría recortado por su `overflow-hidden`.
 */
export function Plane({ config, children }: { config: PinConfig; children?: ReactNode }) {
  const [imageFailed, setImageFailed] = useState(false);
  return (
    <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-[0.5em] gap-y-[0.25em]">
      <span aria-hidden="true" className="col-start-2 break-words text-center text-[0.75em] sm:text-[0.875em]">
        {config.yMaxLabel}
      </span>
      <span aria-hidden="true" className={`col-start-1 row-start-2 text-right ${SIDE}`}>
        {config.xMinLabel}
      </span>
      <div className="relative col-start-2 row-start-2 aspect-square w-full overflow-hidden rounded-key border-(length:--stroke-quiet) border-line-strong bg-well has-[:focus-visible]:focus-ring">
        {config.imageUrl && !imageFailed && (
          <img
            src={config.imageUrl}
            alt=""
            referrerPolicy="no-referrer"
            className="absolute inset-0 h-full w-full object-cover"
            onError={() => setImageFailed(true)}
          />
        )}
        <div aria-hidden="true" data-axis="y" className="absolute inset-y-0 left-[calc(50%-1px)] w-0.5 bg-line-strong" />
        <div aria-hidden="true" data-axis="x" className="absolute inset-x-0 top-[calc(50%-1px)] h-0.5 bg-line-strong" />
        {children}
      </div>
      <span aria-hidden="true" className={`col-start-3 row-start-2 text-left ${SIDE}`}>
        {config.xMaxLabel}
      </span>
      <span aria-hidden="true" className="col-start-2 row-start-3 break-words text-center text-[0.75em] sm:text-[0.875em]">
        {config.yMinLabel}
      </span>
    </div>
  );
}
