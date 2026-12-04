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
      {/* Sin borde ni fondo propios: la lista ya vive dentro de un tramo con marco (lateral o tarjeta). El margen
          interior deja sitio al contorno de foco, que la lista recortaría al desplazarse. */}
      <ol ref={listRef} className="-mx-1.5 grid max-h-[26rem] gap-1 overflow-y-auto overscroll-contain p-1.5">
        {ordered.map((slide, i) => {
          const current = slide.id === currentSlideId;
          const badge = badgeOf(slide);
          const minute = slide.plannedMinute !== undefined ? `min ${slide.plannedMinute}` : null;
          // Tipo y minuto juntos a la derecha («Opción múltiple · min 57», como en la maqueta).
          const meta = [badge, minute].filter((part): part is string => part !== null).join(" · ");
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
                  {slide.kicker && <span className={`order-first truncate text-[0.8125rem] font-semibold ${current ? "text-on-inverse" : "text-muted"}`}>{slide.kicker}</span>}
                </span>
                {meta && <span className={`numerals max-w-[9.5rem] pt-0.5 text-right text-[0.8125rem] font-semibold leading-snug ${current ? "text-on-inverse" : "text-muted"}`}>{meta}</span>}
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
