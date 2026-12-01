import type { Moderation } from "./types";

/** Máximo de textos aprobados que se publican. */
export const FREE_TEXT_PUBLIC_LIMIT = 30;

/** FNV-1a de 32 bits con semilla; JS puro, sin dependencias de Node. */
function fnv1a(input: string, seed: number): number {
  let h = seed >>> 0;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

/** Identificador opaco y determinista (16 hex) que no revela el UID de la respuesta. */
export function publicTextId(responseId: string): string {
  const hex = (n: number) => n.toString(16).padStart(8, "0");
  return hex(fnv1a(responseId, 0x811c9dc5)) + hex(fnv1a(responseId, 0x9747b28c));
}

/** Estado de moderación tras un envío. Oculto sigue oculto; pendiente no se aprueba solo; aprobado vuelve a pendiente si el texto cambió sin modo automático. */
export function nextModeration(prev: Moderation | null, autoApprove: boolean, textChanged: boolean): Moderation {
  if (prev === "hidden") return "hidden";
  if (prev === "pending") return "pending";
  if (prev === "approved") return textChanged && !autoApprove ? "pending" : "approved";
  return autoApprove ? "approved" : "pending";
}
