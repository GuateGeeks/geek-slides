// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import type { Team } from "@geek-slides/shared";
import { TeamBadge } from "../../../src/features/participant/TeamBadge";
import { teamColor } from "../../../src/lib/teamColors";

/* Pegatina del equipo propio en el teléfono (spec 7.3 y 11.1). */

const TEAMS: Team[] = [
  { id: "t1", name: "Emprende", mission: "m1" },
  { id: "t2", name: "Antiestafas", mission: "m2" },
  { id: "t3", name: "Turismo", mission: "m3" },
];

/** El color tal como lo devuelve jsdom al leer `style` (lo normaliza a `rgb(...)`). */
function cssColor(value: string): string {
  const probe = document.createElement("span");
  probe.style.color = value;
  return probe.style.color;
}

const DEFAULT_PALETTE = /\b(slate|amber|red|emerald|violet|indigo)-[0-9]{2,3}\b|\b(bg|ring|text|border)-white\b|opacity/;

afterEach(cleanup);

describe("TeamBadge", () => {
  it("pegatina: número en <b aria-hidden> y «Equipo N · Nombre» en su propio span con truncate; /^Equipo [1-8] · / encuentra un solo elemento", () => {
    const { container } = render(<TeamBadge teams={TEAMS} teamId="t3" />);
    const found = screen.getAllByText(/^Equipo [1-8] · /);
    expect(found).toHaveLength(1);
    const text = found[0]!;
    expect(text.tagName).toBe("SPAN");
    expect(text.textContent).toBe("Equipo 3 · Turismo");
    expect(text.className.split(" ")).toContain("truncate");

    const sticker = container.firstElementChild!;
    expect(sticker.tagName).toBe("SPAN");
    expect(text.parentElement).toBe(sticker);
    // el número es decoración: va primero, en un <b> oculto a los lectores, y no forma parte del texto del nombre
    const number = sticker.firstElementChild!;
    expect(number.tagName).toBe("B");
    expect(number.getAttribute("aria-hidden")).toBe("true");
    expect(number.textContent).toBe("3");
    expect(number.nextElementSibling).toBe(text);
    expect(sticker.children).toHaveLength(2);
    expect(container.querySelector("img")).toBeNull();
  });

  it("un nombre de equipo de 40 caracteres sigue en ese mismo span, con truncate, y el número queda fuera", () => {
    const long = "Equipazo de nombre larguísimo sin cortes"; // 40 caracteres
    expect(long).toHaveLength(40);
    const { container } = render(<TeamBadge teams={[...TEAMS, { id: "t4", name: long, mission: "m4" }]} teamId="t4" />);
    const found = screen.getAllByText(/^Equipo [1-8] · /);
    expect(found).toHaveLength(1);
    const text = found[0]!;
    expect(text.textContent).toBe(`Equipo 4 · ${long}`);
    const classes = text.className.split(" ");
    for (const c of ["truncate", "min-w-0"]) expect(classes).toContain(c);
    // la pegatina puede encogerse dentro de la cabecera; el número no se encoge ni se recorta con el texto
    const sticker = container.firstElementChild!;
    for (const c of ["min-w-0", "max-w-full"]) expect(sticker.className.split(" ")).toContain(c);
    const number = sticker.querySelector("b")!;
    expect(text.contains(number)).toBe(false);
    expect(number.textContent).toBe("4");
    expect(number.className.split(" ")).toContain("shrink-0");
  });

  it("entra con motion-safe:animate-stamp, usa teamColor(index) con tinta y contorno edge, y ninguna clase de la paleta por defecto", () => {
    const { container } = render(<TeamBadge teams={TEAMS} teamId="t2" />);
    const sticker = container.firstElementChild as HTMLElement;
    const classes = sticker.className.split(" ");
    // borde crema, contorno y caída en `edge` (la sombra de pegatina), giro de −2.5° y sello al entrar
    for (const c of ["motion-safe:animate-stamp", "border-inverse", "shadow-sticker", "rounded-sticker", "[rotate:-2.5deg]"]) {
      expect(classes).toContain(c);
    }
    expect(classes.filter((c) => c.includes("animate-"))).toEqual(["motion-safe:animate-stamp"]);
    const color = teamColor(1);
    expect(sticker.style.backgroundColor).toBe(cssColor(color.bg));
    expect(sticker.style.color).toBe(cssColor(color.fg));
    // el número va en un cuadro de tinta con la cifra del color del equipo
    const number = sticker.querySelector("b") as HTMLElement;
    expect(number.style.backgroundColor).toBe(cssColor(color.fg));
    expect(number.style.color).toBe(cssColor(color.bg));
    for (const el of [sticker, ...sticker.querySelectorAll("*")]) expect(el.className).not.toMatch(DEFAULT_PALETTE);
  });

  it("sin equipos, sin equipo propio o con un id desconocido no pinta nada", () => {
    const { container, rerender } = render(<TeamBadge teams={null} teamId="t1" />);
    expect(container.firstChild).toBeNull();
    rerender(<TeamBadge teams={TEAMS} teamId={null} />);
    expect(container.firstChild).toBeNull();
    rerender(<TeamBadge teams={TEAMS} teamId="otro" />);
    expect(container.firstChild).toBeNull();
  });
});
