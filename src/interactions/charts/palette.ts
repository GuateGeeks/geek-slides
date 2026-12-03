/**
 * Paleta categórica derivada de los tokens del tema (src/styles/theme.css; spec §7.1).
 * Cada color lleva el valor del token como respaldo por si la variable no se emite.
 * Los tonos 5–8 son mezclas de dos tokens. Son vivos y pensados para fondo oscuro; sobre fondo claro
 * (panel, reportes) varios quedan bajo 3:1, así que NUNCA son el único canal: toda serie lleva
 * etiqueta de texto, conteo y porcentaje, y las series de comparación añaden trama.
 * Orden fijo: la serie i siempre usa el tono i.
 */
const token = (name: string, hex: string) => `var(--color-${name}, ${hex})`;
const mix = (a: string, pa: number, b: string) => `color-mix(in oklab, ${a} ${pa}%, ${b})`;

const primary = token("primary", "#19c39c");
const secondary = token("secondary", "#7c5cff");
const accent = token("accent", "#ffb627");
const danger = token("danger", "#ff5a6e");

export const CATEGORICAL_PALETTE: readonly string[] = [
  primary,
  secondary,
  accent,
  danger,
  mix(secondary, 45, primary), // azul-turquesa
  mix(accent, 50, danger), // naranja
  mix(primary, 45, accent), // lima
  mix(secondary, 50, danger), // magenta
];

/** Color de la serie `i`; pasado el octavo tono se repite (la lista de opciones admite hasta 20). */
export const seriesColor = (i: number): string => CATEGORICAL_PALETTE[i % CATEGORICAL_PALETTE.length]!;

/** Series de comparación antes/después: «Ahora» sólido, «Antes» con trama. */
export const NOW_COLOR = primary;
export const BEFORE_COLOR = secondary;

/**
 * Tonos para TEXTO sobre fondo oscuro (tinta o superficie): todos ≥ 4.5:1 sobre #141b34.
 * Se excluye el secundario (violeta, 3.9:1). Sobre fondo claro ninguno llega a 4.5:1:
 * ahí el texto se queda en `currentColor` (el componente solo aplica el tono con `dark-ctx:`).
 */
export const TEXT_ON_DARK_PALETTE: readonly string[] = CATEGORICAL_PALETTE.filter((c) => c !== secondary);

/** Tono de texto `i` sobre fondo oscuro; se repite pasado el último. */
export const textColorOnDark = (i: number): string => TEXT_ON_DARK_PALETTE[i % TEXT_ON_DARK_PALETTE.length]!;
