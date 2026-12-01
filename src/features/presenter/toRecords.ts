import type { ResponseRecord, ResponseValue } from "@geek-slides/shared";

/** Temporal (hasta que `useResponses` devuelva registros reales): valores a registros sin moderación. */
export function toRecords(values: ResponseValue[]): ResponseRecord[] {
  return values.map((value, i) => ({ id: String(i), value, moderation: null, updatedAtMs: 0 }));
}
