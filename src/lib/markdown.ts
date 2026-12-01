import { marked } from "marked";
import DOMPurify from "dompurify";

const ALLOWED_TAGS = ["h1", "h2", "h3", "h4", "p", "ul", "ol", "li", "strong", "em", "code", "pre", "blockquote", "a", "img", "br", "hr"];
const ALLOWED_ATTR = ["href", "src", "alt", "title", "rel"];

const SCHEMES: Record<string, Record<string, string[]>> = {
  A: { href: ["http:", "https:", "mailto:"] },
  IMG: { src: ["https:"] },
};

function schemeOk(tag: string, attr: string, value: string): boolean {
  const allowed = SCHEMES[tag]?.[attr];
  if (!allowed) return true;
  // Los esquemas se evalúan sobre el valor sin espacios/control, como hace el navegador.
  // eslint-disable-next-line no-control-regex
  const cleaned = value.replace(/[\u0000- ]/g, "");
  const m = /^([a-zA-Z][a-zA-Z0-9+.-]*:)/.exec(cleaned);
  if (!m) return !cleaned.startsWith("//") || tag === "A"; // relativo
  return allowed.includes(m[1]!.toLowerCase());
}

// HTML crudo en el Markdown se descarta: solo se admite sintaxis Markdown.
const noRawHtml = new marked.Renderer();
noRawHtml.html = () => "";

let installed = false;
function install() {
  if (installed) return;
  installed = true;
  DOMPurify.addHook("afterSanitizeAttributes", (node) => {
    const el = node as Element;
    if (!el.tagName) return;
    const tag = el.tagName.toUpperCase();
    for (const attr of ["href", "src"]) {
      const v = el.getAttribute(attr);
      if (v !== null && !schemeOk(tag, attr, v)) el.removeAttribute(attr);
    }
    if (tag === "IMG" && !el.getAttribute("src")) el.remove();
    if (tag === "A") el.setAttribute("rel", "noopener noreferrer");
  });
}

/** Markdown de la presentación → HTML saneado (lista cerrada de etiquetas y esquemas). */
export function renderMarkdown(md: string): string {
  install();
  // Se quitan las etiquetas HTML antes de analizar: un bloque HTML crudo se tragaría el Markdown que sigue.
  const stripped = md
    .replace(/<(script|style)\b[\s\S]*?<\/\1\s*>/gi, "")
    .replace(/<\/?[a-zA-Z][a-zA-Z0-9-]*(\s[^>]*)?\/?>/g, "");
  const raw = marked.parse(stripped, { async: false, renderer: noRawHtml });
  return DOMPurify.sanitize(raw, { ALLOWED_TAGS, ALLOWED_ATTR, ALLOW_DATA_ATTR: false });
}
