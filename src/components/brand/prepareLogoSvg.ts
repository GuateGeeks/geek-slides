/** Atributos de la etiqueta raíz que no deben llegar al documento: los dos del archivo y los que aquí se fijan. */
const DROPPED = /\s+(?:id|data-name|role|aria-label|width|height|focusable)\s*=\s*(?:"[^"]*"|'[^']*')/gi;

/**
 * Convierte `src/assets/brand/guategeeks-logo.svg` en marcado listo para incrustar (spec 7.9): sin declaración
 * XML, con rol y nombre accesible, y de ancho fluido (la proporción la da el `viewBox`). No toca colores,
 * formas ni el `<style>` del archivo (D9). Función pura y sin DOM: la usan el plugin del splash (`index.html`)
 * y `<BrandLogo>`.
 */
export function prepareLogoSvg(raw: string): string {
  if ((raw.match(/<svg[\s>]/gi) ?? []).length !== 1) throw new Error("Logo: se esperaba exactamente un <svg>");
  if (/<script|<foreignObject|\son[a-z]+\s*=|javascript:/i.test(raw)) throw new Error("Logo: contenido no permitido");

  const source = raw.slice(raw.search(/<svg[\s>]/i)).trim();
  const root = /^<svg(\s[^>]*)?>/i.exec(source);
  if (!root) throw new Error("Logo: etiqueta <svg> mal formada");
  const kept = (root[1] ?? "").replace(DROPPED, "").trim();
  if (!/\bviewBox\s*=/.test(kept)) throw new Error("Logo: falta el viewBox");

  const tag = `<svg ${kept} role="img" aria-label="GuateGeeks" width="100%" focusable="false">`;
  return tag + source.slice(root[0].length);
}
