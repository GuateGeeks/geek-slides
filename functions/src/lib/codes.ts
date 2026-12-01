import { createHash, randomInt } from "node:crypto";

export const JOIN_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const CODE_LENGTH = 6;

export function generateJoinCode(): string {
  let out = "";
  for (let i = 0; i < CODE_LENGTH; i++) {
    out += JOIN_CODE_ALPHABET[randomInt(JOIN_CODE_ALPHABET.length)];
  }
  return out;
}

/** Mayúsculas, sin espacios ni guiones. */
export function normalizeJoinCode(input: string): string {
  return input.toUpperCase().replace(/[\s-]+/g, "");
}

export function hashJoinCode(code: string): string {
  return createHash("sha256").update(normalizeJoinCode(code)).digest("hex");
}

export function isWellFormedJoinCode(code: string): boolean {
  return code.length === CODE_LENGTH && [...code].every((c) => JOIN_CODE_ALPHABET.includes(c));
}
