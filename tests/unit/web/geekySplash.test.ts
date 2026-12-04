import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  geekySplash,
  readSplashTokens,
  renderSplashHtml,
  type SplashTokens,
} from "../../../src/build/geekySplash";

const THEME = readFileSync("src/styles/theme.css", "utf8");
const INDEX = readFileSync("index.html", "utf8");

const TOKENS: SplashTokens = {
  "--splash-bg": "#1f0d2e",
  "--splash-frame": "#b79cff",
  "--splash-fg": "#fff6e9",
  "--splash-size": "9rem",
  "--splash-in": "900ms",
  "--splash-out": "240ms",
};

/** Un tema mínimo y válido; cada caso cambia una pieza. */
function theme(overrides: { dark?: string; root?: string; base?: string } = {}): string {
  const base = overrides.base ?? "--color-canvas: #f5f0fa; --color-fg: #1f0d2e; --color-geeky: #34314f;";
  const dark = overrides.dark ?? "--color-canvas: #1f0d2e; --color-fg: #fff6e9; --color-geeky: #b79cff;";
  const root = overrides.root ?? "--duration-base: 240ms; --duration-epic: 900ms; --geeky-lg: 9rem;";
  return `@theme { ${base} }\n.theme-dark { ${dark} }\n:root { ${root} }\n`;
}

const MARKERS = ["<!--geeky:splash-->", "<!--brand:logo-->", "/*geeky:tokens*/"] as const;
const SHELL = `<style>:root { /*geeky:tokens*/ }</style><div id="splash"><div class="splash-geeky"><!--geeky:splash--></div><div class="splash-logo"><!--brand:logo--></div></div>`;

/** El gancho del plugin, tal como lo ve Vite. */
function hook() {
  const transform = geekySplash().transformIndexHtml;
  if (!transform || typeof transform === "function") throw new Error("transformIndexHtml debe ser un objeto con order y handler");
  return transform;
}

/** `index.html` real pasado por el plugin (raíz = directorio de trabajo, como en `vite build`). */
async function filled(): Promise<string> {
  const out = await hook().handler.call({} as never, INDEX, { path: "/index.html", filename: resolve("index.html") });
  if (typeof out !== "string") throw new Error("el plugin debe devolver el HTML como texto");
  return out;
}

