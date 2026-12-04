import { useEffect, useMemo, useRef } from "react";
import Reveal from "reveal.js";
import "reveal.js/reveal.css";
import "./projector.css";
import { orderSlides, type Slide } from "@geek-slides/shared";
import { renderMarkdown } from "../../lib/markdown";

type Props = { slides: Slide[]; h: number; v: number };

/** Reveal solo muestra: aplica la posición recibida y nunca emite comandos. */
export function RevealDeck({ slides, h, v }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const deck = useRef<InstanceType<typeof Reveal> | null>(null);
  const ready = useRef(false);
  const pos = useRef({ h, v });
  pos.current = { h, v };

  const columns = useMemo(() => {
    const map = new Map<number, Slide[]>();
    for (const s of orderSlides(slides)) map.set(s.h, [...(map.get(s.h) ?? []), s]);
    return [...map.values()];
  }, [slides]);

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    const motion = reduce ? "none" : "fade";
    const locked = {
      keyboard: false,
      controls: false,
      progress: false,
      touch: false,
      hash: false,
      history: false,
      embedded: false,
      overview: false,
      help: false,
      slideNumber: false,
      autoSlide: 0,
      shuffle: false,
      view: null,
      scrollActivationWidth: 0,
      postMessage: false,
      postMessageEvents: false,
      respondToHashChanges: false,
      transition: motion,
      backgroundTransition: motion,
    } as const;
    // Reveal mezcla la query de la URL en su config; el proyector no usa query.
    if (window.location.search) window.history.replaceState(null, "", window.location.pathname + window.location.hash);
    const instance = new Reveal(el, { ...locked });
    deck.current = instance;
    ready.current = false;
    let alive = true;
    void instance.initialize().then(() => {
      if (!alive) return;
      // La query de la URL puede mezclarse en la config: se reaplica el bloqueo.
      instance.configure({ ...locked });
      ready.current = true;
      instance.slide(pos.current.h, pos.current.v);
    });
    return () => {
      alive = false;
      ready.current = false;
      deck.current = null;
      try {
        instance.destroy();
      } catch {
        /* ya destruido */
      }
    };
  }, [columns]);

  useEffect(() => {
    if (ready.current) deck.current?.slide(h, v);
  }, [h, v]);

  // Reveal solo recalcula la escala al cambiar la ventana; el área del mazo también cambia al abrirse un panel lateral.
  useEffect(() => {
    const el = host.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => {
      if (ready.current) deck.current?.layout();
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={host} className="reveal h-full w-full">
      <div className="slides">
        {columns.map((col) =>
          col.length === 1 ? (
            <SlideSection key={col[0]!.id} slide={col[0]!} />
          ) : (
            <section key={col[0]!.id}>
              {col.map((s) => (
                <SlideSection key={s.id} slide={s} />
              ))}
            </section>
          ),
        )}
      </div>
    </div>
  );
}

/** El Markdown ya trae su propio título si empieza con un encabezado de nivel 1. */
function startsWithH1(body: string): boolean {
  return /^# /.test(body.trimStart());
}

/** Largo máximo (en caracteres, sin el `# ` inicial) de un slide de contenido «corto». */
const SHORT_BODY_MAX = 90;

/**
 * Slide de contenido corto: un solo párrafo o encabezado de hasta 90 caracteres, sin listas, citas ni código. Son
 * las preguntas de las actividades («Responde en tu teléfono.»): con el panel lateral abierto el titular sube para
 * no quedar perdido junto a los resultados (V-proyector-5, projector.css).
 */
function isShortBody(body: string): boolean {
  const text = body.trim().replace(/^#\s+/, "");
  if (text.length > SHORT_BODY_MAX || text.includes("\n")) return false;
  return !/^(\s*([-*+>]|\d+[.)])\s|```)/.test(text);
}

function SlideSection({ slide }: { slide: Slide }) {
  const body = slide.content.body;
  const html = useMemo(() => renderMarkdown(body), [body]);
  const layout = slide.layout ?? "content";
  const short = layout === "content" && isShortBody(body);
  const kicker = slide.kicker?.trim() || null;
  // Portada y separador siempre pintan el título; en los demás, solo si el Markdown no lo trae ya.
  const showTitle = !!slide.title && (layout === "title" || layout === "section" || !startsWithH1(body));
  const hasBody = body.trim() !== "";
  return (
    <section data-slide-id={slide.id} data-layout={layout} data-short={short ? "" : undefined}>
      <div className="slide-frame">
        {kicker || showTitle ? (
          <header className="slide-head">
            {kicker ? <p className="slide-kicker">{kicker}</p> : null}
            {showTitle ? <h2 className={hasBody ? "slide-title" : "slide-title slide-title--alone"}>{slide.title}</h2> : null}
          </header>
        ) : null}
        {hasBody ? <div className="slide-body" dangerouslySetInnerHTML={{ __html: html }} /> : null}
      </div>
    </section>
  );
}
