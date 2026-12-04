// src/build/geekySplash.ts — plugin de Vite del splash previo a JavaScript (spec 9.2).
// Vive bajo `src` para que lo cubra el typecheck; el código de la app no lo importa (solo `vite.config.ts`).
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import type { Plugin } from "vite";
import { prepareLogoSvg } from "../components/brand/prepareLogoSvg.ts";
import { prepareGeekySvg } from "../components/geeky/prepareGeekySvg.ts";

export type SplashTokens = Record<
  "--splash-bg" | "--splash-frame" | "--splash-fg" | "--splash-size" | "--splash-in" | "--splash-out",
  string
>;

/** Los tres huecos de `index.html` que rellena el plugin. */
const MARKERS = { geeky: "<!--geeky:splash-->", logo: "<!--brand:logo-->", tokens: "/*geeky:tokens*/" } as const;

const COLOR = { test: /^#[0-9a-f]{6}$/i, says: "no es un color #rrggbb" };
const DURATION = { test: /^\d+(\.\d+)?m?s$/, says: "no es una duración en ms o s" };
const LENGTH = { test: /^\d+(\.\d+)?(rem|em|px)$/, says: "no es una longitud en rem, em o px" };

/**
 * De dónde sale cada variable del splash. El splash es oscuro en todas las rutas, así que los colores se
 * leen del bloque `.theme-dark` (nunca de `@theme`, que lleva los de la herramienta clara); medidas y
 * tiempos, de `:root`.
 */
const SOURCES: ReadonlyArray<{
  out: keyof SplashTokens;
  token: string;
  block: ".theme-dark" | ":root";
  format: { test: RegExp; says: string };
}> = [
  { out: "--splash-bg", token: "--color-canvas", block: ".theme-dark", format: COLOR },
  { out: "--splash-frame", token: "--color-geeky", block: ".theme-dark", format: COLOR },
  { out: "--splash-fg", token: "--color-fg", block: ".theme-dark", format: COLOR },
  { out: "--splash-size", token: "--geeky-lg", block: ":root", format: LENGTH },
  { out: "--splash-in", token: "--duration-epic", block: ":root", format: DURATION },
  { out: "--splash-out", token: "--duration-base", block: ":root", format: DURATION },
];

/** Reglas del nivel superior de una hoja de estilos (sin comentarios); lo anidado queda dentro de `body`. */
function topLevelRules(css: string): { prelude: string; body: string }[] {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const rules: { prelude: string; body: string }[] = [];
  let depth = 0;
  let start = 0;
  let open = -1;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (ch === '"' || ch === "'") {
      // una cadena puede llevar llaves o punto y coma: se salta entera
      const close = text.indexOf(ch, i + 1);
      if (close === -1) break;
      i = close;
    } else if (ch === "{") {
      if (depth === 0) open = i;
      depth += 1;
    } else if (ch === "}" && depth > 0) {
      depth -= 1;
      if (depth === 0) {
        rules.push({ prelude: text.slice(start, open).trim(), body: text.slice(open + 1, i) });
        start = i + 1;
      }
    } else if (ch === ";" && depth === 0) {
      start = i + 1; // @import, @custom-variant…: sentencias sin bloque
    }
  }
  return rules;
}

/** Propiedades personalizadas declaradas en los bloques cuyo selector incluye `selector`; gana la última. */
function customProperties(rules: { prelude: string; body: string }[], selector: string): Map<string, string> {
  const found = new Map<string, string>();
  for (const { prelude, body } of rules) {
    if (!prelude.split(",").some((part) => part.trim() === selector)) continue;
    for (const match of body.matchAll(/(--[A-Za-z0-9_-]+)\s*:\s*([^;{}]*)/g)) {
      found.set(match[1] ?? "", (match[2] ?? "").trim());
    }
  }
  return found;
}

/**
 * Lee de `theme.css` los seis valores que el splash necesita antes de que exista ninguna hoja de estilos.
 * Lanza con el nombre del token si falta o si no cumple su formato: un valor raro acabaría, sin avisar,
 * dentro del `<style>` de `index.html`.
 */
export function readSplashTokens(themeCss: string): SplashTokens {
  const rules = topLevelRules(themeCss);
  const blocks = { ".theme-dark": customProperties(rules, ".theme-dark"), ":root": customProperties(rules, ":root") };
  const tokens = {} as SplashTokens;
  for (const { out, token, block, format } of SOURCES) {
    const value = blocks[block].get(token);
    if (value === undefined) throw new Error(`geekySplash: falta el token ${token} en el bloque ${block} de theme.css`);
    if (!format.test.test(value)) throw new Error(`geekySplash: el token ${token} («${value}») ${format.says}`);
    tokens[out] = value;
  }
  return tokens;
}

/**
 * Rellena los tres marcadores de `index.html`. Sustituye con funciones para que un `$` del SVG no se
 * interprete como patrón de reemplazo, y lanza si falta algún marcador (un `index.html` sin ellos saldría
 * con un splash vacío sin que nadie lo note).
 */
export function renderSplashHtml(
  html: string,
  parts: { geekySvg: string; logoSvg: string; tokens: SplashTokens },
): string {
  for (const marker of Object.values(MARKERS)) {
    if (!html.includes(marker)) throw new Error(`geekySplash: index.html perdió el marcador ${marker}`);
  }
  const declarations = SOURCES.map(({ out }) => `${out}: ${parts.tokens[out]};`).join(" ");
  return html
    .replaceAll(MARKERS.tokens, () => declarations)
    .replaceAll(MARKERS.geeky, () => parts.geekySvg)
    .replaceAll(MARKERS.logo, () => parts.logoSvg);
}

/**
 * Incrusta en `index.html` el Geeky estático del paquete, el logo y los tokens del escenario, para que la
 * primera pintura (antes de JavaScript) ya sea la de la app. Corre en `vite build` y en `vite dev`. Ningún
 * archivo de Geeky se copia al repo: se resuelve desde `node_modules` en cada transformación.
 */
export function geekySplash(): Plugin {
  let root = process.cwd();
  return {
    name: "geek-slides:geeky-splash",
    configResolved(config) {
      root = config.root;
    },
    transformIndexHtml: {
      order: "pre",
      handler(html) {
        const require = createRequire(join(root, "package.json"));
        const geekyRaw = readFileSync(require.resolve("@guategeeks/geeky/assets/static/Geeky.svg"), "utf8");
        const logoRaw = readFileSync(join(root, "src/assets/brand/guategeeks-logo.svg"), "utf8");
        const themeCss = readFileSync(join(root, "src/styles/theme.css"), "utf8");
        return renderSplashHtml(html, {
          geekySvg: prepareGeekySvg(geekyRaw, { idPrefix: "gk-splash-" }),
          logoSvg: prepareLogoSvg(logoRaw),
          tokens: readSplashTokens(themeCss),
        });
      },
    },
  };
}
