import type { ReactNode } from "react";
import type { PublicState } from "@geek-slides/shared";
import { Card } from "../../components/Card";
import { Ribbon } from "../../components/Ribbon";
import { renderMarkdown } from "../../lib/markdown";
import { PhoneLinks } from "./PhoneLinks";

type Slide = NonNullable<PublicState["slide"]>;

// Prosa legible sobre la tarjeta. Los bloques de código van en pozo y se seleccionan enteros con un toque para copiar la plantilla.
const PROSE = [
  "grid gap-3 text-[1.0625rem] leading-relaxed text-fg break-words",
  "[&_h1]:font-display [&_h1]:text-xl [&_h1]:font-bold [&_h2]:font-display [&_h2]:text-lg [&_h2]:font-bold [&_h3]:font-bold [&_h4]:font-bold",
  "[&_ul]:grid [&_ul]:gap-1 [&_ul]:list-disc [&_ul]:pl-6 [&_ol]:grid [&_ol]:gap-1 [&_ol]:list-decimal [&_ol]:pl-6 [&_li]:marker:text-primary-fg",
  "[&_strong]:font-bold [&_strong]:text-fg [&_em]:italic",
  "[&_a]:rounded-sm [&_a]:font-semibold [&_a]:text-accent-fg [&_a]:underline [&_a]:underline-offset-2 [&_a]:focus-visible:focus-ring",
  "[&_blockquote]:border-l-(length:--stroke-quiet) [&_blockquote]:border-line-strong [&_blockquote]:pl-3 [&_blockquote]:text-muted [&_blockquote]:italic",
  "[&_hr]:border-line [&_img]:max-w-full [&_img]:rounded-lg",
  "[&_:not(pre)>code]:rounded [&_:not(pre)>code]:bg-well [&_:not(pre)>code]:px-1.5 [&_:not(pre)>code]:py-0.5 [&_:not(pre)>code]:text-[0.95em]",
  "[&_pre]:select-all [&_pre]:whitespace-pre-wrap [&_pre]:rounded-[0.875rem] [&_pre]:border-(length:--stroke-quiet) [&_pre]:border-line [&_pre]:bg-well [&_pre]:p-3 [&_pre]:font-sans [&_pre]:text-base [&_pre]:leading-relaxed [&_pre_code]:font-[inherit]",
].join(" ");

/**
 * Tarjeta del slide actual (spec 11.1): la cinta del `kicker`, el título, la pista «Mira la pantalla principal»
 * cuando no hay nada que hacer en el teléfono, las instrucciones (Markdown saneado) y los enlaces.
 * - `mascot` es la fila de slide de Geeky (spec 9.10): va bajo la pista o el título, en una fila propia de la
 *   tarjeta. Es el único `<Geeky>` de la página y lo crea ella.
 * - `slideId` es la llave del contenido: al cambiar de slide el texto entra con `rise`, pero la fila de Geeky no
 *   se vuelve a montar (Geeky sigue siendo el mismo y solo cambia lo que hace).
 */
export function SlideCard({ slide, hint, mascot, slideId = null }: { slide: Slide; hint: boolean; mascot?: ReactNode; slideId?: string | null }) {
  const body = slide.phone?.body?.trim() ? slide.phone.body : null;
  const links = slide.phone?.links ?? [];
  const hasMore = body !== null || links.length > 0;
  return (
    <Card className="grid gap-4">
      <div key={`head:${slideId}`} className="grid justify-items-start gap-2 motion-safe:animate-rise">
        {slide.kicker ? <Ribbon>{slide.kicker}</Ribbon> : null}
        <h1 className="font-display text-[1.75rem] leading-[1.1] font-bold font-stretch-[90%] text-balance break-words">{slide.title}</h1>
        {hint ? <p className="text-lg font-semibold text-muted">Mira la pantalla principal</p> : null}
      </div>
      {mascot ? <div className="flex min-w-0">{mascot}</div> : null}
      {hasMore ? (
        <div key={`body:${slideId}`} className="grid gap-4 motion-safe:animate-rise">
          {body ? <div className={PROSE} dangerouslySetInnerHTML={{ __html: renderMarkdown(body) }} /> : null}
          <PhoneLinks links={links} />
        </div>
      ) : null}
    </Card>
  );
}
