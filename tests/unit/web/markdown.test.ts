// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { renderMarkdown } from "../../../src/lib/markdown";

describe("renderMarkdown", () => {
  it("elimina script, onerror y javascript:", () => {
    const out = renderMarkdown('# Hola\n<script>alert(1)</script>\n<img src=x onerror="alert(1)">\n[a](javascript:alert(1)) [b](https://ok.test)');
    expect(out).toContain("<h1");
    expect(out).not.toMatch(/<script|onerror|javascript:/i);
    expect(out).toContain('href="https://ok.test"');
  });
  it("enlaces con rel seguro y esquemas permitidos", () => {
    const out = renderMarkdown("[m](mailto:a@b.test) [h](http://h.test) [d](data:text/html,x)");
    expect(out).toContain('rel="noopener noreferrer"');
    expect(out).toContain('href="mailto:a@b.test"');
    expect(out).toContain('href="http://h.test"');
    expect(out).not.toContain("data:");
  });
  it("img solo https", () => {
    const out = renderMarkdown("![a](https://i.test/x.png) ![b](http://i.test/y.png) ![c](data:image/png;base64,AAAA)");
    expect(out).toContain('src="https://i.test/x.png"');
    expect(out).not.toContain("http://i.test");
    expect(out).not.toContain("data:");
  });
  it("descarta etiquetas fuera de la lista", () => {
    const out = renderMarkdown('<iframe src="https://x.test"></iframe><div style="x">t</div><form></form>');
    expect(out).not.toMatch(/<iframe|<div|<form|style=/i);
  });
});
