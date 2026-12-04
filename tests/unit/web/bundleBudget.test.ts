import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";

const SCRIPT = "tests/build/bundle-budget.mjs";
const LIVE_MARK = "geeky-live-";

type Files = Record<string, string | Buffer>;

const made: string[] = [];

/** Una carpeta `dist` de mentira: `index.html` y lo que haya bajo `assets/`. */
function makeDist(files: Files): string {
  const dir = mkdtempSync(join(tmpdir(), "geek-slides-budget-"));
  made.push(dir);
  mkdirSync(join(dir, "assets"));
  for (const [name, content] of Object.entries(files)) writeFileSync(join(dir, name), content);
  return dir;
}

/** Ejecuta el guion con el mismo binario de Node que corre las pruebas (puede no haber `node` en el PATH). */
function run(args: string[], cwd?: string): { status: number; out: string; lines: string[] } {
  const script = join(process.cwd(), SCRIPT);
  try {
    const stdout = execFileSync(process.execPath, [script, ...args], { encoding: "utf8", stdio: "pipe", cwd });
    return { status: 0, out: stdout, lines: [] };
  } catch (error) {
    const failed = error as { status?: number | null; stdout?: string; stderr?: string };
    const stderr = failed.stderr ?? "";
    return {
      status: failed.status ?? -1,
      out: `${failed.stdout ?? ""}${stderr}`,
      lines: stderr.split("\n").filter((line) => line.trim() !== ""),
    };
  }
}

const html = (entry = "/assets/index-abc123.js", extra = "") =>
  `<!doctype html><html lang="es"><head><script type="module" crossorigin src="${entry}"></script><link rel="stylesheet" crossorigin href="/assets/index-abc123.css"></head><body><div id="splash"></div><div id="root"></div>${extra}</body></html>`;

/** Bytes que gzip no puede reducir. */
const noise = (bytes: number) => randomBytes(bytes);
const withMark = (mark: string, bytes: number) => Buffer.concat([Buffer.from(`/* ${mark} */\n`), noise(bytes)]);

/** Un build pequeño y válido; cada caso cambia una pieza. */
function good(overrides: Files = {}): Files {
  return {
    "index.html": html(),
    "assets/index-abc123.js": 'console.log("entrada");',
    "assets/geekyLive-def456.js": `export const id = "${LIVE_MARK}1";`,
    "assets/ProjectorPage-ghi789.js": 'console.log("proyector");',
    "assets/index-abc123.css": "body{margin:0}",
    ...overrides,
  };
}

