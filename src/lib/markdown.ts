import { marked } from "marked";
import createDOMPurify from "dompurify";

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
  if (!m) return false; // rutas relativas, "#..." y "//host" no se admiten
  return allowed.includes(m[1]!.toLowerCase());
}

function stripTags(html: string): string {
  return html
    .replace(/<(script|style)\b[\s\S]*?<\/\1\s*>/gi, "")
    .replace(/<\/?[a-zA-Z][a-zA-Z0-9-]*(\s[^>]*)?\/?>/g, "");
}

// HTML crudo: solo se quitan las etiquetas de los tokens html; el Markdown que los rodea se conserva
// y el código (spans/bloques) no pasa por aquí.
const renderer = new marked.Renderer();
renderer.html = (t) => (t.block ? (marked.parse(stripTags(t.text), { async: false }) as string) : "");

let purifier: ReturnType<typeof createDOMPurify> | null = null;
function getPurifier() {
  if (purifier) return purifier;
  purifier = createDOMPurify(window);
  purifier.addHook("afterSanitizeAttributes", (node) => {
    const el = node as Element;
    if (!el.tagName) return;
    const tag = el.tagName.toUpperCase();
    for (const attr of ["href", "src"]) {
      const v = el.getAttribute(attr);
      if (v !== null && !schemeOk(tag, attr, v)) el.removeAttribute(attr);
    }
    if (tag === "IMG" && !el.getAttribute("src")) el.remove();
    // Los enlaces abren en otra pestaña: en el teléfono, un toque no debe sacar a la persona de la sesión.
    // `target` no está en ALLOWED_ATTR: lo pone solo este gancho, después del saneado, y siempre con «_blank».
    if (tag === "A") {
      el.setAttribute("rel", "noopener noreferrer");
      el.setAttribute("target", "_blank");
    }
  });
  return purifier;
}

/** Markdown de la presentación → HTML saneado (lista cerrada de etiquetas y esquemas). */
export function renderMarkdown(md: string): string {
  const raw = marked.parse(md, { async: false, renderer });
  return getPurifier().sanitize(raw, { ALLOWED_TAGS, ALLOWED_ATTR, ALLOW_DATA_ATTR: false });
}
