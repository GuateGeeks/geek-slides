import { useState, type ReactNode } from "react";
import type { PinConfig } from "@geek-slides/shared";

const SIDE = "max-w-20 break-words text-xs leading-tight sm:max-w-28 sm:text-sm";

/** Cuadrado con las cuatro etiquetas de eje; `x` crece a la derecha e `y` hacia arriba. Hereda el color del texto. */
export function Plane({ config, children }: { config: PinConfig; children?: ReactNode }) {
  const [imageFailed, setImageFailed] = useState(false);
  return (
    <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-2 gap-y-1">
      <span aria-hidden="true" className="col-start-2 break-words text-center text-xs sm:text-sm">
        {config.yMaxLabel}
      </span>
      <span aria-hidden="true" className={`col-start-1 row-start-2 text-right ${SIDE}`}>
        {config.xMinLabel}
      </span>
      <div className="relative col-start-2 row-start-2 aspect-square w-full overflow-hidden rounded-lg border border-current/50 bg-current/5">
        {config.imageUrl && !imageFailed && (
          <img
            src={config.imageUrl}
            alt=""
            referrerPolicy="no-referrer"
            className="absolute inset-0 h-full w-full object-cover"
            onError={() => setImageFailed(true)}
          />
        )}
        <div aria-hidden="true" className="absolute inset-y-0 left-1/2 w-px bg-current/25" />
        <div aria-hidden="true" className="absolute inset-x-0 top-1/2 h-px bg-current/25" />
        {children}
      </div>
      <span aria-hidden="true" className={`col-start-3 row-start-2 text-left ${SIDE}`}>
        {config.xMaxLabel}
      </span>
      <span aria-hidden="true" className="col-start-2 row-start-3 break-words text-center text-xs sm:text-sm">
        {config.yMinLabel}
      </span>
    </div>
  );
}
