import type { Interaction, Moderation, ResponseValue } from "./types";

/** Tipos cuyas respuestas pasan por moderación; solo las `approved` cuentan en resultados. */
export const MODERATED_TYPES: readonly Interaction["type"][] = ["free-text", "word-cloud", "team-link"];

export function isModerated(type: string): boolean {
  return (MODERATED_TYPES as readonly string[]).includes(type);
}

/** Texto que el presentador revisa al moderar; null si el valor no tiene texto moderable. */
export function moderationText(value: ResponseValue): string | null {
  if ("text" in value) return value.text;
  if ("words" in value) return value.words.join(", ");
  if ("url" in value) return value.note ? `${value.url} — ${value.note}` : value.url;
  return null;
}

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

/** Estado de moderación tras un envío. Oculto es pegajoso; un texto sin cambios conserva su estado (encender el automático no aprueba pendientes); un texto nuevo o editado entra con el estado del modo actual. */
export function nextModeration(prev: Moderation | null, autoApprove: boolean, textChanged: boolean): Moderation {
  if (prev === "hidden") return "hidden";
  if (prev !== null && !textChanged) return prev;
  return autoApprove ? "approved" : "pending";
}
