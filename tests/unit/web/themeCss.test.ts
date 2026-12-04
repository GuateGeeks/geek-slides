import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

/*
 * Mecánica de Tailwind 4 de la que depende el tema (spec 17, riesgo 6) y forma de `src/styles/theme.css`.
 * Se compila con el mismo motor que usa el plugin de Vite; no hace falta build ni navegador.
 */
const require = createRequire(resolve("package.json"));
const { compile } = await import(require.resolve("@tailwindcss/node"));

type Harness = { css: string; rule: (selector: RegExp) => string };

async function build(source: string, candidates: string[]): Promise<Harness> {
  const compiler = await compile(`@import "tailwindcss";\n${source}`, { base: resolve("src/styles"), onDependency() {} });
  const css: string = compiler.build(candidates);
  // selector exacto: `.shadow-key` no casa con `.shadow-key-sm`
  const rule = (selector: RegExp) => css.match(new RegExp(selector.source + "\\s*\\{[^}]*\\}"))?.[0] ?? "";
  return { css, rule };
}

/** Contenido del primer bloque `{ … }` que sigue a `header`, con llaves anidadas. */
function block(source: string, header: RegExp): string {
  const found = header.exec(source);
  if (!found) return "";
  const open = source.indexOf("{", found.index + found[0].length - 1);
  let depth = 0;
  for (let i = open; i < source.length; i++) {
    if (source[i] === "{") depth++;
    else if (source[i] === "}" && --depth === 0) return source.slice(open + 1, i);
  }
  return "";
}

/** Todos los bloques cuyo encabezado casa con `header` (global), quitados del texto. */
function without(source: string, header: RegExp): string {
  let out = source;
  for (;;) {
    const found = header.exec(out);
    if (!found) return out;
    const open = out.indexOf("{", found.index);
    let depth = 0;
    let end = out.length;
    for (let i = open; i < out.length; i++) {
      if (out[i] === "{") depth++;
      else if (out[i] === "}" && --depth === 0) {
        end = i + 1;
        break;
      }
    }
    out = out.slice(0, found.index) + out.slice(end);
  }
}

const declarations = (body: string, prefix: string): Record<string, string> =>
  Object.fromEntries([...body.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)].filter((m) => m[1]!.startsWith(prefix)).map((m) => [m[1]!, m[2]!.trim()]));

