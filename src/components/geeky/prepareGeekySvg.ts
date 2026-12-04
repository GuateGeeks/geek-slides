export type PrepareGeekySvgOptions = {
  /**
   * Prefijo para todos los `id` (el archivo trae `eye0`, `character`…: dos copias en un documento chocarían).
   * Se sanea a `[A-Za-z0-9_-]`: los ids de `useId()` llevan `:` o `«»` y no deben acabar dentro de un `url(#…)`.
   */
  idPrefix: string;
  /** 1 = escenario de Geeky Live (64 unidades); mayor acerca. Debe coincidir con el `zoom` del actor que lo sustituye. */
  zoom?: number;
  /** Encuadre ajustado a los lentes (47 × 27 unidades): la marca de la barra superior. */
  tight?: boolean;
};

/** Color de la montura en el archivo del paquete; aquí pasa a `currentColor`. */
const FRAME = "#34314f";
/** Mitad del escenario de Geeky Live, en unidades del personaje. */
const STAGE_HALF = 32;

const round = (value: number) => String(Math.round(value * 1000) / 1000);

/**
 * Convierte `assets/static/Geeky.svg` del paquete en marcado listo para incrustar (spec 9.2): decorativo,
 * fluido, con la montura en `currentColor` y los ids con prefijo. Función pura y sin DOM: la usan el plugin
 * de Vite (`index.html`) y `<GeekyStill>`.
 */
export function prepareGeekySvg(raw: string, { idPrefix, zoom = 1, tight = false }: PrepareGeekySvgOptions): string {
  const source = raw.trim();
  if ((source.match(/<svg[\s>]/gi) ?? []).length !== 1) throw new Error("Geeky.svg: se esperaba exactamente un <svg>");
  if (/<script|<foreignObject|\son[a-z]+\s*=|javascript:/i.test(source)) {
    throw new Error("Geeky.svg: contenido no permitido");
  }
  if (!source.toLowerCase().includes(FRAME)) throw new Error(`Geeky.svg: falta el color de la montura ${FRAME}`);

  const half = STAGE_HALF / zoom;
  const viewBox = tight ? "-23.5 -13.5 47 27" : `${round(-half)} ${round(-half)} ${round(2 * half)} ${round(2 * half)}`;
  const root = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" width="100%" height="100%" aria-hidden="true" focusable="false" style="display:block;overflow:visible">`;
  const prefix = idPrefix.replace(/[^A-Za-z0-9_-]/g, "");

  return source
    .replace(/<svg(?:\s[^>]*)?>/i, () => root)
    .replace(new RegExp(FRAME, "gi"), "currentColor")
    .replace(/\bid="([^"]+)"/g, (_match, id: string) => `id="${prefix}${id}"`)
    .replace(/url\(#([^)]+)\)/g, (_match, id: string) => `url(#${prefix}${id})`);
}
