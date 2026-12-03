import { isHttpsUrl } from "@geek-slides/shared";

// Misma forma que `Button` tamaño lg; es un enlace porque abre la herramienta en otra pestaña.
const LINK_CLS =
  "flex min-h-14 w-full items-center justify-center gap-2 rounded-lg border-2 border-primary/70 bg-ink px-6 py-3 text-center text-lg font-semibold text-fg hover:bg-line focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-secondary";

/** Enlaces del slide a herramientas externas. Solo se pintan los https (aunque el esquema ya lo valide). */
export function PhoneLinks({ links }: { links: { label: string; url: string }[] }) {
  const safe = links.filter((l) => isHttpsUrl(l.url));
  if (safe.length === 0) return null;
  return (
    <ul className="grid gap-3">
      {safe.map((l, i) => (
        <li key={`${i}-${l.url}`}>
          <a href={l.url} target="_blank" rel="noopener noreferrer" aria-label={`${l.label} (se abre en otra pestaña)`} className={LINK_CLS}>
            {l.label} <span aria-hidden="true">↗</span>
          </a>
        </li>
      ))}
    </ul>
  );
}
