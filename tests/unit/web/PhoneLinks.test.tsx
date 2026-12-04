// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { keyShapeClasses } from "../../../src/components/Button";
import { PhoneLinks } from "../../../src/features/participant/PhoneLinks";

/* Enlaces del slide en el teléfono (spec 11.1, fila «Enlaces del teléfono»). */

const LINKS = [
  { label: "Quick, Draw!", url: "https://quickdraw.withgoogle.com/" },
  { label: "Teachable Machine", url: "https://teachablemachine.withgoogle.com/" },
];

const DEFAULT_PALETTE = /\b(slate|amber|red|emerald|violet|indigo)-[0-9]{2,3}\b|\b(bg|ring|text|border)-white\b|opacity/;

afterEach(cleanup);

describe("PhoneLinks", () => {
  it("cada enlace es una tecla quieta a todo el ancho de 56 px con travel", () => {
    render(<PhoneLinks links={LINKS} />);
    const links = screen.getAllByRole("link") as HTMLAnchorElement[];
    expect(links).toHaveLength(2);
    for (const link of links) {
      const classes = link.className.split(" ");
      // la forma de tecla grande (radio, tipografía, caída, recorrido, foco) tal cual la da `Button`
      for (const c of keyShapeClasses("lg").split(" ")) expect(classes).toContain(c);
      // todo el ancho y 56 px: `min-h-14!` manda sobre los 60 px de la tecla grande
      for (const c of ["w-full", "min-h-14!"]) expect(classes).toContain(c);
      // quieta: superficie, texto normal y borde fino
      for (const c of ["bg-surface-2", "text-fg", "border-line-strong", "border-(length:--stroke-quiet)"]) expect(classes).toContain(c);
      // travel y foco
      for (const c of ["active:translate-y-(--drop)", "active:shadow-none", "focus-visible:focus-ring"]) expect(classes).toContain(c);
      expect(link.className).not.toMatch(DEFAULT_PALETTE);
      expect(link.className).not.toMatch(/ring-secondary|outline-none/);
      expect(link.target).toBe("_blank");
      expect(link.rel).toBe("noopener noreferrer");
    }
    expect(links.map((link) => link.href)).toEqual(LINKS.map((l) => l.url));
  });

  it("el texto sigue siendo «Etiqueta ↗» con «↗» como primer hijo aria-hidden", () => {
    render(<PhoneLinks links={LINKS} />);
    const link = screen.getByRole("link", { name: "Quick, Draw! (se abre en otra pestaña)" });
    expect(link.textContent).toBe("Quick, Draw! ↗");
    const hidden = link.querySelectorAll('[aria-hidden="true"]');
    expect(hidden).toHaveLength(1);
    expect(hidden[0]!.textContent).toBe("↗");
    expect(link.querySelector("img")).toBeNull();
  });

  it("solo pinta los enlaces https; sin ninguno no pinta nada", () => {
    const { container, rerender } = render(
      <PhoneLinks links={[{ label: "Inseguro", url: "http://example.com" }, { label: "Guion", url: "javascript:alert(1)" }, LINKS[0]!]} />,
    );
    expect(screen.getAllByRole("link")).toHaveLength(1);
    rerender(<PhoneLinks links={[{ label: "Inseguro", url: "http://example.com" }]} />);
    expect(container.firstChild).toBeNull();
  });
});
