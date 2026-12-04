import { describe, expect, it } from "vitest";
import { ACTIONS } from "@guategeeks/geeky/actions";
import { EXPRESSIONS } from "@guategeeks/geeky/brain";
import { GEEKY_SLIDE_ACTIONS } from "../../../shared/src/index";
import {
  GEEKY_ACTIONS,
  GEEKY_MOODS,
  GEEKY_SIZES,
  fitAction,
  toGeekyAction,
  type GeekyActionMeta,
} from "../../../src/components/geeky/catalog";
import { GEEKY_TIMING, balloonMs } from "../../../src/components/geeky/timing";

const entries = Object.entries(GEEKY_ACTIONS) as [string, GeekyActionMeta][];

describe("contrato del catálogo web con el motor de Geeky", () => {
  it("41 acciones, cada una existe en el motor con la misma duración y bucle y sin hold", () => {
    expect(Object.keys(GEEKY_ACTIONS)).toHaveLength(41);
    for (const [id, meta] of entries) {
      const engine = ACTIONS[id];
      expect(engine, id).toBeDefined();
      if (!engine) continue;
      expect(Math.round(engine.dur * 1000), id).toBe(meta.ms);
      expect(Boolean(engine.loop), id).toBe(meta.loop);
      expect(engine.hold, id).toBeFalsy();
    }
  });

  it("los 38 ids por slide están en el catálogo web y en el motor; los 8 ánimos están en EXPRESSIONS", () => {
    expect(GEEKY_SLIDE_ACTIONS).toHaveLength(38);
    for (const id of GEEKY_SLIDE_ACTIONS) {
      expect(Object.hasOwn(GEEKY_ACTIONS, id), id).toBe(true);
      expect(Object.hasOwn(ACTIONS, id), id).toBe(true);
    }
    // el catálogo web es exactamente esos 38 más los tres internos
    expect(Object.keys(GEEKY_ACTIONS).sort()).toEqual([...GEEKY_SLIDE_ACTIONS, "idle", "adjust", "polish"].sort());

    expect(GEEKY_MOODS).toEqual(["neutral", "happy", "joy", "curious", "focused", "worried", "surprised", "love"]);
    for (const mood of GEEKY_MOODS) expect(Object.hasOwn(EXPRESSIONS, mood), mood).toBe(true);
  });

  it("solo tech-* y gg-* piden tamaño grande; solo jumping lleva reducedStill: false; los bucles son los ocho de 9.5 más idle", () => {
    for (const [id, meta] of entries) {
      expect(meta.min, id).toBe(/^(tech|gg)-/.test(id) ? "lg" : "sm");
    }
    expect(entries.filter(([, meta]) => "reducedStill" in meta).map(([id]) => id)).toEqual(["jumping"]);
    expect(GEEKY_ACTIONS.jumping.reducedStill).toBe(false);
    expect(
      entries
        .filter(([, meta]) => meta.loop)
        .map(([id]) => id)
        .sort(),
    ).toEqual(
      ["idle", "thinking", "searching", "review", "running", "listen", "writing", "tech-network", "tech-focus"].sort(),
    );
    expect(GEEKY_ACTIONS.idle).toEqual({ ms: 6000, loop: true, min: "sm" });
  });

  it("fitAction baja la utilería bajo lg", () => {
    expect(fitAction("tech-connect", "sm")).toBe("nod");
    expect(fitAction("tech-connect", "md")).toBe("nod");
    expect(fitAction("tech-connect", "lg")).toBe("tech-connect");
    expect(fitAction("tech-connect", "xl")).toBe("tech-connect");
    expect(fitAction("tech-connect", "stage")).toBe("tech-connect");
    expect(fitAction("celebrate", "sm")).toBe("celebrate");
    expect(fitAction("gg-mentor", "sm", "giggle")).toBe("giggle");
    expect(fitAction("idle", "sm")).toBe("idle");
  });

  it("toGeekyAction solo acepta llaves propias", () => {
    expect(toGeekyAction("nod")).toBe("nod");
    expect(toGeekyAction("tech-connect")).toBe("tech-connect");
    for (const id of ["nope", "toString", "constructor", "__proto__", "hasOwnProperty", "", "Nod", "sleep", "goodbye"]) {
      expect(toGeekyAction(id), id).toBeNull();
    }
  });

  it("GEEKY_SIZES y GEEKY_TIMING son los de la spec", () => {
    expect(GEEKY_SIZES).toEqual({
      sm: { zoom: 1.3, rank: 0 },
      md: { zoom: 1, rank: 1 },
      lg: { zoom: 1, rank: 2 },
      xl: { zoom: 1, rank: 2 },
      stage: { zoom: 1, rank: 2 },
    });
    expect(GEEKY_TIMING).toEqual({
      settleMs: 600,
      settleRetryMs: 120,
      settleMaxRetries: 8,
      settleBlinkMs: 70,
      loopCycles: 2,
      loopBudgetMs: 5000,
      maxActionMs: 5000,
      reducedHoldMs: 2400,
      failSafeMs: 1500,
      pokeAwakeMs: 700,
      cueTtlMs: 4000,
      enterTtlMs: 15000,
      ambientWindowMs: 60000,
      ambientBlinkMinMs: 4000,
      ambientBlinkMaxMs: 7000,
      blinkAwakeMs: 320,
      ambientFidgetMinMs: 12000,
      ambientFidgetMaxMs: 20000,
    });
  });

  it("balloonMs: 2600 vacío, 5515 con 53 caracteres, tope 9000", () => {
    expect(balloonMs("")).toBe(2600);
    expect(balloonMs("x".repeat(53))).toBe(5515);
    expect(balloonMs("x".repeat(90))).toBe(7550);
    expect(balloonMs("x".repeat(117))).toBe(9000);
    expect(balloonMs("x".repeat(500))).toBe(9000);
  });

  it("ninguna acción única pasa de 5 s una vez acelerada, y nunca se acelera más de 1.2×", () => {
    for (const [id, meta] of entries) {
      if (meta.loop) continue;
      const speed = Math.max(1, meta.ms / GEEKY_TIMING.maxActionMs);
      expect(speed, id).toBeLessThanOrEqual(1.2);
      expect(meta.ms / speed, id).toBeLessThanOrEqual(GEEKY_TIMING.maxActionMs);
    }
  });
});
