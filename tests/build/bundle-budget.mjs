// Presupuesto del bundle (spec 14). Guion de Node sin dependencias; necesita un build:
//
//   npm run build && npm run check:bundle        (o: node tests/build/bundle-budget.mjs [carpeta], por defecto dist)
//
// Sale con 0 si todo cumple. Si no, escribe una línea por incumplimiento en la salida de error y sale con 1.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { basename, join, relative, resolve } from "node:path";
import { gzipSync } from "node:zlib";

const LIMITS = {
  /** `index.html` sin comprimir: SVG del splash, logo y CSS en línea. */
  htmlBytes: 20_000,
  /** Chunk de entrada, gzip: 398 794 B de antes + 13 000 de Geeky + 12 000 del resto de la entrega. */
  entryGzipBytes: 424_000,
  /** Chunk diferido de Geeky Live, gzip. */
  liveGzipBytes: 46_000,
};
/** Prefijo de ids del renderizador de Geeky Live: identifica el chunk que lo contiene. */
const LIVE_MARK = "geeky-live-";
/** three.js y el asistente de Geeky: 0 bytes en cualquier chunk. */
const FORBIDDEN = ["precision highp float", "What would you like to do"];

const dir = resolve(process.argv[2] ?? "dist");
const shown = (file) => relative(dir, file).split("\\").join("/");
const gzipBytes = (buffer) => gzipSync(buffer).length;

/** Todos los `.js` de la carpeta, en orden estable. */
function jsFiles(folder) {
  if (!existsSync(folder)) return [];
  const found = [];
  for (const name of readdirSync(folder).sort()) {
    const path = join(folder, name);
    if (statSync(path).isDirectory()) found.push(...jsFiles(path));
    else if (name.endsWith(".js")) found.push(path);
  }
  return found;
}

/** El `.js` del `<script type="module" src>` de `index.html`: `{ src, file }`, con `file` nulo si no está en el build. */
function findEntry(html, files) {
  for (const [tag] of html.matchAll(/<script\b[^>]*>/gi)) {
    if (!/\btype\s*=\s*["']?module\b/i.test(tag)) continue;
    const src = /\bsrc\s*=\s*["']([^"']+)["']/i.exec(tag)?.[1];
    if (!src) continue;
    const clean = src.replace(/[?#].*$/, "");
    const direct = resolve(dir, clean.replace(/^\/+/, ""));
    // con `base` distinto de «/» la ruta lleva un prefijo que no existe en disco: se busca por nombre
    const file = files.find((path) => path === direct) ?? files.find((path) => basename(path) === basename(clean)) ?? null;
    return { src, file };
  }
  return null;
}

const failures = [];
const report = [];

const htmlPath = join(dir, "index.html");
if (!existsSync(htmlPath)) {
  console.error(`No existe ${htmlPath}: ejecuta antes «npm run build».`);
  process.exit(1);
}

const htmlBuffer = readFileSync(htmlPath);
report.push(`index.html: ${htmlBuffer.length} B (límite ${LIMITS.htmlBytes} B)`);
if (htmlBuffer.length > LIMITS.htmlBytes) {
  failures.push(`index.html pesa ${htmlBuffer.length} B: supera el límite de ${LIMITS.htmlBytes} B.`);
}

const files = jsFiles(dir);
const contents = new Map(files.map((file) => [file, readFileSync(file)]));
const entry = findEntry(htmlBuffer.toString("utf8"), files);

if (!entry) {
  failures.push('No se encontró la entrada: index.html no tiene un <script type="module" src="…">.');
} else if (!entry.file) {
  failures.push(`No se encontró la entrada: index.html enlaza ${entry.src}, que no está en el build.`);
} else {
  const buffer = contents.get(entry.file);
  const size = gzipBytes(buffer);
  report.push(`entrada ${shown(entry.file)}: ${size} B gzip (límite ${LIMITS.entryGzipBytes} B)`);
  if (buffer.includes(LIVE_MARK)) {
    failures.push(`La entrada ${shown(entry.file)} contiene «${LIVE_MARK}»: Geeky Live debe ir en su chunk diferido.`);
  }
  if (size > LIMITS.entryGzipBytes) {
    failures.push(`La entrada ${shown(entry.file)} pesa ${size} B gzip: supera el límite de ${LIMITS.entryGzipBytes} B.`);
  }
}

const liveChunks = files.filter((file) => file !== entry?.file && contents.get(file).includes(LIVE_MARK));
if (liveChunks.length !== 1) {
  const names = liveChunks.length > 0 ? `: ${liveChunks.map(shown).join(", ")}` : "";
  failures.push(`Se esperaba exactamente 1 chunk de Geeky Live (un .js con «${LIVE_MARK}») y hay ${liveChunks.length}${names}.`);
} else {
  const [live] = liveChunks;
  const size = gzipBytes(contents.get(live));
  report.push(`Geeky Live ${shown(live)}: ${size} B gzip (límite ${LIMITS.liveGzipBytes} B)`);
  if (size > LIMITS.liveGzipBytes) {
    failures.push(`El chunk de Geeky Live ${shown(live)} pesa ${size} B gzip: supera el límite de ${LIMITS.liveGzipBytes} B.`);
  }
}

for (const file of files) {
  for (const text of FORBIDDEN) {
    if (contents.get(file).includes(text)) {
      failures.push(`${shown(file)} contiene «${text}»: three.js y el asistente de Geeky no deben llegar al bundle.`);
    }
  }
}

for (const line of report) console.log(line);
if (failures.length > 0) {
  for (const line of failures) console.error(line);
  process.exit(1);
}
console.log(`Presupuesto del bundle: correcto (${files.length} archivos .js en ${dir}).`);
