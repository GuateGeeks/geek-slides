// Conteos de estado rápido para el panel (spec 10.4). Todo puro: recibe el valor crudo de
// `liveSessions/{sid}/status` y devuelve solo números. Las claves del nodo identifican a personas y
// nunca salen de aquí.
import { QUICK_STATUSES, type QuickStatus } from "@geek-slides/shared";

export type QuickStatusTotals = { pregunta: number; perdido: number; listo: number };

/** Conteos de una instantánea agrupados por slide (`"h:v"`). Un slide sin estados no aparece. */
export type QuickStatusTally = ReadonlyMap<string, Readonly<QuickStatusTotals>>;

const zeros = (): QuickStatusTotals => ({ pregunta: 0, perdido: 0, listo: 0 });
const slideKey = (h: number, v: number) => `${h}:${v}`;

/** El estado de una persona si el nodo está bien formado y marca algo; «ninguno», lo desconocido y lo roto dan `null`. */
function readNode(node: unknown): { s: QuickStatus; h: number; v: number } | null {
  if (typeof node !== "object" || node === null || Array.isArray(node)) return null;
  const { s, h, v } = node as { s?: unknown; h?: unknown; v?: unknown };
  if (typeof h !== "number" || typeof v !== "number") return null;
  const status = QUICK_STATUSES.find((known) => known === s);
  return status === undefined ? null : { s: status, h, v };
}

function nodesOf(value: unknown): unknown[] {
  return typeof value === "object" && value !== null ? Object.values(value) : [];
}

/** Cuenta solo los estados puestos en el slide `(h, v)`. Devuelve siempre un objeto nuevo con exactamente tres llaves. */
export function countQuickStatus(value: unknown, h: number, v: number): QuickStatusTotals {
  const totals = zeros();
  for (const raw of nodesOf(value)) {
    const node = readNode(raw);
    if (node !== null && node.h === h && node.v === v) totals[node.s] += 1;
  }
  return totals;
}

/**
 * Resume una instantánea en conteos por slide. Es lo único que el gancho del panel conserva entre
 * instantáneas (nunca el nodo crudo): con eso recalcula al cambiar de slide sin volver a leer.
 */
export function tallyQuickStatus(value: unknown): QuickStatusTally {
  const tally = new Map<string, QuickStatusTotals>();
  for (const raw of nodesOf(value)) {
    const node = readNode(raw);
    if (node === null) continue;
    const key = slideKey(node.h, node.v);
    const totals = tally.get(key) ?? zeros();
    totals[node.s] += 1;
    tally.set(key, totals);
  }
  return tally;
}

/** Los conteos del slide `(h, v)` en un resumen; ceros si nadie marcó nada ahí. Objeto nuevo en cada llamada. */
export function totalsAt(tally: QuickStatusTally, h: number, v: number): QuickStatusTotals {
  return { ...zeros(), ...tally.get(slideKey(h, v)) };
}
