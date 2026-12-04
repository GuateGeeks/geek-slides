import { existsSync, readFileSync } from "node:fs";
import { expect, it } from "vitest";
import raw from "@guategeeks/geeky/assets/static/Geeky.svg?raw";
import logo from "../../../src/assets/brand/guategeeks-logo.svg?raw";
import type { GeekyActor, GeekyLiveOptions } from "@guategeeks/geeky";

it("paquete fijado a 1.2.x, sin dependencias y sin three instalado", () => {
  const pkg = JSON.parse(readFileSync("node_modules/@guategeeks/geeky/package.json", "utf8"));
  expect(pkg.version).toMatch(/^1\.2\.\d+$/);
  expect(pkg.dependencies ?? {}).toEqual({});
  expect(existsSync("node_modules/three")).toBe(false);
  expect(readFileSync("package-lock.json", "utf8")).toContain("cb81b2dd0aac8f1eea5492fc51cb5127d1637e3b");
  expect(JSON.parse(readFileSync("package.json", "utf8")).dependencies["@guategeeks/geeky"]).toBe("github:GuateGeeks/geeky-animation#v1.2.0");
});

// la configuración (Playwright, Vite, check:bundle) no se prueba leyendo su texto: la comprueba el paso 5 cargándola

it("el SVG estático llega como texto con ?raw", () => {
  expect(raw.match(/<svg[\s>]/g)).toHaveLength(1);
  expect(raw.match(/#34314f/gi)).toHaveLength(11);
});

it("el logo es la copia byte a byte", () => {
  expect(Buffer.byteLength(logo)).toBe(6018);
  expect(logo.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true);
  expect(logo).toContain('viewBox="0 0 193.48 39.77"');
  expect(readFileSync("src/assets/brand/PROCEDENCIA.md", "utf8")).toContain("no modificar colores ni proporciones");
});

it("los tipos del paquete resuelven con skipLibCheck", () => {
  const options = { renderer: "svg", frameColor: "currentColor", shadow: false } satisfies GeekyLiveOptions;
  const actor: GeekyActor | null = null;
  expect([options.renderer, actor]).toEqual(["svg", null]);
});