describe("readSplashTokens", () => {
  it("lee los seis tokens del tema real, del bloque .theme-dark y de :root", () => {
    expect(readSplashTokens(readFileSync("src/styles/theme.css", "utf8"))).toEqual({
      "--splash-bg": "#1f0d2e", "--splash-frame": "#b79cff", "--splash-fg": "#fff6e9", "--splash-size": "9rem", "--splash-in": "900ms", "--splash-out": "240ms" });
  });

  it("con valores distintos en @theme y en .theme-dark gana .theme-dark", () => {
    const css = theme({
      base: "--color-canvas: #111111; --color-fg: #222222; --color-geeky: #333333;",
      dark: "--color-canvas: #aaaaaa; --color-fg: #bbbbbb; --color-geeky: #cccccc;",
    });
    expect(readSplashTokens(css)).toEqual({
      ...TOKENS,
      "--splash-bg": "#aaaaaa",
      "--splash-fg": "#bbbbbb",
      "--splash-frame": "#cccccc",
    });
    // el orden de los bloques no importa, y un comentario que nombre el bloque no cuenta
    const reordered = `/* .theme-dark { --color-canvas: #000000; } */\n:root { --duration-base: 0.24s; --duration-epic: 1s; --geeky-lg: 8rem; }\n.theme-dark { --color-canvas: #aaaaaa; --color-fg: #bbbbbb; --color-geeky: #cccccc; }\n@theme { --color-canvas: #111111; }`;
    expect(readSplashTokens(reordered)).toEqual({
      "--splash-bg": "#aaaaaa",
      "--splash-frame": "#cccccc",
      "--splash-fg": "#bbbbbb",
      "--splash-size": "8rem",
      "--splash-in": "1s",
      "--splash-out": "0.24s",
    });
  });

  it("los colores salen solo de .theme-dark: un valor en @theme o en :root no lo suple", () => {
    expect(() => readSplashTokens(theme({ dark: "--color-canvas: #1f0d2e; --color-fg: #fff6e9;" }))).toThrow(/--color-geeky/);
    expect(() =>
      readSplashTokens(theme({ dark: "--color-canvas: #1f0d2e; --color-fg: #fff6e9;", root: "--color-geeky: #b79cff; --duration-base: 240ms; --duration-epic: 900ms; --geeky-lg: 9rem;" })),
    ).toThrow(/--color-geeky/);
    // ni una regla anidada (por ejemplo dentro de @media) cuenta como el bloque del tema
    expect(() =>
      readSplashTokens(`@media print { .theme-dark { --color-canvas: #1f0d2e; --color-fg: #fff6e9; --color-geeky: #b79cff; } }\n:root { --duration-base: 240ms; --duration-epic: 900ms; --geeky-lg: 9rem; }`),
    ).toThrow(/--color-canvas/);
  });

  it("lanza nombrando el token si falta, si un color no es #rrggbb o si una duración no es ms|s", () => {
    // faltan
    expect(() => readSplashTokens(theme({ dark: "--color-canvas: #1f0d2e; --color-fg: #fff6e9;" }))).toThrow(/--color-geeky/);
    expect(() => readSplashTokens(theme({ dark: "--color-fg: #fff6e9; --color-geeky: #b79cff;" }))).toThrow(/--color-canvas/);
    expect(() => readSplashTokens(theme({ dark: "--color-canvas: #1f0d2e; --color-geeky: #b79cff;" }))).toThrow(/--color-fg/);
    expect(() => readSplashTokens(theme({ root: "--duration-base: 240ms; --geeky-lg: 9rem;" }))).toThrow(/--duration-epic/);
    expect(() => readSplashTokens(theme({ root: "--duration-epic: 900ms; --geeky-lg: 9rem;" }))).toThrow(/--duration-base/);
    expect(() => readSplashTokens(theme({ root: "--duration-base: 240ms; --duration-epic: 900ms;" }))).toThrow(/--geeky-lg/);
    expect(() => readSplashTokens("")).toThrow(/--color-canvas/);
    // colores que no son #rrggbb
    for (const bad of ["#b7f", "#b79cffcc", "rebeccapurple", "var(--color-secondary)", "rgb(183 156 255)"]) {
      expect(() => readSplashTokens(theme({ dark: `--color-canvas: #1f0d2e; --color-fg: #fff6e9; --color-geeky: ${bad};` }))).toThrow(/--color-geeky/);
    }
    expect(() => readSplashTokens(theme({ dark: "--color-canvas: negro; --color-fg: #fff6e9; --color-geeky: #b79cff;" }))).toThrow(/--color-canvas/);
    // duraciones que no son ms|s
    for (const bad of ["900", "fast", "var(--x)", "900 ms", "-1s", "1min"]) {
      expect(() => readSplashTokens(theme({ root: `--duration-base: 240ms; --duration-epic: ${bad}; --geeky-lg: 9rem;` }))).toThrow(/--duration-epic/);
    }
    expect(() => readSplashTokens(theme({ root: "--duration-base: pronto; --duration-epic: 900ms; --geeky-lg: 9rem;" }))).toThrow(/--duration-base/);
    // el tamaño es una longitud sencilla: nada que pueda cerrar la regla de index.html
    for (const bad of ["grande", "9rem 2rem", "calc(1rem + 2px)", "9", "url(x)"]) {
      expect(() => readSplashTokens(theme({ root: `--duration-base: 240ms; --duration-epic: 900ms; --geeky-lg: ${bad};` }))).toThrow(/--geeky-lg/);
    }
    // formatos válidos
    expect(readSplashTokens(theme({ dark: "--color-canvas: #1F0D2E; --color-fg: #FFF6E9; --color-geeky: #B79CFF;", root: "--duration-base: 0.24s; --duration-epic: 1.5s; --geeky-lg: 144px;" }))).toEqual({
      "--splash-bg": "#1F0D2E",
      "--splash-frame": "#B79CFF",
      "--splash-fg": "#FFF6E9",
      "--splash-size": "144px",
      "--splash-in": "1.5s",
      "--splash-out": "0.24s",
    });
  });
});

