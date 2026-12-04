import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { BEFORE_COLOR, CATEGORICAL_PALETTE, NOW_COLOR, seriesColor, TEXT_ON_DARK_PALETTE, textColorOnDark } from "../../../src/interactions/charts/palette";
import { teamColor } from "../../../src/lib/teamColors";

/*
 * Valores y contraste del sistema «Tablero» (spec 7.1–7.4 y Anexo A), leídos del tema real, y barrido de `src/`
 * que impide que la migración a tokens quede a medias (spec 15.2 y 17, riesgo 10).
 */

// ——— Lectura del tema ———
const theme = readFileSync("src/styles/theme.css", "utf8");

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
const colors = (body: string): Record<string, string> =>
  Object.fromEntries([...body.matchAll(/--color-([\w-]+)\s*:\s*([^;]+);/g)].map((m) => [m[1]!, m[2]!.trim()]));

/** Herramienta clara: valores por defecto de `@theme`. Escenario: bloque `.theme-dark`. */
const tool = colors(block(theme, /@theme\s*\{/));
const stage = colors(block(theme, /(?:^|\n)\.theme-dark\s*\{/));

// ——— Tablas 7.1 y 7.3, transcritas ———
const INK = "#1f0d2e";
const STAGE: Record<string, string> = {
  ink: INK, canvas: "#1f0d2e", surface: "#2f1a45", "surface-2": "#40265c", well: "#0e0517", edge: "#0e0517",
  line: "#5b3d7d", "line-strong": "#9273b8", fg: "#fff6e9", muted: "#c9b6dc", inverse: "#fff6e9", "on-inverse": INK,
  primary: "#ff7a4d", "on-primary": INK, "primary-fg": "#ff7a4d",
  secondary: "#b79cff", "on-secondary": INK, "secondary-fg": "#b79cff",
  accent: "#ffd23f", "on-accent": INK, "accent-fg": "#ffd23f",
  danger: "#ff5d6c", "on-danger": INK, "danger-fg": "#ff8590",
  success: "#4be3ae", "on-success": INK, "success-fg": "#4be3ae",
  warning: "#ffb02e", "on-warning": INK, "warning-fg": "#ffb02e",
  sky: "#3fd0ff", "on-sky": INK, pink: "#ff8fc0", "on-pink": INK,
  focus: "#ffffff", geeky: "#b79cff",
  "chart-1": "#ff7a4d", "chart-2": "#3fd0ff", "chart-3": "#ffd23f", "chart-4": "#b79cff",
  "chart-5": "#b6e63a", "chart-6": "#ff8fc0", "chart-7": "#7da2ff", "chart-8": "#1fd7be",
};
const TOOL: Record<string, string> = {
  ink: INK, canvas: "#f5f0fa", surface: "#ffffff", "surface-2": "#ebe3f5", well: "#ebe3f5", edge: INK,
  line: "#d3c6e3", "line-strong": "#806a9c", fg: INK, muted: "#5d4a72", inverse: INK, "on-inverse": "#fff6e9",
  primary: "#ef4c0f", "on-primary": INK, "primary-fg": "#b8350a",
  secondary: "#685599", "on-secondary": "#ffffff", "secondary-fg": "#5a4690",
  accent: "#a1830f", "on-accent": INK, "accent-fg": "#765a00",
  danger: "#d0103f", "on-danger": "#ffffff", "danger-fg": "#c00f3a",
  success: "#0e8661", "on-success": "#ffffff", "success-fg": "#0a6e4f",
  warning: "#b0530a", "on-warning": "#ffffff", "warning-fg": "#8f4306",
  sky: "#117d9d", "on-sky": "#ffffff", pink: "#c7137c", "on-pink": "#ffffff",
  focus: "#5b21d6", geeky: "#34314f",
  "chart-1": "#bf420d", "chart-2": "#117d9d", "chart-3": "#896e0e", "chart-4": "#862cfa",
  "chart-5": "#617e0e", "chart-6": "#c7137c", "chart-7": "#325cfa", "chart-8": "#04856f",
};
const TEAMS = ["#ff7a4d", "#ffd23f", "#4be3ae", "#3fd0ff", "#b6e63a", "#b79cff", "#ff8fc0", "#7da2ff"];
const CHART_NAMES = ["coral", "cielo", "sol", "lila", "lima", "rosa", "azul", "turquesa"];
const TEAM_NAMES = ["coral", "sol", "menta", "cielo", "lima", "lila", "rosa", "azul"];
/** Tinta sobre las series en la herramienta clara, y blanco del QR: no son tokens. */
const WHITE = "#ffffff";
/** Colores del logo de GuateGeeks (archivo de marca): filas informativas del Anexo A, sin mínimo. */
const LOGO = { cielo: "#5fbad6", coral: "#ef8556", ciruela: "#685599", marron: "#4c2a1c" };

// ——— Luminancia relativa y contraste de WCAG 2.x (color.mjs de la maqueta) ———
const hexToRgb = (hex: string): number[] => {
  let h = hex.replace("#", "");
  if (h.length === 3) h = [...h].map((c) => c + c).join("");
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
};
const lin = (channel: number): number => {
  const c = channel / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};
const luminance = (hex: string): number => {
  const [r = 0, g = 0, b = 0] = hexToRgb(hex).map(lin);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string): number => {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
};
const mix = (a: string, b: string, t: number): string => {
  const to = hexToRgb(b);
  return "#" + hexToRgb(a).map((v, i) => Math.round(v + (to[i]! - v) * t).toString(16).padStart(2, "0")).join("");
};

// ——— Pares del Anexo A (contrast.mjs de la maqueta, con los valores leídos del tema) ———
type Row = { group: string; use: string; fgName: string; fg: string; bgName: string; bg: string; ratio: number; min: number | null };

function annexA(): Row[] {
  const rows: Row[] = [];
  const add = (group: string, use: string, fgName: string, fg: string | undefined, bgName: string, bg: string | undefined, min: number | null) => {
    if (!/^#[0-9a-f]{6}$/.test(fg ?? "") || !/^#[0-9a-f]{6}$/.test(bg ?? "")) throw new Error(`falta el color de «${fgName}» o de «${bgName}» (${group})`);
    rows.push({ group, use, fgName, fg: fg!, bgName, bg: bg!, ratio: contrast(fg!, bg!), min });
  };
  for (const [ctx, T] of [["Escenario", stage], ["Herramienta", tool]] as const) {
    const bgs = ["canvas", "surface", "surface-2"];
    for (const bg of bgs) for (const fg of ["fg", "muted", "primary-fg", "secondary-fg", "accent-fg", "danger-fg", "success-fg", "warning-fg"])
      add(`${ctx}: texto`, "texto", fg, T[fg], bg, T[bg], 4.5);
    add(`${ctx}: texto`, "texto en pozo o campo", "fg", T.fg, "well", T.well, 4.5);
    add(`${ctx}: texto`, "texto tenue en pozo (placeholder)", "muted", T.muted, "well", T.well, 4.5);
    for (const k of ["primary", "secondary", "accent", "danger", "success", "warning", "sky", "pink", "inverse"])
      add(`${ctx}: tinta sobre relleno`, "texto sobre relleno", `on-${k}`, T[`on-${k}`], k, T[k], 4.5);
    add(`${ctx}: tinta sobre relleno`, "texto tenue sobre inverse", ctx === "Escenario" ? "surface-2" : "muted(escenario)", ctx === "Escenario" ? T["surface-2"] : stage.muted, "inverse", T.inverse, 4.5);
    for (const k of ["primary", "secondary", "accent", "danger", "success", "warning", "sky", "pink"])
      for (const bg of ["canvas", "surface"]) add(`${ctx}: gráficos y límites (3:1)`, "relleno vs fondo", k, T[k], bg, T[bg], 3);
    // `well` en los dos contextos: la cuadrícula del plano del pin (M15) es `line-strong` sobre `well` también en la herramienta.
    for (const bg of [...bgs, "well"]) add(`${ctx}: gráficos y límites (3:1)`, "borde de pieza quieta, campo, anillo de opción, cuadrícula del plano", "line-strong", T["line-strong"], bg, T[bg], 3);
    for (const bg of bgs) add(`${ctx}: gráficos y límites (3:1)`, "contorno de foco", "focus", T.focus, bg, T[bg], 3);
    for (const bg of bgs) add(`${ctx}: gráficos y límites (3:1)`, "montura de Geeky", "geeky", T.geeky, bg, T[bg], 4.5);
    for (const bg of ["canvas", "surface"]) add(`${ctx}: gráficos y límites (3:1)`, "pieza inverse vs fondo", "inverse", T.inverse, bg, T[bg], 3);
    if (ctx === "Herramienta") for (const bg of ["canvas", "surface"]) add(`${ctx}: gráficos y límites (3:1)`, "contorno de pieza y de relleno de equipo", "edge", T.edge, bg, T[bg], 3);
  }
  const states = "Escenario: estados";
  add(states, "cronómetro últimos 10 s: cifra sobre franja (danger + 10 % edge)", "on-danger", stage["on-danger"], "danger rayado", mix(stage.danger ?? "", stage.edge ?? "", 0.1), 4.5);
  add(states, "cronómetro ≤ 120 s: cifra", "on-warning", stage["on-warning"], "warning", stage.warning, 4.5);
  add(states, "cronómetro en calma: cifra", "fg", stage.fg, "surface-2", stage["surface-2"], 4.5);
  add(states, "«¡Tiempo!»", "danger-fg", stage["danger-fg"], "well", stage.well, 4.5);
  add(states, "mecha en calma vs pozo", "sky", stage.sky, "well", stage.well, 3);
  add(states, "mecha urgente vs pozo", "danger", stage.danger, "well", stage.well, 3);
  add(states, "opción descartada: texto", "muted", stage.muted, "canvas", stage.canvas, 4.5);
  add(states, "barra neutra (quiz, no correcta) vs pozo", "line-strong", stage["line-strong"], "well", stage.well, 3);
  add(states, "barra correcta vs pozo", "success", stage.success, "well", stage.well, 3);
  add(states, "código en barra de unión", "accent-fg", stage["accent-fg"], "surface", stage.surface, 4.5);
  add(states, "contador de conectados (cifra grande)", "success-fg", stage["success-fg"], "canvas", stage.canvas, 4.5);
  add(states, "QR: módulos", "edge", stage.edge, "blanco", WHITE, 3);
  add(states, "reacción flotante: aro", "inverse", stage.inverse, "surface-2", stage["surface-2"], 3);
  CHART_NAMES.forEach((name, i) => {
    const n = `chart-${i + 1} ${name}`;
    const onStage = stage[`chart-${i + 1}`];
    const onTool = tool[`chart-${i + 1}`];
    for (const bg of ["canvas", "surface", "well"]) add("Paleta categórica", "serie vs fondo (escenario)", n, onStage, bg, stage[bg], 3);
    add("Paleta categórica", "tinta sobre serie (escenario)", "ink", stage.ink, n, onStage, 4.5);
    add("Paleta categórica", "serie como texto: nube de palabras (escenario)", n, onStage, "surface", stage.surface, 4.5);
    add("Paleta categórica", "serie como texto: nube de palabras (escenario)", n, onStage, "surface-2", stage["surface-2"], 4.5);
    for (const bg of ["canvas", "surface", "well"]) add("Paleta categórica", "serie vs fondo (herramienta)", n, onTool, bg, tool[bg], 3);
    add("Paleta categórica", "blanco sobre serie (herramienta)", "blanco", WHITE, n, onTool, 4.5);
  });
  TEAM_NAMES.forEach((name, i) => {
    const n = `equipo ${i + 1} ${name}`;
    const { bg: fill, fg: ink } = teamColor(i);
    for (const bg of ["canvas", "surface", "well"]) add("Colores de equipo", "relleno vs fondo (escenario)", n, fill, bg, stage[bg], 3);
    add("Colores de equipo", "tinta sobre relleno (los dos contextos)", "ink", ink, n, fill, 4.5);
    add("Colores de equipo", "número en tecla de tinta", n, fill, "ink", stage.ink, 4.5);
  });
  for (const [k, v] of Object.entries(LOGO)) {
    add("Informativo: logo GuateGeeks (exento de 1.4.3 y 1.4.11)", "logo sobre el tablero (elegido)", k, v, "canvas", stage.canvas, null);
    add("Informativo: logo GuateGeeks (exento de 1.4.3 y 1.4.11)", "logo sobre placa crema (descartado)", k, v, "inverse", stage.inverse, null);
  }
  return rows;
}

describe("valores exactos del tema (spec 7.1 y 7.3)", () => {
  it("herramienta clara: los 36 colores y chart-1..8 de @theme", () => {
    expect(Object.keys(TOOL)).toHaveLength(44);
    expect(tool).toEqual(TOOL);
  });
  it("escenario: los 36 colores y chart-1..8 de .theme-dark", () => {
    expect(Object.keys(STAGE)).toHaveLength(44);
    expect(stage).toEqual(STAGE);
  });
  it("la tinta es constante en los dos contextos", () => {
    expect(tool.ink).toBe(INK);
    expect(stage.ink).toBe(INK);
    for (const k of ["on-primary", "on-accent"]) expect([tool[k], stage[k]]).toEqual([INK, INK]);
  });
  it("colores de equipo: un hex por equipo y tinta encima", () => {
    for (let i = 0; i < 8; i++) expect(teamColor(i)).toEqual({ bg: TEAMS[i], fg: INK });
    expect(teamColor(8)).toEqual(teamColor(0));
  });
});

describe("contraste (Anexo A)", () => {
  // perezoso: si al tema le falta un color, falla cada prueba con su mensaje y no la carga del archivo
  let cached: Row[] | null = null;
  const all = (): Row[] => (cached ??= annexA());
  const pair = (group: string, fgName: string, bgName: string): number => {
    const found = all().filter((r) => r.group.startsWith(group) && r.fgName === fgName && r.bgName === bgName);
    if (found.length === 0) throw new Error(`sin fila «${fgName}» sobre «${bgName}» en ${group}`);
    return found[0]!.ratio;
  };

  it("263 pares comprobados en los dos contextos, 0 fallos", () => {
    const rows = all();
    const checked = rows.filter((r) => r.min !== null).length;
    const failures = rows.filter((r) => r.min !== null && r.ratio < r.min).map((r) => `${r.group} | ${r.use} | ${r.fgName} ${r.fg} / ${r.bgName} ${r.bg} = ${r.ratio.toFixed(2)} < ${r.min}`);
    expect(rows).toHaveLength(271);
    expect(checked).toBe(263);
    expect(failures).toEqual([]);
  });
  it("los pares más justos quedan donde dice la spec 7.4", () => {
    expect(pair("Herramienta: tinta sobre relleno", "on-success", "success")).toBeCloseTo(4.56, 2);
    expect(pair("Paleta categórica", "blanco", "chart-8 turquesa")).toBeCloseTo(4.58, 2);
    expect(pair("Paleta categórica", "blanco", "chart-5 lima")).toBeCloseTo(4.67, 2);
    expect(pair("Herramienta: texto", "primary-fg", "surface-2")).toBeCloseTo(4.74, 2);
    expect(pair("Escenario: texto", "primary-fg", "surface-2")).toBeCloseTo(4.94, 2);
    expect(pair("Escenario: gráficos", "line-strong", "surface-2")).toBeCloseTo(3.25, 2);
  });
  it("la cuadrícula del plano del pin (line-strong sobre well) llega a 3:1 en los dos contextos (M15)", () => {
    expect(pair("Escenario: gráficos", "line-strong", "well")).toBeGreaterThanOrEqual(3);
    expect(pair("Herramienta: gráficos", "line-strong", "well")).toBeGreaterThanOrEqual(3);
  });
  it("foco y montura de Geeky sobre cada superficie (7.8 y 9.4)", () => {
    expect(["canvas", "surface", "surface-2"].map((bg) => pair("Escenario: gráficos", "focus", bg).toFixed(2))).toEqual(["18.18", "15.50", "12.73"]);
    expect(["canvas", "surface", "surface-2"].map((bg) => pair("Herramienta: gráficos", "focus", bg).toFixed(2))).toEqual(["7.11", "7.97", "6.39"]);
    expect(["canvas", "surface", "surface-2"].map((bg) => pair("Escenario: gráficos", "geeky", bg).toFixed(2))).toEqual(["7.97", "6.80", "5.58"]);
    expect(["canvas", "surface", "surface-2"].map((bg) => pair("Herramienta: gráficos", "geeky", bg).toFixed(2))).toEqual(["11.03", "12.37", "9.92"]);
  });
});

describe("paleta categórica (spec 7.3)", () => {
  it("son exactamente las ocho variables de serie, sin hex ni mezclas", () => {
    expect(CATEGORICAL_PALETTE).toEqual([
      "var(--color-chart-1)", "var(--color-chart-2)", "var(--color-chart-3)", "var(--color-chart-4)",
      "var(--color-chart-5)", "var(--color-chart-6)", "var(--color-chart-7)", "var(--color-chart-8)",
    ]);
    const source = readFileSync("src/interactions/charts/palette.ts", "utf8");
    expect(source).not.toContain("#");
    expect(source).not.toContain("color-mix");
    // Tailwind solo emite las variables del tema que encuentra escritas enteras en el código: nada de plantillas.
    for (let n = 1; n <= 8; n++) expect(source).toContain(`"var(--color-chart-${n})"`);
  });
  it("seriesColor sigue ciclando cada ocho", () => {
    expect(seriesColor(8)).toBe(seriesColor(0));
    expect(seriesColor(19)).toBe("var(--color-chart-4)");
    expect([...Array(8)].map((_, i) => seriesColor(i))).toEqual([...CATEGORICAL_PALETTE]);
  });
  it("los ocho tonos sirven como texto sobre oscuro", () => {
    expect(TEXT_ON_DARK_PALETTE.length).toBe(8);
    expect(TEXT_ON_DARK_PALETTE).toEqual(CATEGORICAL_PALETTE);
    expect(textColorOnDark(0)).toBe("var(--color-chart-1)");
    expect(textColorOnDark(8)).toBe(textColorOnDark(0));
  });
  it("series de comparación: «Ahora» coral, «Antes» en el borde fuerte", () => {
    expect(NOW_COLOR).toBe("var(--color-chart-1)");
    expect(BEFORE_COLOR).toBe("var(--color-line-strong)");
  });
});

// ——— Barrido de src/ ———
const PENDING_DIR = "tests/unit/web/theme-scan-pending";

/** Rutas que su tarea dueña aún no migró (una por línea, relativas al repo). Carpeta vacía o inexistente = ninguna. */
function pendingPaths(): Set<string> {
  const out = new Set<string>();
  if (!existsSync(PENDING_DIR)) return out;
  for (const name of readdirSync(PENDING_DIR)) {
    if (!name.endsWith(".txt")) continue;
    for (const line of readFileSync(join(PENDING_DIR, name), "utf8").split("\n")) {
      const path = line.trim();
      if (path !== "" && !path.startsWith("//")) out.add(path);
    }
  }
  return out;
}

function sourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = `${dir}/${entry.name}`;
    if (entry.isDirectory()) out.push(...sourceFiles(path));
    else if (/\.(?:ts|tsx|css)$/.test(entry.name)) out.push(path);
  }
  return out.sort();
}

const HEX_ALLOWED = new Set([
  "src/styles/theme.css",
  "src/lib/teamColors.ts",
  "src/components/geeky/prepareGeekySvg.ts", // lleva el color de montura que sustituye
  "src/build/geekySplash.ts",
  "src/components/brand/prepareLogoSvg.ts", // spec 7.9
  "src/components/brand/BrandLogo.tsx", // spec 7.9
]);
/**
 * Una clase de movimiento (animate-*, transition, transition-*, transition-[…], duration-(…), ease-<curva>) cuya cadena
 * de variantes no incluye motion-safe: ni motion-reduce:. La clase empieza tras un espacio, una comilla, un acento
 * grave o una llave y termina antes de uno de ellos: «transitionend» u «onTransitionEnd» no cuentan.
 */
const MOTION_WITHOUT_PREFIX =
  /(?<=^|[\s"'`{])(?![^\s"'`{}]*motion-(?:safe|reduce):)(?:[\w\-[\]&>*():.=!/,#%@]+:)*(?:animate-[\w-]+|transition(?:-\[[^\]\s]*\]|-[a-z]+)?|duration-\([^)\s]*\)|ease-(?:standard|responsive|enter|exit|spring))(?=$|[\s"'`}])/;
const RULES: { name: string; pattern: RegExp; allowed: (path: string) => boolean }[] = [
  { name: "color hex", pattern: /#[0-9a-fA-F]{3,8}\b/, allowed: (path) => HEX_ALLOWED.has(path) || path.startsWith("src/assets/") },
  { name: "clase de la paleta de Tailwind", pattern: /\b(?:slate|amber|red|emerald|violet|indigo)-\d{2,3}\b/, allowed: () => false },
  { name: "blanco suelto", pattern: /\b(?:bg|ring|text|border)-white\b/, allowed: (path) => path === "src/components/QrCode.tsx" },
  { name: "duración o retraso sin token", pattern: /\b(?:duration|delay)-\d+\b/, allowed: () => false },
  // extensión del plan con base en 7.8 (foco), 8.1 (ningún bucle infinito) y 14.7 (sin desenfoques)
  { name: "foco antiguo", pattern: /ring-secondary|focus-visible:outline-none/, allowed: () => false },
  { name: "bucle infinito", pattern: /animate-pulse/, allowed: () => false },
  { name: "desenfoque", pattern: /backdrop-blur/, allowed: () => false },
  // 8.1: toda clase de animación o transición lleva motion-safe: (o motion-reduce:, que solo la apaga), con cualquier
  // cadena de variantes delante. Solo en .ts/.tsx: en CSS las propiedades se escriben con «:» y viven en su @media.
  { name: "movimiento sin motion-safe:", pattern: MOTION_WITHOUT_PREFIX, allowed: (path) => !/\.tsx?$/.test(path) },
];

function sweep(skip: Set<string>): string[] {
  const hits: string[] = [];
  for (const path of sourceFiles("src")) {
    if (skip.has(path)) continue;
    readFileSync(path, "utf8").split("\n").forEach((text, index) => {
      for (const rule of RULES) if (!rule.allowed(path) && rule.pattern.test(text)) hits.push(`${path}:${index + 1} (${rule.name})`);
    });
  }
  return hits;
}

describe("barrido de src/: solo tokens", () => {
  it("ni hex, ni paleta de Tailwind, ni duraciones sueltas, ni foco antiguo, ni pulso, ni desenfoque", () => {
    expect(sweep(pendingPaths())).toEqual([]);
  });
  it("la regla de movimiento caza la clase sin prefijo y deja pasar la que lo lleva", () => {
    const caught = [
      'className="animate-rise"', "`flex motion-safe:stagger animate-drop-in`", '"transition"', '"transition-[width] w-full"',
      '"hover:transition-colors"', '"duration-(--duration-slow)"', '"ease-standard"', '"group-hover:animate-stamp"', "{ ok: 'ease-spring' }",
    ];
    const passed = [
      'className="motion-safe:animate-rise"', '"motion-safe:transition-[width] motion-safe:duration-(--duration-slow) motion-safe:ease-standard"',
      '"motion-safe:active:ease-responsive motion-safe:active:duration-(--duration-instant)"', '"dark-ctx:motion-safe:animate-stamp"',
      '"motion-safe:group-has-[:checked]:animate-stamp"', '"motion-reduce:transition-none"', 'el.addEventListener("transitionend", fin)',
      "onTransitionEnd={terminar}", "style={{ transition: 'none' }}", 'const EASE = "cubic-bezier(0, 0, 0, 1)";', '"ease-linear"',
    ];
    expect(caught.filter((line) => !MOTION_WITHOUT_PREFIX.test(line))).toEqual([]);
    expect(passed.filter((line) => MOTION_WITHOUT_PREFIX.test(line))).toEqual([]);
  });
  it("los archivos del tema no están en ninguna lista de pendientes", () => {
    const pending = pendingPaths();
    for (const path of ["src/styles/theme.css", "src/styles/index.css", "src/interactions/charts/palette.ts", "src/lib/teamColors.ts"]) expect(pending.has(path)).toBe(false);
  });
});
