export interface TeamColor {
  bg: string;
  fg: string;
}

// Ocho colores distinguibles; fg (tinta) cumple AA sobre cada bg. Siempre se acompañan de número y nombre.
const COLORS: readonly TeamColor[] = [
  { bg: "#19c39c", fg: "#0b1020" },
  { bg: "#ffb627", fg: "#0b1020" },
  { bg: "#8f7bff", fg: "#0b1020" },
  { bg: "#ff6b7d", fg: "#0b1020" },
  { bg: "#4cc3ff", fg: "#0b1020" },
  { bg: "#ff9a4d", fg: "#0b1020" },
  { bg: "#c4e84a", fg: "#0b1020" },
  { bg: "#f08fd0", fg: "#0b1020" },
];

export function teamColor(index: number): TeamColor {
  const n = COLORS.length;
  return COLORS[((Math.trunc(index) % n) + n) % n] ?? { bg: "#19c39c", fg: "#0b1020" };
}