describe("renderSplashHtml", () => {
  it("sustituye los tres marcadores y no interpreta $ del SVG", () => {
    const geekySvg = '<svg data-a="$&" data-b="$1"><path d="M0 0"/>$$ $` $\'</svg>';
    const logoSvg = '<svg role="img" aria-label="GuateGeeks" data-c="$&$2"></svg>';
    const out = renderSplashHtml(SHELL, { geekySvg, logoSvg, tokens: TOKENS });
    expect(out).toContain(`<div class="splash-geeky">${geekySvg}</div>`);
    expect(out).toContain(`<div class="splash-logo">${logoSvg}</div>`);
    for (const marker of MARKERS) expect(out).not.toContain(marker);
    // los seis tokens, cada uno como declaración, dentro de :root { … }
    const block = /:root \{([^}]*)\}/.exec(out)?.[1] ?? "";
    for (const [name, value] of Object.entries(TOKENS)) expect(block).toContain(`${name}: ${value};`);
    expect((block.match(/--splash-/g) ?? []).length).toBe(6);
  });

  it("lanza si index.html perdió cualquiera de los tres marcadores", () => {
    const parts = { geekySvg: "<svg></svg>", logoSvg: "<svg></svg>", tokens: TOKENS };
    for (const marker of MARKERS) {
      const broken = SHELL.replace(marker, "");
      expect(() => renderSplashHtml(broken, parts)).toThrow(marker);
    }
    expect(() => renderSplashHtml("", parts)).toThrow();
    expect(() => renderSplashHtml(SHELL, parts)).not.toThrow();
  });
});

