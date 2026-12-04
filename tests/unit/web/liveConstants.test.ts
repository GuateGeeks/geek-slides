import { describe, expect, it } from "vitest";
import {
  CLAP_RULE_GAP_MS,
  QUICK_STATUSES,
  REACTION_COUNT,
  REACTION_RULE_GAP_MS,
  STATUS_RULE_GAP_MS,
} from "@geek-slides/shared";
import {
  CHEER_FULL_RATE,
  CHEER_GRACE_MS,
  CHEER_MIN_AUDIENCE,
  CHEER_UID_MAX_RATE,
  CHEER_WINDOW_MS,
  CLAP_FLUSH_MS,
  CLAP_MAX_AGE_MS,
  EFFECT_MAX_AGE_MS,
  MAX_FLOATERS,
  QUICK_STATUS_LABELS,
  REACTION_COOLDOWN_MS,
  REACTION_MAX_AGE_MS,
  REACTIONS,
  STATUS_DEBOUNCE_MS,
  type ReactionIndex,
} from "../../../src/lib/live";

describe("constantes en vivo del cliente", () => {
  it("hay tantas reacciones como admite la regla", () => expect(REACTIONS.length).toBe(REACTION_COUNT));

  it("el corazón lleva el selector de variación", () => {
    expect(REACTIONS[1].emoji).toBe("❤️");
    // U+2764 seguido de U+FE0F: sin el selector, varios sistemas lo pintan como glifo de texto, sin color.
    expect([...REACTIONS[1].emoji].map((c) => c.codePointAt(0))).toEqual([0x2764, 0xfe0f]);
  });

  it("el cliente siempre va más lento que la regla", () => {
    expect(REACTION_COOLDOWN_MS).toBe(1000);
    expect(STATUS_DEBOUNCE_MS).toBe(1500);
    expect(CLAP_FLUSH_MS).toBe(500);
    expect(REACTION_RULE_GAP_MS).toBe(700);
    expect(STATUS_RULE_GAP_MS).toBe(1000);
    expect(CLAP_RULE_GAP_MS).toBe(300);
    expect(REACTION_COOLDOWN_MS).toBeGreaterThan(REACTION_RULE_GAP_MS);
    expect(STATUS_DEBOUNCE_MS).toBeGreaterThan(STATUS_RULE_GAP_MS);
    expect(CLAP_FLUSH_MS).toBeGreaterThan(CLAP_RULE_GAP_MS);
  });

  it("hay una etiqueta por estado rápido", () => expect(Object.keys(QUICK_STATUS_LABELS)).toEqual([...QUICK_STATUSES]));

  it("las reacciones son las cinco de la spec, en su orden, con un solo emoji y su etiqueta", () => {
    expect(REACTIONS).toEqual([
      { emoji: "\u{1F44F}", label: "Aplauso" },
      { emoji: "❤️", label: "Me encanta" },
      { emoji: "\u{1F602}", label: "Me da risa" },
      { emoji: "\u{1F92F}", label: "Me sorprende" },
      { emoji: "\u{1F525}", label: "Buenísimo" },
    ]);
    const indices: ReactionIndex[] = [0, 1, 2, 3, 4];
    expect(indices.map((i) => REACTIONS[i].label)).toEqual(REACTIONS.map((r) => r.label));
    expect(new Set(REACTIONS.map((r) => r.emoji)).size).toBe(REACTIONS.length);
    expect(new Set(REACTIONS.map((r) => r.label)).size).toBe(REACTIONS.length);
  });

  it("las etiquetas de estado rápido son las de la spec", () => {
    expect(QUICK_STATUS_LABELS).toEqual({ pregunta: "Tengo una pregunta", perdido: "Me perdí", listo: "Listo" });
  });

  it("antigüedades, topes y ritmos del medidor son los de la spec", () => {
    expect(REACTION_MAX_AGE_MS).toBe(5000);
    expect(CLAP_MAX_AGE_MS).toBe(1500);
    expect(EFFECT_MAX_AGE_MS).toBe(5000);
    expect(MAX_FLOATERS).toBe(24);
    expect(CHEER_WINDOW_MS).toBe(2000);
    expect(CHEER_FULL_RATE).toBe(5);
    expect(CHEER_UID_MAX_RATE).toBe(5);
    expect(CHEER_MIN_AUDIENCE).toBe(4);
    expect(CHEER_GRACE_MS).toBe(1000);
  });
});
