import { describe, expect, it } from "vitest";
import type { EffectState } from "@geek-slides/shared";
import { EFFECT_MAX_AGE_MS } from "../../../src/lib/live";
import { shouldFireEffect } from "../../../src/lib/roomEffects";

const NOW = 1_800_000_000_000;
const effect = (id: number, atMs = NOW): EffectState => ({ id, kind: "confetti", atMs });

describe("shouldFireEffect", () => {
  it("shouldFireEffect: la primera instantánea no dispara; un id no mayor que el visto tampoco; 5000 ms de antigüedad sí y 5001 no (en los dos sentidos); effect null no", () => {
    // (1) La primera instantánea que recibe la página nunca dispara, por reciente que sea el efecto.
    expect(shouldFireEffect({ firstSnapshot: true, seenId: null, effect: effect(9), serverNowMs: NOW })).toBe(false);
    expect(shouldFireEffect({ firstSnapshot: true, seenId: 3, effect: effect(9), serverNowMs: NOW })).toBe(false);

    // (2) El id tiene que ser mayor que el último visto.
    expect(shouldFireEffect({ firstSnapshot: false, seenId: 9, effect: effect(9), serverNowMs: NOW })).toBe(false);
    expect(shouldFireEffect({ firstSnapshot: false, seenId: 9, effect: effect(8), serverNowMs: NOW })).toBe(false);
    expect(shouldFireEffect({ firstSnapshot: false, seenId: 9, effect: effect(10), serverNowMs: NOW })).toBe(true);
    // Página abierta que aún no había visto ninguno: el primero cuenta.
    expect(shouldFireEffect({ firstSnapshot: false, seenId: null, effect: effect(1), serverNowMs: NOW })).toBe(true);

    // (3) Antigüedad según el reloj del servidor, en los dos sentidos.
    expect(EFFECT_MAX_AGE_MS).toBe(5000);
    const base = { firstSnapshot: false, seenId: 9 } as const;
    expect(shouldFireEffect({ ...base, effect: effect(10, NOW - 5000), serverNowMs: NOW })).toBe(true);
    expect(shouldFireEffect({ ...base, effect: effect(10, NOW - 5001), serverNowMs: NOW })).toBe(false);
    expect(shouldFireEffect({ ...base, effect: effect(10, NOW + 5000), serverNowMs: NOW })).toBe(true);
    expect(shouldFireEffect({ ...base, effect: effect(10, NOW + 5001), serverNowMs: NOW })).toBe(false);

    // Sin efecto no hay nada que reproducir.
    expect(shouldFireEffect({ firstSnapshot: false, seenId: null, effect: null, serverNowMs: NOW })).toBe(false);
    expect(shouldFireEffect({ firstSnapshot: false, seenId: 9, effect: null, serverNowMs: NOW })).toBe(false);
    expect(shouldFireEffect({ firstSnapshot: true, seenId: null, effect: null, serverNowMs: NOW })).toBe(false);
  });

  it("un reloj de servidor que no es un número no dispara", () => {
    expect(shouldFireEffect({ firstSnapshot: false, seenId: 9, effect: effect(10), serverNowMs: Number.NaN })).toBe(false);
  });
});