describe("geekySplash (plugin de Vite)", () => {
  it("index.html trae el contrato sin rellenar: marcadores, #splash, #splash-help y #root", () => {
    for (const marker of MARKERS) expect(INDEX.split(marker)).toHaveLength(2);
    expect(INDEX).toContain('<div class="splash-geeky" aria-hidden="true"><!--geeky:splash--></div>');
    expect(INDEX).toContain('<div class="splash-logo"><!--brand:logo--></div>');
    expect(INDEX).toContain('<p id="splash-help">');
    expect(INDEX).toContain('<script type="module" src="/src/main.tsx"></script>');
    expect(INDEX).toContain('<html lang="es">');
    expect(INDEX).toContain("<title>Geek Slides</title>");
  });

  it("el index.html real, ya rellenado, pesa menos de 20 000 B y conserva el contrato", async () => {
    const html = await filled();
    expect(Buffer.byteLength(html, "utf8")).toBeLessThan(20_000);
    for (const marker of MARKERS) expect(html).not.toContain(marker);

    expect(html).toMatch(/<meta name="theme-color" content="#1f0d2e" ?\/?>/);
    expect(html.match(/name="theme-color"/g)).toHaveLength(1);
    expect(html.indexOf('id="splash"')).toBeGreaterThan(-1);
    expect(html.indexOf('id="splash"')).toBeLessThan(html.indexOf('id="root"'));
    expect(html).toContain("pointer-events: none");
    expect(html).toContain("animation-delay: 12s !important");
    expect(html).toContain("Esto está tardando. Revisa tu conexión y recarga la página.");
    expect(html).toContain("Geek Slides necesita JavaScript para funcionar.");

    // tokens del escenario, leídos del tema real
    expect(html).toContain(":root { --splash-bg: #1f0d2e; --splash-frame: #b79cff; --splash-fg: #fff6e9; --splash-size: 9rem; --splash-in: 900ms; --splash-out: 240ms; }");

    // Geeky: el SVG del paquete, decorativo, con la montura en currentColor y los ids con prefijo
    const geeky = /<div class="splash-geeky" aria-hidden="true">([\s\S]*?)<\/div>/.exec(html)?.[1] ?? "";
    expect(geeky.startsWith('<svg xmlns="http://www.w3.org/2000/svg" viewBox="-32 -32 64 64"')).toBe(true);
    expect(geeky).toContain('aria-hidden="true"');
    expect(geeky).toContain("currentColor");
    expect(geeky).not.toMatch(/#34314f/i);
    const ids = [...geeky.matchAll(/\bid="([^"]*)"/g)].map((m) => m[1] ?? "");
    expect(ids.length).toBeGreaterThan(0);
    for (const id of ids) expect(id.startsWith("gk-splash-")).toBe(true);
    for (const ref of [...geeky.matchAll(/url\(#([^)]*)\)/g)].map((m) => m[1] ?? "")) expect(ref.startsWith("gk-splash-")).toBe(true);

    // logo: en línea, con rol y nombre; nunca <img>
    const logo = /<div class="splash-logo">([\s\S]*?)<\/div>/.exec(html)?.[1] ?? "";
    expect(logo.startsWith("<svg ")).toBe(true);
    expect(logo).toContain('role="img" aria-label="GuateGeeks"');
    expect(logo).toContain('viewBox="0 0 193.48 39.77"');
    expect(html).not.toContain("<?xml");
    expect(html).not.toMatch(/<img\b/);
    expect(html.match(/<svg[\s>]/g)).toHaveLength(2);

    // el splash no es aria-hidden entero (el logo y el aviso se leen); .splash-geeky sí
    expect(html).toContain('<div id="splash">');
    expect(html).toContain('<div class="splash-geeky" aria-hidden="true">');
    expect(html.match(/aria-hidden="true"/g)).toHaveLength(2); // el contenedor de Geeky y su <svg>

    // lo que Vite necesita sigue ahí
    expect(html).toContain('<div id="root"></div>');
    expect(html).toContain('<script type="module" src="/src/main.tsx"></script>');
  });

  it("el plugin es de orden pre", () => {
    expect(hook().order).toBe("pre");
    expect(geekySplash().name).toBe("geek-slides:geeky-splash");
  });

  it("el splash está acotado: seis respiraciones, sin bucles infinitos, y quieto con movimiento reducido", () => {
    expect(INDEX).not.toMatch(/infinite/);
    expect(INDEX).toMatch(/splash-breathe 2\.4s cubic-bezier\(0\.4, 0, 0\.2, 1\) var\(--splash-in\) 6;/);
    expect(INDEX).toContain("@media (prefers-reduced-motion: reduce) { #splash .splash-geeky { animation: none; } #splash[data-leaving] { transition: none; } }");
    expect(INDEX).toContain("z-index: 2147483000");
    // el fondo del escenario solo mientras el splash existe: después lo pone theme.css según la ruta (claro en las herramientas)
    expect(INDEX).toContain("html, body { margin: 0; }");
    expect(INDEX).toContain("html:has(#splash) { background: var(--splash-bg); }");
    expect(INDEX).not.toMatch(/html, body \{[^}]*background/);
  });

  it("sin JavaScript: el aviso de <noscript> no se pisa con «Esto está tardando…» y usa la letra de la marca", () => {
    // en <head>, un <noscript> con un <style> que esconde el aviso de los 12 s (con JS bloqueado nunca ayuda recargar)
    const head = INDEX.slice(0, INDEX.indexOf("</head>"));
    expect(head).toMatch(/<noscript><style>#splash-help \{ display: none; \}<\/style><\/noscript>/);
    const noscript = /<noscript><p id="splash-nojs">([^<]*)<\/p><\/noscript>/.exec(INDEX);
    expect(noscript?.[1]).toBe("Geek Slides necesita JavaScript para funcionar.");
    // la regla vive en el <style> del splash: Atkinson (la hoja del build se enlaza en <head> y carga sin JS), con respaldo
    const rule = /#splash-nojs \{([^}]*)\}/.exec(head)?.[1] ?? "";
    expect(rule).toContain('"Atkinson Hyperlegible Next Variable", ui-sans-serif, system-ui, sans-serif');
    expect(rule).toContain("color: var(--splash-fg)");
    expect(rule).toContain("z-index: 2147483001");
    // el aviso de los 12 s usa la misma letra
    expect(/#splash-help \{([^}]*)\}/.exec(head)?.[1]).toContain('"Atkinson Hyperlegible Next Variable", ui-sans-serif, system-ui, sans-serif');
    // ningún color suelto en el marcado: todo sale de los tokens del splash
    expect(INDEX.slice(INDEX.indexOf("<body>"))).not.toMatch(/#[0-9a-f]{3,8}\b|style="/i);
  });
});
