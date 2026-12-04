// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { Donut } from "../../../src/interactions/charts/Donut";
import { CATEGORICAL_PALETTE } from "../../../src/interactions/charts/palette";

const segments = [
  { label: "Rojo", value: 3, color: "#111" },
  { label: "Azul", value: 1, color: "#222" },
  { label: "Verde", value: 0, color: "#333" },
];

// Sin `globals`, Testing Library no limpia sola: a nivel de archivo, para que ningún bloque dependa del orden.
afterEach(cleanup);

describe("Donut", () => {
  it("expone aria-label con etiqueta, conteo y porcentaje", () => {
    render(<Donut segments={segments} total={4} />);
    const img = screen.getByRole("img");
    expect(img.getAttribute("aria-label")).toBe("Rojo: 3 (75 %), Azul: 1 (25 %), Verde: 0 (0 %)");
  });
  it("leyenda visible con etiqueta, conteo y porcentaje", () => {
    render(<Donut segments={segments} total={4} />);
    const items = screen.getAllByRole("listitem");
    expect(items).toHaveLength(3);
    expect(items[0]?.textContent).toContain("Rojo");
    expect(items[0]?.textContent).toContain("3 · 75 %");
    expect(items[1]?.textContent).toContain("1 · 25 %");
  });
  it("dibuja solo arcos de segmentos con valor", () => {
    const { container } = render(<Donut segments={segments} total={4} />);
    expect(container.querySelectorAll("svg circle[data-segment]")).toHaveLength(2);
  });
  it("cada arco lleva contorno en edge y las claves no dependen de la etiqueta", () => {
    const dup = [{ label: "Igual", value: 1, color: "#111" }, { label: "Igual", value: 1, color: "#222" }];
    const { container } = render(<Donut segments={dup} total={2} />);
    expect(container.querySelectorAll("svg circle[data-outline][stroke='var(--color-edge)']")).toHaveLength(2);
    expect(container.querySelectorAll("svg circle[data-segment]")).toHaveLength(2);
  });
  it("el anillo de fondo y la muestra de la leyenda siguen en currentColor", () => {
    const { container } = render(<Donut segments={segments} total={4} />);
    expect(container.querySelectorAll("svg circle[stroke='currentColor']")).toHaveLength(1);
    const swatches = [...container.querySelectorAll<HTMLElement>("li > span[aria-hidden='true']")];
    expect(swatches).toHaveLength(3);
    for (const s of swatches) expect(s.className).toContain("border-current");
  });
  it("los arcos solo se mueven con motion-safe: y con los tokens de «crecer»", () => {
    const { container } = render(<Donut segments={segments} total={4} />);
    const classTokens = (el: Element) => (el.getAttribute("class") ?? "").split(/\s+/).filter(Boolean);
    for (const arc of container.querySelectorAll("svg circle[data-segment]")) {
      expect(classTokens(arc)).toEqual(expect.arrayContaining(["motion-safe:duration-(--duration-slow)", "motion-safe:ease-standard"]));
    }
    const moving = [...container.querySelectorAll("*")].flatMap(classTokens).filter((c) => /(^|:)(animate-|transition|duration-|ease-)/.test(c));
    expect(moving.filter((c) => !c.includes("motion-safe:"))).toEqual([]);
  });
  it("la etiqueta de la leyenda («Más votada») es inverse, un solo elemento con su texto entero", () => {
    render(<Donut segments={[{ label: "Rojo", value: 3, color: "#111", badge: "Más votada" }, { label: "Azul", value: 1, color: "#222" }]} total={4} />);
    const tags = screen.getAllByText("Más votada");
    expect(tags).toHaveLength(1);
    expect(tags[0]!.textContent).toBe("Más votada");
    expect(tags[0]!.className).toContain("bg-inverse");
    expect(tags[0]!.className).toContain("text-on-inverse");
    expect(tags[0]!.className).toContain("motion-safe:animate-stamp");
  });
  it("un único segmento con todo el total dibuja el anillo completo", () => {
    const { container } = render(<Donut segments={[{ label: "Solo", value: 2, color: "#111" }]} total={2} />);
    expect(container.querySelectorAll("svg circle[data-segment]")).toHaveLength(1);
    expect(screen.getByRole("img").getAttribute("aria-label")).toBe("Solo: 2 (100 %)");
  });
});

describe("paleta categórica", () => {
  it("tiene al menos 6 tonos distintos", () => {
    expect(CATEGORICAL_PALETTE.length).toBeGreaterThanOrEqual(6);
    expect(new Set(CATEGORICAL_PALETTE).size).toBe(CATEGORICAL_PALETTE.length);
  });
  it("los conteos de la leyenda y el total usan numerales", () => {
    const { container } = render(<Donut segments={segments} total={4} />);
    expect(screen.getByText("3 · 75 %").className).toContain("numerals");
    expect(container.querySelector("svg text")!.getAttribute("class")).toContain("numerals");
  });
});