afterEach(() => {
  for (const dir of made.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe("tests/build/bundle-budget.mjs", () => {
  it("pasa con una entrada pequeña, un chunk con geeky-live- y un index.html corto", () => {
    const result = run([makeDist(good())]);
    expect(result.out).not.toMatch(/incumpl|supera|falta/i);
    expect(result.status).toBe(0);
  });

  it("pasa justo dentro de los tres límites", () => {
    const dir = makeDist(
      good({
        "index.html": html().padEnd(20_000, " "),
        "assets/index-abc123.js": noise(420_000),
        "assets/geekyLive-def456.js": withMark(LIVE_MARK, 45_000),
      }),
    );
    const result = run([dir]);
    expect(result.out).not.toMatch(/supera/);
    expect(result.status).toBe(0);
  });

  it("sin argumento mide ./dist del directorio de trabajo", () => {
    const parent = makeDist({});
    mkdirSync(join(parent, "dist", "assets"), { recursive: true });
    for (const [name, content] of Object.entries(good())) writeFileSync(join(parent, "dist", name), content);
    expect(run([], parent).status).toBe(0);
    // y si ahí no hay build, falla diciéndolo en vez de pasar en vacío
    const empty = makeDist({});
    const result = run([], empty);
    expect(result.status).toBe(1);
    expect(result.lines.join("\n")).toMatch(/index\.html/);
  });

  it("falla sin chunk de Live o con dos", () => {
    const none = run([makeDist(good({ "assets/geekyLive-def456.js": 'console.log("sin marca");' }))]);
    expect(none.status).toBe(1);
    expect(none.lines).toHaveLength(1);
    expect(none.lines[0]).toMatch(/geeky-live-/);
    expect(none.lines[0]).toMatch(/\b0\b/);

    const two = run([makeDist(good({ "assets/otro-jkl012.js": `const b = "${LIVE_MARK}2";` }))]);
    expect(two.status).toBe(1);
    expect(two.lines).toHaveLength(1);
    expect(two.lines[0]).toMatch(/geeky-live-/);
    expect(two.lines[0]).toMatch(/\b2\b/);
  });

  it("falla si la entrada contiene geeky-live-", () => {
    // con el chunk de Live aparte: la entrada no debe arrastrar el renderizador
    const both = run([makeDist(good({ "assets/index-abc123.js": `console.log("${LIVE_MARK}entrada");` }))]);
    expect(both.status).toBe(1);
    expect(both.lines).toHaveLength(1);
    expect(both.lines[0]).toMatch(/entrada/);
    expect(both.lines[0]).toMatch(/geeky-live-/);

    // sin división de código (todo en la entrada): fallan las dos reglas, una línea cada una
    const merged = run([
      makeDist(good({ "assets/index-abc123.js": `console.log("${LIVE_MARK}entrada");`, "assets/geekyLive-def456.js": "export {};" })),
    ]);
    expect(merged.status).toBe(1);
    expect(merged.lines).toHaveLength(2);
  });

  it("falla si algún .js contiene «precision highp float» o «What would you like to do»", () => {
    const three = run([makeDist(good({ "assets/ProjectorPage-ghi789.js": "const s = `precision highp float;`;" }))]);
    expect(three.status).toBe(1);
    expect(three.lines).toHaveLength(1);
    expect(three.lines[0]).toMatch(/precision highp float/);
    expect(three.lines[0]).toMatch(/ProjectorPage-ghi789\.js/);

    const assistant = run([makeDist(good({ "assets/geekyLive-def456.js": `const a = "${LIVE_MARK}"; const q = "What would you like to do?";` }))]);
    expect(assistant.status).toBe(1);
    expect(assistant.lines).toHaveLength(1);
    expect(assistant.lines[0]).toMatch(/What would you like to do/);
    expect(assistant.lines[0]).toMatch(/geekyLive-def456\.js/);

    // en la entrada también, y cada cadena es su propio incumplimiento
    const entry = run([makeDist(good({ "assets/index-abc123.js": 'const a = "precision highp float"; const b = "What would you like to do";' }))]);
    expect(entry.status).toBe(1);
    expect(entry.lines).toHaveLength(2);

    // solo cuentan los .js: un .css o un .map con esas cadenas no rompe nada
    const other = run([makeDist(good({ "assets/index-abc123.css": "/* precision highp float */", "assets/index-abc123.js.map": '{"x":"What would you like to do"}' }))]);
    expect(other.status).toBe(0);
  });

  it("falla si index.html pesa más de 20 000 B, la entrada más de 424 000 B gzip o Live más de 46 000 B gzip", () => {
    const bigHtml = run([makeDist(good({ "index.html": html().padEnd(20_001, " ") }))]);
    expect(bigHtml.status).toBe(1);
    expect(bigHtml.lines).toHaveLength(1);
    expect(bigHtml.lines[0]).toMatch(/index\.html/);
    expect(bigHtml.lines[0]).toMatch(/20[\s.,]?001/);

    const bigEntry = run([makeDist(good({ "assets/index-abc123.js": noise(424_500) }))]);
    expect(bigEntry.status).toBe(1);
    expect(bigEntry.lines).toHaveLength(1);
    expect(bigEntry.lines[0]).toMatch(/entrada/);
    expect(bigEntry.lines[0]).toMatch(/424[\s.,]?000/);

    const bigLive = run([makeDist(good({ "assets/geekyLive-def456.js": withMark(LIVE_MARK, 46_500) }))]);
    expect(bigLive.status).toBe(1);
    expect(bigLive.lines).toHaveLength(1);
    expect(bigLive.lines[0]).toMatch(/Live/);
    expect(bigLive.lines[0]).toMatch(/46[\s.,]?000/);

    // se mide comprimido: 2 MB muy repetitivos caben de sobra
    const repetitive = run([makeDist(good({ "assets/index-abc123.js": "a".repeat(2_000_000) }))]);
    expect(repetitive.status).toBe(0);

    // los tres a la vez: una línea por incumplimiento
    const all = run([
      makeDist(good({ "index.html": html().padEnd(20_001, " "), "assets/index-abc123.js": noise(424_500), "assets/geekyLive-def456.js": withMark(LIVE_MARK, 46_500) })),
    ]);
    expect(all.status).toBe(1);
    expect(all.lines).toHaveLength(3);
  });

  it("falla si index.html no existe o no enlaza una entrada que esté en el build", () => {
    const noHtml = makeDist(good());
    rmSync(join(noHtml, "index.html"));
    const missing = run([noHtml]);
    expect(missing.status).toBe(1);
    expect(missing.lines.join("\n")).toMatch(/index\.html/);

    const noScript = run([makeDist(good({ "index.html": "<!doctype html><html><body><div id=\"root\"></div></body></html>" }))]);
    expect(noScript.status).toBe(1);
    expect(noScript.lines.join("\n")).toMatch(/entrada/);

    const dangling = run([makeDist(good({ "index.html": html("/assets/index-zzz999.js") }))]);
    expect(dangling.status).toBe(1);
    expect(dangling.lines.join("\n")).toMatch(/index-zzz999\.js/);
  });
});
