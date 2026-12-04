// @vitest-environment jsdom
import { createElement } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render } from "@testing-library/react";
import raw from "../../../src/assets/brand/guategeeks-logo.svg?raw";
import { BrandLogo } from "../../../src/components/brand/BrandLogo";
import { prepareLogoSvg } from "../../../src/components/brand/prepareLogoSvg";

const count = (text: string, pattern: RegExp) => (text.match(pattern) ?? []).length;
/** La etiqueta raíz, tal cual. */
const rootTag = (svg: string) => /^<svg\b[^>]*>/.exec(svg)?.[0] ?? "";
/** Todo lo que va después de la etiqueta raíz. */
const inner = (svg: string) => svg.slice(svg.indexOf(">", svg.indexOf("<svg")) + 1);

afterEach(cleanup);

describe("prepareLogoSvg (sobre el archivo real del logo)", () => {
  it("el archivo es el de la spec 7.9: declaración XML, raíz Layer_2 y 6 018 B", () => {
    expect(raw.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true);
    expect(raw).toContain('<svg id="Layer_2" data-name="Layer 2"');
    expect(new TextEncoder().encode(raw).length).toBe(6018);
  });

  it("la salida no contiene <?xml y es un solo <svg", () => {
    const svg = prepareLogoSvg(raw);
    expect(svg).not.toContain("<?xml");
    expect(svg.startsWith("<svg ")).toBe(true);
    expect(count(svg, /<svg[\s>]/g)).toBe(1);
    expect(svg.trimEnd().endsWith("</svg>")).toBe(true);
  });

  it("la etiqueta raíz lleva rol, nombre, ancho fluido y el mismo viewBox, sin height, id ni data-name", () => {
    const tag = rootTag(prepareLogoSvg(raw));
    expect(tag).toContain('role="img"');
    expect(tag).toContain('aria-label="GuateGeeks"');
    expect(tag).toContain('width="100%"');
    expect(tag).toContain('focusable="false"');
    expect(tag).toContain('viewBox="0 0 193.48 39.77"');
    expect(tag).toContain('xmlns="http://www.w3.org/2000/svg"');
    expect(tag).not.toMatch(/\bheight=/);
    expect(tag).not.toContain('id="Layer_2"');
    expect(tag).not.toMatch(/\bid=/);
    expect(tag).not.toMatch(/data-name/);
    expect(count(tag, /\brole=/g)).toBe(1);
    expect(count(tag, /viewBox=/g)).toBe(1);
  });

  it("el <style> y los colores siguen iguales: no cambia nada fuera de la etiqueta raíz", () => {
    const svg = prepareLogoSvg(raw);
    const style = (text: string) => /<style>[\s\S]*?<\/style>/.exec(text)?.[0];
    expect(style(svg)).toBeTruthy();
    expect(style(svg)).toBe(style(raw));
    for (const color of ["#5fbad6", "#ef8556", "#685599", "#4c2a1c"]) {
      expect(count(svg, new RegExp(color, "g"))).toBe(count(raw, new RegExp(color, "g")));
      expect(svg).toContain(color);
    }
    for (const cls of ["cls-1", "cls-2", "cls-3", "cls-4", "cls-5"]) expect(svg).toContain(`.${cls} {`);
    expect(inner(svg)).toBe(inner(raw).trimEnd());
  });

  it("lanza con <script, <foreignObject, onload=, javascript: y con dos <svg", () => {
    const body = (extra: string) => raw.replace("</svg>", `${extra}</svg>`);
    expect(() => prepareLogoSvg(body("<script>alert(1)</script>"))).toThrow();
    expect(() => prepareLogoSvg(body("<foreignObject><p>hola</p></foreignObject>"))).toThrow();
    expect(() => prepareLogoSvg(raw.replace("<svg ", '<svg onload="alert(1)" '))).toThrow();
    expect(() => prepareLogoSvg(body('<a href="javascript:alert(1)"><path d="M0,0"/></a>'))).toThrow();
    expect(() => prepareLogoSvg(body('<svg viewBox="0 0 1 1"></svg>'))).toThrow();
    expect(() => prepareLogoSvg(`${raw}${raw}`)).toThrow();
    expect(() => prepareLogoSvg("")).toThrow();
    expect(() => prepareLogoSvg("<p>no es un svg</p>")).toThrow();
  });
});

describe("BrandLogo", () => {
  it("pinta el logo en línea con rol y nombre, nunca como <img>", () => {
    const { container } = render(createElement(BrandLogo));
    expect(container.querySelectorAll('[role="img"][aria-label="GuateGeeks"]')).toHaveLength(1);
    expect(container.querySelector('[role="img"]')?.tagName.toLowerCase()).toBe("svg");
    expect(container.querySelector("img")).toBeNull();
    expect(container.querySelectorAll("svg")).toHaveLength(1);
  });

  it("className va en el <span> que lo envuelve", () => {
    const { container } = render(createElement(BrandLogo, { className: "block w-40" }));
    const span = container.firstElementChild;
    expect(span?.tagName).toBe("SPAN");
    expect(span?.className).toBe("block w-40");
    expect(span?.querySelector("svg")).toBeTruthy();
    // sin className no queda el atributo vacío
    cleanup();
    const bare = render(createElement(BrandLogo)).container.firstElementChild;
    expect(bare?.hasAttribute("class")).toBe(false);
  });
});
