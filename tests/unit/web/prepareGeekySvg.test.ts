import { describe, expect, it } from "vitest";
import raw from "@guategeeks/geeky/assets/static/Geeky.svg?raw";
import { prepareGeekySvg } from "../../../src/components/geeky/prepareGeekySvg";

const ids = (svg: string) => [...svg.matchAll(/\bid="([^"]*)"/g)].map((m) => m[1] ?? "");
const refs = (svg: string) => [...svg.matchAll(/url\(#([^)]*)\)/g)].map((m) => m[1] ?? "");
const count = (text: string, pattern: RegExp) => (text.match(pattern) ?? []).length;

describe("prepareGeekySvg (sobre el archivo real del paquete)", () => {
  it("deja un solo <svg> decorativo, sin rol, con la montura en currentColor", () => {
    const svg = prepareGeekySvg(raw, { idPrefix: "gk-" });
    expect(count(svg, /<svg[\s>]/g)).toBe(1);
    expect(svg.startsWith("<svg ")).toBe(true);
    expect(svg).toContain('aria-hidden="true"');
    expect(svg).toContain('focusable="false"');
    expect(svg).not.toMatch(/\brole=/);
    expect(svg).not.toMatch(/aria-label=/);
    expect(count(raw, /#34314f/gi)).toBe(11);
    expect(count(svg, /#34314f/gi)).toBe(0);
    expect(count(svg, /currentColor/g)).toBe(11);
    // la raíz es exactamente la de la spec 9.2
    expect(svg).toMatch(
      /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="-32 -32 64 64" width="100%" height="100%" aria-hidden="true" focusable="false" style="display:block;overflow:visible">/,
    );
  });

  it("viewBox: escenario de 64 unidades a zoom 1, ±32/zoom en general y el recorte tight", () => {
    expect(prepareGeekySvg(raw, { idPrefix: "a-" })).toContain('viewBox="-32 -32 64 64"');
    expect(prepareGeekySvg(raw, { idPrefix: "a-", zoom: 1 })).toContain('viewBox="-32 -32 64 64"');
    expect(prepareGeekySvg(raw, { idPrefix: "a-", zoom: 1.3 })).toContain('viewBox="-24.615 -24.615 49.231 49.231"');
    expect(prepareGeekySvg(raw, { idPrefix: "a-", tight: true })).toContain('viewBox="-23.5 -13.5 47 27"');
    // tight manda sobre zoom, y el viewBox original del archivo no sobrevive
    expect(prepareGeekySvg(raw, { idPrefix: "a-", zoom: 1.3, tight: true })).toContain('viewBox="-23.5 -13.5 47 27"');
    expect(prepareGeekySvg(raw, { idPrefix: "a-" })).not.toContain('viewBox="-30 -30 60 60"');
    expect(count(prepareGeekySvg(raw, { idPrefix: "a-" }), /viewBox=/g)).toBe(1);
  });

  it("todo id y todo url(#…) empiezan por el prefijo", () => {
    const svg = prepareGeekySvg(raw, { idPrefix: "gk-splash-" });
    expect(ids(svg)).toHaveLength(ids(raw).length);
    expect(ids(svg).length).toBeGreaterThan(30);
    expect(refs(svg)).toHaveLength(refs(raw).length);
    expect(refs(svg).length).toBeGreaterThan(0);
    for (const id of ids(svg)) expect(id.startsWith("gk-splash-"), id).toBe(true);
    for (const ref of refs(svg)) expect(ref.startsWith("gk-splash-"), ref).toBe(true);
    // cada referencia sigue apuntando a un id que existe
    for (const ref of refs(svg)) expect(ids(svg)).toContain(ref);
    // dos copias con prefijos distintos no comparten ningún id
    const other = new Set(ids(prepareGeekySvg(raw, { idPrefix: "otro-" })));
    expect(ids(svg).filter((id) => other.has(id))).toEqual([]);
  });

  it("sanea el prefijo: los ids de useId() no meten «:», ««» ni «»» en un id ni en un url(#…)", () => {
    for (const idPrefix of ["«r1»:", ":r1:", "gk«r2»-"]) {
      const svg = prepareGeekySvg(raw, { idPrefix });
      for (const name of [...ids(svg), ...refs(svg)]) expect(name, name).toMatch(/^[A-Za-z0-9_-]+$/);
      for (const ref of refs(svg)) expect(ids(svg)).toContain(ref);
    }
    expect(ids(prepareGeekySvg(raw, { idPrefix: "«r1»:" }))).toContain("r1eye0");
    expect(refs(prepareGeekySvg(raw, { idPrefix: "«r1»:" }))).toContain("r1eye0");
  });

  it("lanza con <script>, con dos <svg> y sin el color de la montura", () => {
    expect(() => prepareGeekySvg(raw.replace("</svg>", "<script>alert(1)</script></svg>"), { idPrefix: "x-" })).toThrow();
    expect(() => prepareGeekySvg(`${raw}${raw}`, { idPrefix: "x-" })).toThrow();
    expect(() => prepareGeekySvg(raw.replace("</svg>", "<svg></svg></svg>"), { idPrefix: "x-" })).toThrow();
    expect(() => prepareGeekySvg(raw.replace(/#34314f/gi, "#000000"), { idPrefix: "x-" })).toThrow(/#34314f/);
    expect(() => prepareGeekySvg("", { idPrefix: "x-" })).toThrow();
    expect(() => prepareGeekySvg("<p>#34314f</p>", { idPrefix: "x-" })).toThrow();
  });

  it("lanza con <foreignObject>, con un manejador on…= y con javascript:", () => {
    expect(() =>
      prepareGeekySvg(raw.replace("</svg>", "<foreignObject></foreignObject></svg>"), { idPrefix: "x-" }),
    ).toThrow();
    expect(() => prepareGeekySvg(raw.replace("<g ", '<g onload="alert(1)" '), { idPrefix: "x-" })).toThrow();
    expect(() => prepareGeekySvg(raw.replace("<g ", '<g href="javascript:alert(1)" '), { idPrefix: "x-" })).toThrow();
  });

  it("es pura: la misma entrada da la misma salida, también llamada dos veces seguidas", () => {
    const first = prepareGeekySvg(raw, { idPrefix: "gk-" });
    expect(prepareGeekySvg(raw, { idPrefix: "gk-" })).toBe(first);
    expect(prepareGeekySvg(raw, { idPrefix: "gk-" })).toBe(first);
  });
});
