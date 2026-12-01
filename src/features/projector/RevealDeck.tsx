import { useEffect, useMemo, useRef } from "react";
import Reveal from "reveal.js";
import "reveal.js/reveal.css";
import "reveal.js/theme/black.css";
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
    const instance = new Reveal(el, {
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
      transition: "fade",
    });
    deck.current = instance;
    ready.current = false;
    let alive = true;
    void instance.initialize().then(() => {
      if (!alive) return;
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

function SlideSection({ slide }: { slide: Slide }) {
  const html = useMemo(() => renderMarkdown(slide.content.body), [slide.content.body]);
  return (
    <section data-slide-id={slide.id}>
      <div className="text-left" dangerouslySetInnerHTML={{ __html: html }} />
    </section>
  );
}
