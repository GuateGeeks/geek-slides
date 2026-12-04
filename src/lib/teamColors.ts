export interface TeamColor {
  bg: string;
  fg: string;
}

// Tinta del tema (constante en los dos contextos): cumple AA sobre los ocho rellenos.
const INK = "#1f0d2e";

/*
 * Un color por equipo, el mismo en el escenario y en la herramienta clara (spec 7.3); índice = número de equipo − 1.
 * Siempre se acompañan de número y nombre. Sobre fondo claro el relleno necesita además contorno en `edge`.
 */
const COLORS: readonly TeamColor[] = [
  { bg: "#ff7a4d", fg: INK }, // coral
  { bg: "#ffd23f", fg: INK }, // sol
  { bg: "#4be3ae", fg: INK }, // menta
  { bg: "#3fd0ff", fg: INK }, // cielo
  { bg: "#b6e63a", fg: INK }, // lima
  { bg: "#b79cff", fg: INK }, // lila
  { bg: "#ff8fc0", fg: INK }, // rosa
  { bg: "#7da2ff", fg: INK }, // azul
];

export function teamColor(index: number): TeamColor {
  const n = COLORS.length;
  return COLORS[((Math.trunc(index) % n) + n) % n] ?? { bg: "#ff7a4d", fg: INK };
}
