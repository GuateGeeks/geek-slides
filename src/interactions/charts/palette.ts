/**
 * Paleta categórica (spec 7.3): opciones A–H, barras, dona y nube de palabras.
 * Son los ocho tokens de serie de src/styles/theme.css, con dos pasos por tono: vivo en el escenario (con tinta
 * encima) y profundo en la herramienta clara (con blanco encima). Cada paso pasa 3:1 contra sus fondos.
 * El color nunca es el único canal: toda serie lleva letra o rótulo, conteo y porcentaje, y las series de
 * comparación añaden trama. Orden fijo: la serie i siempre usa el tono i.
 *
 * Las variables se escriben enteras, una a una y sin plantillas: Tailwind solo emite las variables del tema que
 * encuentra escritas tal cual en el código.
 */
export const CATEGORICAL_PALETTE: readonly string[] = [
  "var(--color-chart-1)", // coral
  "var(--color-chart-2)", // cielo
  "var(--color-chart-3)", // sol
  "var(--color-chart-4)", // lila
  "var(--color-chart-5)", // lima
  "var(--color-chart-6)", // rosa
  "var(--color-chart-7)", // azul
  "var(--color-chart-8)", // turquesa
];

/** Color de la serie `i`; pasado el octavo tono se repite (la lista de opciones admite hasta 20). */
export const seriesColor = (i: number): string => CATEGORICAL_PALETTE[i % CATEGORICAL_PALETTE.length]!;

/** Series de comparación antes/después: «Ahora» sólido, «Antes» en el borde fuerte y con trama. */
export const NOW_COLOR = "var(--color-chart-1)";
export const BEFORE_COLOR = "var(--color-line-strong)";

/**
 * Tonos para TEXTO sobre fondo oscuro: en el escenario los ocho pasan 4.5:1 sobre las superficies, así que es la
 * paleta completa. En la herramienta clara el texto se queda en `currentColor` (el componente solo aplica el tono
 * con `dark-ctx:`).
 */
export const TEXT_ON_DARK_PALETTE: readonly string[] = CATEGORICAL_PALETTE;

/** Tono de texto `i` sobre fondo oscuro; se repite pasado el último. */
export const textColorOnDark = (i: number): string => TEXT_ON_DARK_PALETTE[i % TEXT_ON_DARK_PALETTE.length]!;
