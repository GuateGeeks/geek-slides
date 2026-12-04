import { useEffect, useRef } from "react";
import { orderSlides, type Slide } from "@geek-slides/shared";
import { TYPE_LABEL } from "../../interactions/typeLabels";

function badgeOf(slide: Slide): string | null {
  if (slide.scoreboard) return "Tabla de puntos";
  return slide.interaction ? TYPE_LABEL[slide.interaction.type] : null;
}

/** Lista de slides en orden de proyección para saltar a cualquiera. El actual se mantiene a la vista dentro de la lista. */
export function SlideNavigator({
  slides,
  currentSlideId,
  disabled,
  onNavigate,
}: {
  slides: Slide[];
  currentSlideId: string | null;
  disabled: boolean;
  onNavigate: (slideId: string) => void;
}) {
  const listRef = useRef<HTMLOListElement>(null);
  const ordered = orderSlides(slides);

  // Se desplaza solo la lista (no la página): navegar con «Siguiente» no debe mover el panel.
  useEffect(() => {
    const list = listRef.current;
    const item = list?.querySelector<HTMLElement>("[aria-current='true']");
    if (!list || !item) return;
    const top = item.offsetTop - list.offsetTop;
    const bottom = top + item.offsetHeight;
    if (top < list.scrollTop || bottom > list.scrollTop + list.clientHeight) {
      list.scrollTop = Math.max(0, top - (list.clientHeight - item.offsetHeight) / 2);
    }
    // También cuando llegan los slides (la versión se lee después del estado).
  }, [currentSlideId, ordered.length]);

  return (
    <nav aria-label="Slides">
      <ol ref={listRef} className="grid max-h-[26rem] gap-1.5 overflow-y-auto overscroll-contain rounded-key border-(length:--stroke-quiet) border-line bg-surface p-1.5">
        {ordered.map((slide, i) => {
          const current = slide.id === currentSlideId;
          const badge = badgeOf(slide);
          return (
            <li key={slide.id}>
              <button
                type="button"
                aria-current={current ? "true" : undefined}
                disabled={disabled}
                onClick={() => {
                  if (!current) onNavigate(slide.id);
                }}
                // El contorno de foco mide 6 px hacia fuera: cabe en el margen de la lista y en la separación entre filas,
                // y `scroll-my` deja ese sitio cuando el foco desplaza la lista (que recorta lo que sobresale).
                className={`grid min-h-11 w-full scroll-my-2 cursor-pointer grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3 rounded-lg px-3 py-2 text-left focus-visible:focus-ring disabled:cursor-not-allowed ${
                  current ? "bg-inverse text-on-inverse" : "text-fg hover:bg-surface-2 disabled:hover:bg-transparent"
                }`}
              >
                <span className="grid min-w-0 gap-0.5">
                  {/* El kicker va antes a la vista pero después en el nombre accesible, que empieza por «n. título». */}
                  <span className="break-words font-semibold leading-snug">
                    {i + 1}. {slide.title}
                  </span>
                  {slide.kicker && <span className={`order-first truncate text-xs font-semibold ${current ? "text-on-inverse" : "text-muted"}`}>{slide.kicker}</span>}
                  {badge && (
                    <span className={`justify-self-start rounded-md border px-1.5 text-xs font-semibold ${current ? "border-on-inverse text-on-inverse" : "border-line bg-surface-2 text-fg"}`}>
                      {badge}
                    </span>
                  )}
                </span>
                {slide.plannedMinute !== undefined && (
                  <span className={`numerals pt-0.5 text-sm ${current ? "text-on-inverse" : "text-muted"}`}>min {slide.plannedMinute}</span>
                )}
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
