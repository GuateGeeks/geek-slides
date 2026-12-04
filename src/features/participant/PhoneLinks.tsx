import { isHttpsUrl } from "@geek-slides/shared";
import { buttonClasses } from "../../components/Button";

/*
 * Tecla quieta grande a todo el ancho; es un enlace porque abre la herramienta en otra pestaña. La forma, el
 * recorrido y el foco son los de `Button`; el alto es de 56 px (spec 11.1), no los 60 de la tecla grande: va con
 * `!` porque las dos utilidades de alto mínimo conviven en la lista y el orden de la hoja daría los 60.
 */
const LINK_CLS = `${buttonClasses("ghost", "lg")} w-full min-h-14!`;

/** Enlaces del slide a herramientas externas. Solo se pintan los https (aunque el esquema ya lo valide). */
export function PhoneLinks({ links }: { links: { label: string; url: string }[] }) {
  const safe = links.filter((l) => isHttpsUrl(l.url));
  if (safe.length === 0) return null;
  return (
    <ul className="grid gap-4 pb-(--drop)">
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
