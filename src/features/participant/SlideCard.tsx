import type { PublicState } from "@geek-slides/shared";
import { Card } from "../../components/Card";
import { renderMarkdown } from "../../lib/markdown";
import { PhoneLinks } from "./PhoneLinks";

type Slide = NonNullable<PublicState["slide"]>;

// Prosa legible sobre fondo oscuro. Los bloques de código se seleccionan enteros con un toque para copiar la plantilla.
const PROSE = [
  "grid gap-3 text-[1.0625rem] leading-relaxed text-fg break-words",
  "[&_h1]:font-display [&_h1]:text-xl [&_h1]:font-bold [&_h2]:font-display [&_h2]:text-lg [&_h2]:font-bold [&_h3]:font-bold [&_h4]:font-bold",
  "[&_ul]:grid [&_ul]:gap-1 [&_ul]:list-disc [&_ul]:pl-6 [&_ol]:grid [&_ol]:gap-1 [&_ol]:list-decimal [&_ol]:pl-6 [&_li]:marker:text-primary",
  "[&_strong]:font-bold [&_strong]:text-fg [&_em]:italic",
  "[&_a]:font-semibold [&_a]:text-primary [&_a]:underline [&_a]:underline-offset-2",
  "[&_blockquote]:border-l-2 [&_blockquote]:border-line [&_blockquote]:pl-3 [&_blockquote]:text-muted [&_blockquote]:italic",
  "[&_hr]:border-line [&_img]:max-w-full [&_img]:rounded-lg",
  "[&_:not(pre)>code]:rounded [&_:not(pre)>code]:bg-ink [&_:not(pre)>code]:px-1.5 [&_:not(pre)>code]:py-0.5 [&_:not(pre)>code]:text-[0.95em]",
  "[&_pre]:select-all [&_pre]:whitespace-pre-wrap [&_pre]:rounded-lg [&_pre]:border [&_pre]:border-line [&_pre]:bg-ink [&_pre]:p-3 [&_pre]:font-sans [&_pre]:text-base [&_pre]:leading-relaxed [&_pre_code]:font-[inherit]",
].join(" ");

/** Tarjeta del slide actual: kicker, título, instrucciones (Markdown saneado) y enlaces. */
export function SlideCard({ slide, hint }: { slide: Slide; hint: boolean }) {
  const body = slide.phone?.body?.trim() ? slide.phone.body : null;
  const links = slide.phone?.links ?? [];
  return (
    <Card className="grid gap-4">
      <div className="grid gap-1">
        {slide.kicker ? <p className="text-sm font-semibold text-primary">{slide.kicker}</p> : null}
        <h1 className="font-display text-[1.75rem] leading-tight font-bold text-balance">{slide.title}</h1>
      </div>
      {hint ? <p className="text-lg font-semibold text-muted">Mira la pantalla principal</p> : null}
      {body ? <div className={PROSE} dangerouslySetInnerHTML={{ __html: renderMarkdown(body) }} /> : null}
      <PhoneLinks links={links} />
    </Card>
  );
}