/** Las cuatro comprobaciones de mecánica: valen igual para la sonda y para el tema real. */
function mechanics(get: () => Harness, keyframes: readonly string[]) {
  it("las sombras compuestas se resuelven en el elemento (@theme inline)", () => {
    const { rule } = get();
    expect(rule(/\.shadow-key/)).toContain("0 var(--drop) 0 var(--color-edge)");
    // color envuelto por Tailwind; no existe forma de declararlo que lo evite
    expect(rule(/\.shadow-sticker/)).toMatch(/2px 5px 0 2px var\(--tw-shadow-color, var\(--color-edge\)\)/);
  });
  it("focus-ring es un contorno real y admite variantes", () => {
    const { css, rule } = get();
    expect(rule(/\.focus-visible\\:focus-ring:focus-visible/)).toMatch(/outline: 3px solid var\(--color-focus\);\s*outline-offset: 3px/);
    expect(css).toContain(".has-\\[\\:focus-visible\\]\\:focus-ring:has(");
  });
  it("las utilidades con variable generan lo esperado", () => {
    const { css, rule } = get();
    expect(rule(/\.duration-\\\(--duration-slow\\\)/)).toContain("transition-duration: var(--duration-slow)");
    expect(rule(/\.border-\\\(length\\:--stroke\\\)/)).toContain("border-width: var(--stroke)");
    expect(rule(/\.size-\\\(--geeky-lg\\\)/)).toMatch(/width: var\(--geeky-lg\);\s*height: var\(--geeky-lg\)/);
    expect(css).toContain("animation-delay: calc(min(var(--i, 0), 4) * var(--stagger))");
  });
  it("keyframes y @starting-style existen", () => {
    const { css } = get();
    for (const name of keyframes) expect(css).toContain(`@keyframes ${name}`);
    // `!important`: las barras llevan el ancho en línea, y un `width: 0` normal pierde contra el atributo `style`
    // (también dentro de @starting-style), así que nunca crecerían. Tailwind tiene que conservarlo al compilar.
    expect(css).toMatch(/prefers-reduced-motion: no-preference[^}]*\{[^}]*@starting-style\s*\{\s*\[data-bar\]\s*\{\s*width: 0 !important/);
  });
}

// ——— (a) Sonda: CSS mínimo escrito aquí. Pasa con cualquier tema; si deja de pasar, la mecánica cambió. ———
const PROBE = `
@theme {
  --color-edge: #1f0d2e;
  --color-focus: #5b21d6;
  --ease-enter: cubic-bezier(0, 0, 0, 1);
  --radius-key: 1rem;
  --animate-rise: rise var(--duration-base) var(--ease-enter) both;
  @keyframes rise { from { opacity: 0; translate: 0 10px; } }
}
@theme inline {
  --shadow-key: 0 var(--drop) 0 var(--color-edge);
  --shadow-sticker: 0 0 0 2px var(--color-edge), 2px 5px 0 2px var(--color-edge);
}
:root { --drop: 0.375rem; --duration-base: 240ms; --duration-slow: 420ms; --stagger: 100ms; --stroke: 0.1875rem; --geeky-lg: 9rem; }
@utility focus-ring { outline: 3px solid var(--color-focus); outline-offset: 3px; }
@utility stagger { animation-delay: calc(min(var(--i, 0), 4) * var(--stagger)); }
@custom-variant dark-ctx (&:where(.theme-dark, .theme-dark *));
@media (prefers-reduced-motion: no-preference) { [data-bar] { @starting-style { width: 0 !important; } } }
`;

describe("mecánica de Tailwind 4", async () => {
  const probe = await build(PROBE, [
    "shadow-key", "shadow-sticker", "focus-visible:focus-ring", "has-[:focus-visible]:focus-ring",
    "duration-(--duration-slow)", "border-(length:--stroke)", "size-(--geeky-lg)", "rounded-key", "ease-enter",
    "motion-safe:animate-rise", "motion-safe:stagger", "dark-ctx:shadow-key",
  ]);
  mechanics(() => probe, ["rise"]);

  it("la variante dark-ctx sigue compilando", () => {
    expect(probe.css).toContain(".dark-ctx\\:shadow-key:where(.theme-dark, .theme-dark *)");
  });
});

// ——— (b) Tema real ———
const COLOR_NAMES = [
  "ink", "canvas", "surface", "surface-2", "well", "edge", "line", "line-strong", "fg", "muted", "inverse", "on-inverse",
  "primary", "on-primary", "primary-fg", "secondary", "on-secondary", "secondary-fg", "accent", "on-accent", "accent-fg",
  "danger", "on-danger", "danger-fg", "success", "on-success", "success-fg", "warning", "on-warning", "warning-fg",
  "sky", "on-sky", "pink", "on-pink", "focus", "geeky",
  "chart-1", "chart-2", "chart-3", "chart-4", "chart-5", "chart-6", "chart-7", "chart-8",
] as const;

describe("src/styles/theme.css", async () => {
  const theme = readFileSync("src/styles/theme.css", "utf8");
  const real = await build(theme, [
    "shadow-key", "shadow-key-sm", "shadow-sticker", "focus-visible:focus-ring", "has-[:focus-visible]:focus-ring",
    "duration-(--duration-slow)", "border-(length:--stroke)", "size-(--geeky-lg)", "rounded-key", "rounded-card", "rounded-sticker", "ease-enter", "ease-spring",
    "motion-safe:animate-rise", "motion-safe:animate-drop-in", "motion-safe:animate-stamp", "motion-safe:animate-tick", "motion-safe:animate-pop", "motion-safe:animate-fuse",
    "motion-safe:stagger", "numerals", "bg-canvas", "bg-well", "text-on-primary", "border-line-strong", "text-geeky", "bg-chart-8", "dark-ctx:text-fg",
    // añadidos a la lista del plan: lo demás que «Produce» nombra
    "motion-safe:animate-word-in", "ease-standard", "ease-responsive", "ease-exit", "font-display", "font-sans", "outline-focus", "fill-chart-1", "stroke-edge",
    ...COLOR_NAMES.map((name) => `bg-${name}`),
  ]);
  const { css, rule } = real;
  const light = block(theme, /@theme\s*\{/);
  const dark = block(theme, /(?:^|\n)\.theme-dark\s*\{/);
  const root = block(theme, /(?:^|\n):root\s*\{/);

  mechanics(() => real, ["rise", "drop-in", "stamp", "tick", "pop", "word-in", "fuse"]);

  it("valores de :root, proyector e interruptor", () => {
    for (const d of ["--duration-instant: 100ms", "--duration-fast: 150ms", "--duration-base: 240ms", "--duration-slow: 420ms", "--duration-epic: 900ms", "--stagger: 100ms",
      "--stroke: 0.1875rem", "--stroke-quiet: 0.125rem", "--drop: 0.375rem", "--drop-sm: 0.25rem",
      "--geeky-sm: 4.5rem", "--geeky-md: 6rem", "--geeky-lg: 9rem", "--geeky-xl: 11rem", "--geeky-stage: 16rem", "--geeky-mark: 1.5rem",
      "--reaction-lane: clamp(4.5rem, 6vw, 7.5rem)"]) expect(theme).toContain(d);
    const projector = Object.fromEntries([...(theme.match(/\.projector-root\s*\{([^}]*)\}/)?.[1] ?? "").matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)].map((m) => [m[1], m[2]!.trim()]));
    // mapa propiedad → valor: no depende del orden ni del formato
    expect(projector).toMatchObject({ "--stroke": "0.3125rem", "--stroke-quiet": "0.1875rem", "--drop": "0.75rem", "--drop-sm": "0.5rem", "--radius-key": "1.625rem", "--radius-card": "2.5rem" });
    expect(theme).toMatch(/:root,\s*\.theme-dark\s*\{[^}]*--pattern-pegboard:/);
    expect(theme).toMatch(/animation-delay: 0s !important;[\s\S]*transition-delay: 0s !important/);
    expect(theme).toMatch(/--animate-pop: pop 1s var\(--ease-responsive\) 10/);
  });

  it("todo color del tema claro se redefine en el escenario", () => {
    const lightNames = Object.keys(declarations(light, "--color-")).sort();
    const darkNames = Object.keys(declarations(dark, "--color-")).sort();
    expect(lightNames).toEqual(COLOR_NAMES.map((name) => `--color-${name}`).sort());
    expect(darkNames).toEqual(lightNames);
  });

  it("lo que lee el plugin del splash existe con su formato", () => {
    const stage = declarations(dark, "--color-");
    expect(stage).toMatchObject({ "--color-canvas": "#1f0d2e", "--color-geeky": "#b79cff", "--color-fg": "#fff6e9" });
    for (const value of Object.values(stage)) expect(value).toMatch(/^#[0-9a-f]{6}$/);
    const vars = declarations(root, "--");
    expect(vars).toMatchObject({ "--geeky-lg": "9rem", "--duration-epic": "900ms", "--duration-base": "240ms" });
    for (const name of ["--duration-instant", "--duration-fast", "--duration-base", "--duration-slow", "--duration-epic"]) expect(vars[name]).toMatch(/^\d+(\.\d+)?m?s$/);
    // Un lector ingenuo (primer `.theme-dark {` y primer `:root {` sin llaves anidadas) lee lo mismo.
    expect(theme.match(/\.theme-dark\s*\{([^}]*)\}/)?.[1]).toBe(dark);
    expect(theme.match(/:root\s*\{([^}]*)\}/)?.[1]).toBe(root);
    expect(theme.match(/(?:^|\n)\.theme-dark\s*\{/g)).toHaveLength(1);
    expect(theme.match(/(?:^|\n):root\s*\{/g)).toHaveLength(1);
  });

  it("clases de Geeky y del tablero", () => {
    for (const c of [".geeky-stage", ".geeky-still", ".geeky-live", ".geeky[data-live] .geeky-still", ".geeky-balloon-slot", ".geeky-balloon--end", ".geeky-balloon--below", ".geeky-balloon--above", ".board--top", ".board--edges", ".board--left"]) expect(theme).toContain(c);
    expect(theme).toMatch(/\.geeky\s*\{[^}]*display: inline-flex/);
    expect(theme).toMatch(/\.board\s*\{[^}]*isolation: isolate/);
    expect(theme).toMatch(/\.geeky-balloon\s*\{[^}]*overflow-wrap: anywhere/); // Review Focus 2
  });

  // ——— Lo que sigue no está en la lista del plan: fija el resto de «Produce» y las reglas de la spec 7 y 8. ———

  it("cada color es una utilidad y lee su variable", () => {
    for (const name of COLOR_NAMES) expect(rule(new RegExp(`\\.bg-${name}`))).toContain(`background-color: var(--color-${name})`);
    expect(rule(/\.text-on-primary/)).toContain("color: var(--color-on-primary)");
    expect(rule(/\.border-line-strong/)).toContain("border-color: var(--color-line-strong)");
    expect(rule(/\.text-geeky/)).toContain("color: var(--color-geeky)");
    expect(rule(/\.outline-focus/)).toContain("outline-color: var(--color-focus)");
    expect(rule(/\.fill-chart-1/)).toContain("fill: var(--color-chart-1)");
    expect(rule(/\.stroke-edge/)).toContain("stroke: var(--color-edge)");
    expect(css).toContain(".dark-ctx\\:text-fg:where(.theme-dark, .theme-dark *)");
  });

  it("radios, curvas, fuentes y numerales", () => {
    expect(declarations(light, "--radius-")).toEqual({ "--radius-key": "1rem", "--radius-card": "1.375rem", "--radius-sticker": "0.8125rem" });
    expect(declarations(light, "--ease-")).toEqual({
      "--ease-standard": "cubic-bezier(0.4, 0, 0.2, 1)", "--ease-responsive": "cubic-bezier(0.2, 0, 0, 1)", "--ease-enter": "cubic-bezier(0, 0, 0, 1)",
      "--ease-exit": "cubic-bezier(0.3, 0, 1, 1)", "--ease-spring": "cubic-bezier(0.34, 1.56, 0.64, 1)",
    });
    expect(declarations(light, "--font-")).toEqual({
      "--font-display": '"Bricolage Grotesque Variable", ui-sans-serif, system-ui, sans-serif',
      "--font-sans": '"Atkinson Hyperlegible Next Variable", ui-sans-serif, system-ui, sans-serif',
    });
    for (const name of ["key", "card", "sticker"]) expect(rule(new RegExp(`\\.rounded-${name}`))).toContain(`border-radius: var(--radius-${name})`);
    for (const name of ["standard", "responsive", "enter", "exit", "spring"]) expect(rule(new RegExp(`\\.ease-${name}`))).toContain(`transition-timing-function: var(--ease-${name})`);
    expect(rule(/\.shadow-key-sm/)).toContain("0 var(--drop-sm) 0 var(--color-edge)");
    const numerals = rule(/\.numerals/);
    expect(numerals).toContain("font-family: var(--font-display)");
    expect(numerals).toContain("font-variant-numeric: tabular-nums");
    expect(numerals).toContain("font-stretch: 88%");
    const all = declarations(root, "--");
    expect(all["--font-emoji"]).toBe('"Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif');
    expect(all["--pattern-stripes"]).toBe("repeating-linear-gradient(-45deg, transparent 0 10px, rgb(14 5 23 / 0.1) 10px 20px)");
    expect(theme).toContain("--pattern-pegboard: radial-gradient(circle at center, var(--color-line) 1.3px, transparent 1.9px);");
  });

  it("animaciones con nombre: duración y curva de la tabla 8.2", () => {
    expect(declarations(light, "--animate-")).toEqual({
      "--animate-rise": "rise var(--duration-base) var(--ease-enter) both",
      "--animate-drop-in": "drop-in var(--duration-base) var(--ease-spring) both",
      "--animate-stamp": "stamp var(--duration-slow) var(--ease-enter) both",
      "--animate-tick": "tick var(--duration-fast) var(--ease-enter) both",
      "--animate-pop": "pop 1s var(--ease-responsive) 10",
      "--animate-word-in": "word-in var(--duration-slow) var(--ease-enter) both",
      "--animate-fuse": "fuse 1s linear both",
    });
    expect(theme).toMatch(/@keyframes fuse\s*\{\s*to\s*\{\s*transform: scaleX\(0\);\s*\}\s*\}/);
    for (const name of ["rise", "drop-in", "stamp", "tick", "pop", "word-in", "fuse"]) {
      expect(css).toMatch(new RegExp(`\\.motion-safe\\\\:animate-${name}\\s*\\{\\s*animation: var\\(--animate-${name}\\)`));
    }
    // toda utilidad de animación del tema sale dentro de la consulta de movimiento
    expect(css).toMatch(/@media \(prefers-reduced-motion: no-preference\)\s*\{\s*\.motion-safe\\:animate-/);
    expect(css).toMatch(/\.motion-safe\\:stagger\s*\{\s*animation-delay: calc\(min\(var\(--i, 0\), 4\) \* var\(--stagger\)\)/);
    // el atajo `animation` pone el retraso a cero: el escalonado tiene que salir después de toda utilidad de animación
    const lastAnimation = Math.max(...["rise", "drop-in", "stamp", "tick", "pop", "word-in", "fuse"].map((name) => css.indexOf(`.motion-safe\\:animate-${name} {`)));
    expect(lastAnimation).toBeGreaterThan(0);
    expect(css.indexOf(".motion-safe\\:stagger {")).toBeGreaterThan(lastAnimation);
  });

  it("una animación arrastra las variables que cita aunque nadie más las use", async () => {
    const alone = await build(theme, ["motion-safe:animate-drop-in"]);
    expect(alone.css).toMatch(/--animate-drop-in: drop-in var\(--duration-base\) var\(--ease-spring\) both/);
    expect(alone.css).toMatch(/--ease-spring: cubic-bezier\(0\.34, 1\.56, 0\.64, 1\)/);
    expect(alone.css).toContain("--duration-base: 240ms");
    expect(alone.css).toContain("@keyframes drop-in");
  });

  it("la paleta de gráficas llega al CSS: Tailwind emite las variables que el código cita enteras", async () => {
    // Tailwind solo emite las variables del tema que alguien usa. El escáner real (el del plugin de Vite) tiene que
    // encontrar las ocho en palette.ts; si se generaran con una plantilla, las series saldrían sin color.
    const { Scanner } = createRequire(require.resolve("@tailwindcss/node"))("@tailwindcss/oxide");
    const found: string[] = new Scanner({}).scanFiles([{ content: readFileSync("src/interactions/charts/palette.ts", "utf8"), extension: "ts" }]);
    const emitted = block((await build(theme, found)).css, /@layer theme\s*\{\s*:root, :host\s*\{/);
    for (let n = 1; n <= 8; n++) expect(emitted).toContain(`--color-chart-${n}: ${declarations(light, "--color-")[`--color-chart-${n}`]};`);
    expect(emitted).toContain("--color-line-strong:");
    // y sin que nadie la cite, una variable del tema no sale: por eso la prueba de arriba no es trivial
    expect(emitted).not.toContain("--color-pink:");
  });

  it("solo las duraciones con nombre, ningún bucle infinito y nada difuso", () => {
    // cada `…ms` del tema es un token de 8.1 o el 0.001ms del interruptor de movimiento reducido
    const loose = [...theme.matchAll(/([\w-]+)\s*:[^;{}]*?\b\d+(?:\.\d+)?ms\b[^;{}]*;/g)]
      .filter((m) => !/^--(?:duration-(?:instant|fast|base|slow|epic)|stagger)$/.test(m[1]!) && !m[0].includes("0.001ms"));
    expect(loose.map((m) => m[0])).toEqual([]);
    // los únicos segundos sueltos son el periodo del reloj (pop, mecha) y los `0s` del interruptor
    const seconds = [...theme.matchAll(/([\w-]+)\s*:[^;{}]*?(?<![\w.])\d+(?:\.\d+)?s\b[^;{}]*;/g)].map((m) => m[1]);
    expect(seconds.sort()).toEqual(["--animate-fuse", "--animate-pop", "animation-delay", "transition-delay"]);
    expect(theme).not.toMatch(/\binfinite\b/);
    expect(theme).not.toMatch(/\b(?:filter|backdrop-filter|will-change)\s*:|blur\(/);
    // ninguna sombra difusa: toda `box-shadow` / `--shadow-*` lleva desenfoque 0
    for (const m of theme.matchAll(/(?:box-shadow|--shadow-[\w-]+)\s*:\s*([^;]+);/g)) {
      for (const layer of m[1]!.split(/,(?![^(]*\))/)) expect(layer.trim()).toMatch(/^\S+ \S+ 0(?: \S+)? var\(--color-edge\)$/);
    }
  });

  it("transiciones y animaciones del tema solo con movimiento permitido", () => {
    const outside = without(without(theme, /@media \(prefers-reduced-motion: no-preference\)\s*\{/), /@theme\s*\{/);
    expect(outside).not.toMatch(/(?<![\w-])(?:transition|animation)(?:-property|-name)?\s*:/);
    const safe = block(theme, /@layer components[\s\S]*?@media \(prefers-reduced-motion: no-preference\)\s*\{/);
    expect(safe).toMatch(/\.geeky-balloon\s*\{[^}]*transition:[^;]*var\(--duration-fast\) var\(--ease-exit\)/);
    expect(safe).toMatch(/\.geeky-balloon\[data-visible="true"\]\s*\{[^}]*transition:[^;]*var\(--duration-base\) var\(--ease-enter\)/);
    // también entra así la primera vez que se pinta (sin anidar: no depende del anidamiento nativo de CSS)
    expect(safe).toMatch(/@starting-style\s*\{\s*\.geeky-balloon\[data-visible="true"\]\s*\{\s*opacity: 0;\s*translate: 0 4px;/);
  });

  it("globo: en flujo, sin salto y legible", () => {
    const balloon = theme.match(/\n\s*\.geeky-balloon\s*\{([^}]*)\}/)?.[1] ?? "";
    for (const d of ["background-color: var(--color-inverse)", "color: var(--color-on-inverse)", "border-radius: 1.125rem", "font-weight: 600", "line-height: 1.3",
      "max-inline-size: 26ch", "overflow-wrap: anywhere", "opacity: 0", "translate: 0 4px", "position: relative"]) expect(balloon).toContain(d);
    expect(theme).toMatch(/\.geeky-balloon\[data-visible="true"\]\s*\{[^}]*opacity: 1;[^}]*translate: 0 0/);
    expect(theme).toMatch(/\.geeky-balloon::before\s*\{[^}]*rotate: 45deg/);
    const slot = theme.match(/\n\s*\.geeky-balloon-slot\s*\{([^}]*)\}/)?.[1] ?? "";
    expect(slot).toMatch(/flex: 1;/);
    expect(slot).toContain("min-inline-size: 0");
    // reservas de 9.6: tres líneas con el globo arriba o abajo, cuatro en las filas sm y md
    expect(theme).toMatch(/\.geeky:has\(\.geeky-balloon--below\) \.geeky-balloon-slot,\s*\.geeky:has\(\.geeky-balloon--above\) \.geeky-balloon-slot\s*\{[^}]*min-block-size: calc\(3 \* 1\.3em \+ 1\.25rem\)/);
    expect(theme).toMatch(/\.geeky\[data-size="sm"\] \.geeky-balloon-slot,\s*\.geeky\[data-size="md"\] \.geeky-balloon-slot\s*\{[^}]*min-block-size: calc\(4 \* 1\.3em \+ 1\.25rem\)/);
    // nunca fuera de flujo: no puede tapar un control
    expect(balloon).not.toMatch(/position: (?:absolute|fixed)/);
  });

  it("envoltorio de Geeky exactamente como 9.4", () => {
    const body = (selector: string) => theme.match(new RegExp(`\\n\\s*${selector.replace(/[.[\]()*+?]/g, "\\$&")}\\s*\\{([^}]*)\\}`))?.[1]?.replace(/\s+/g, " ").trim();
    expect(body(".geeky")).toBe("display: inline-flex; align-items: center; gap: 0.75rem; vertical-align: middle;");
    expect(body(".geeky-stage")).toBe("position: relative; display: block; flex: none;");
    expect(theme).toMatch(/\.geeky-still,\s*\.geeky-live\s*\{\s*position: absolute;\s*inset: 0;\s*display: block;\s*\}/);
    expect(body(".geeky[data-live] .geeky-still")).toBe("visibility: hidden;");
    expect(body(".geeky:has(.geeky-balloon--below)")).toBe("flex-direction: column;");
    expect(body(".geeky:has(.geeky-balloon--above)")).toBe("flex-direction: column-reverse;");
  });

  it("tablero: puntos bajo el contenido, sin capturar toques y siempre enmascarados", () => {
    const board = theme.match(/\n\s*\.board\s*\{([^}]*)\}/)?.[1] ?? "";
    expect(board).toContain("background-color: var(--color-canvas)");
    const dots = theme.match(/\n\s*\.board::before\s*\{([^}]*)\}/)?.[1] ?? "";
    for (const d of ["background-image: var(--pattern-pegboard)", "background-size: 22px 22px", "pointer-events: none", "z-index: -1", "mask-image: var(--board-mask"]) expect(dots).toContain(d);
    for (const name of ["top", "edges", "left"]) expect(theme).toMatch(new RegExp(`\\.board--${name}\\s*\\{[^}]*--board-mask:`));
    // proyector: 2.2px / 3px en rejilla de 44 px, resuelto en el propio seudoelemento
    expect(theme).toMatch(/\.projector-root\.board::before,\s*\.projector-root \.board::before\s*\{[^}]*radial-gradient\(circle at center, var\(--color-line\) 2\.2px, transparent 3px\);[^}]*background-size: 44px 44px/);
  });

  it("proyector: globo a clamp, 24ch solo en la sala y el ancho del hueco en el margen", () => {
    expect(theme).toMatch(/\.projector-root \.geeky-balloon\s*\{[^}]*font-size: clamp\(1\.5rem, 2\.1vw, 2\.75rem\)/);
    expect(theme).toMatch(/\.projector-root \.geeky-balloon--end\s*\{[^}]*max-inline-size: 24ch/);
    expect(theme).toMatch(/\.projector-root \.geeky-balloon--above\s*\{[^}]*max-inline-size: 100%/);
    expect(theme.match(/max-inline-size: 24ch/g)).toHaveLength(1);
  });

  it("barras: el ancho de partida es 0 !important y solo con movimiento permitido", () => {
    const safe = block(theme, /\n@media \(prefers-reduced-motion: no-preference\)\s*\{\s*\[data-bar\]/);
    expect(safe).toMatch(/@starting-style\s*\{\s*width: 0 !important;\s*\}/);
    // fuera de la consulta de movimiento no hay ningún ancho de partida
    const code = theme.replace(/\/\*[\s\S]*?\*\//g, "");
    expect(without(code, /@media \(prefers-reduced-motion: no-preference\)\s*\{/)).not.toContain("@starting-style");
  });

  it("fondo de la página: claro en las herramientas, el del escenario en /join y /s/*, sin colores sueltos", () => {
    const base = block(theme, /@layer base\s*\{/);
    expect(base).toMatch(/(?:^|\n)\s*html\s*\{\s*background-color: var\(--color-canvas\);\s*\}/);
    // la raíz de Layout es hija directa de #root; una isla theme-dark dentro de una herramienta no cuenta
    expect(base).toMatch(/html:has\(> body > #root > \.theme-dark\),\s*html:has\(\.projector-root\)\s*\{\s*background-color: var\(--color-ink\);\s*\}/);
    // la tinta es el lienzo del escenario: así el fondo de la raíz coincide con el de la página oscura
    expect(declarations(light, "--color-")["--color-ink"]).toBe(declarations(dark, "--color-")["--color-canvas"]);
    expect(base).not.toMatch(/#[0-9a-f]{3,8}\b/i);
  });

  it("confeti del proyector: piezas más grandes para leerse desde el fondo de la sala", () => {
    const projector = theme.match(/\.projector-root\s*\{([^}]*)\}/)?.[1] ?? "";
    const scale = Number(projector.match(/--confetti-scale:\s*([\d.]+);/)?.[1]);
    // 1.8 aún se veía escaso desde el fondo (V-proyector-10): 2.6, es decir, piezas de 26 a 68 px.
    expect(scale).toBeGreaterThanOrEqual(2.4);
    expect(scale).toBeLessThanOrEqual(2.8);
    // fuera del proyector no se fija: el teléfono usa el respaldo 1 de Confetti
    expect(theme.match(/--confetti-scale:/g)).toHaveLength(1);
  });

  it("interruptor de movimiento reducido completo", () => {
    const reduce = block(theme, /@media \(prefers-reduced-motion: reduce\)\s*\{/);
    for (const d of ["animation-duration: 0.001ms !important", "animation-delay: 0s !important", "animation-iteration-count: 1 !important",
      "transition-duration: 0.001ms !important", "transition-delay: 0s !important", "scroll-behavior: auto !important"]) expect(reduce).toContain(d);
    expect(reduce).toMatch(/\*,\s*\*::before,\s*\*::after\s*\{/);
  });

  it("index.css carga Bricolage con eje de ancho y no declara colores", () => {
    const index = readFileSync("src/styles/index.css", "utf8");
    expect(index).toContain('@import "@fontsource-variable/bricolage-grotesque/wdth.css";');
    expect(index).not.toContain('@import "@fontsource-variable/bricolage-grotesque";');
    expect(index).toContain('@import "@fontsource-variable/atkinson-hyperlegible-next";');
    expect(index).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    const font = readFileSync(require.resolve("@fontsource-variable/bricolage-grotesque/wdth.css"), "utf8");
    expect(font).toContain("font-family: 'Bricolage Grotesque Variable'");
    expect(font).toContain("font-stretch: 75% 100%");
  });
});
