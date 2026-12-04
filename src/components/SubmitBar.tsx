import { Button } from "./Button";

/**
 * Barra de envío de todas las entradas (spec 11.1): el único lugar donde vive el botón «Enviar».
 * - `sticky`: fija abajo sobre el color del tablero, con una línea encima; las opciones pasan por debajo.
 *   Lo piden las entradas sin teclado mientras la persona aún no ha respondido. Sin él va en el flujo.
 * - `once`: la actividad no admite cambios; se avisa encima del botón.
 * El hueco inferior deja sitio a la caída de la tecla.
 */
export function SubmitBar({ disabled, sticky, once }: { disabled: boolean; sticky: boolean; once: boolean }) {
  return (
    <div
      data-submit-bar
      data-sticky={sticky ? "true" : "false"}
      className={`grid gap-2 ${sticky ? "sticky bottom-0 z-10 border-t-(length:--stroke-quiet) border-line bg-canvas pt-3 pb-[calc(var(--drop)+0.75rem)]" : "pb-(--drop)"}`}
    >
      {once ? <p className="text-center text-sm font-semibold text-muted">Solo puedes responder una vez.</p> : null}
      <Button type="submit" size="lg" disabled={disabled} className="w-full">
        Enviar
      </Button>
    </div>
  );
}
