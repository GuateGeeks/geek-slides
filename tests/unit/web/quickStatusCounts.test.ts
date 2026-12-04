import { describe, expect, it } from "vitest";
import { countQuickStatus, tallyQuickStatus, totalsAt } from "../../../src/features/presenter/quickStatusCounts";

const node = (s: unknown, h: unknown, v: unknown) => ({ s, h, v, at: 1_700_000_000_000 });

describe("countQuickStatus", () => {
  it("countQuickStatus cuenta solo el (h, v) actual, ignora «ninguno», nodos mal formados y valores desconocidos, y devuelve exactamente tres llaves", () => {
    const value = {
      a: node("pregunta", 2, 0),
      b: node("perdido", 2, 0),
      c: node("perdido", 2, 0),
      d: node("listo", 2, 0),
      e: node("listo", 2, 0),
      f: node("listo", 2, 0),
      // Otro slide (también el mismo h con otro v, y al revés).
      g: node("perdido", 3, 0),
      h: node("perdido", 2, 1),
      i: node("listo", 0, 2),
      // «ninguno» y valores que no existen.
      j: node("ninguno", 2, 0),
      k: node("aburrido", 2, 0),
      l: node("__proto__", 2, 0),
      m: node("constructor", 2, 0),
      n: node("toString", 2, 0),
      o: node(1, 2, 0),
      p: node(null, 2, 0),
      // Mal formados.
      q: null,
      r: "perdido",
      s: 7,
      t: true,
      u: [],
      v: ["perdido", 2, 0],
      w: { s: "perdido" },
      x: { s: "perdido", h: 2 },
      y: node("perdido", "2", "0"),
      z: node("perdido", 2, null),
      aa: { h: 2, v: 0, at: 1 },
    };
    const totals = countQuickStatus(value, 2, 0);
    expect(totals).toEqual({ pregunta: 1, perdido: 2, listo: 3 });
    expect(Object.keys(totals).sort()).toEqual(["listo", "perdido", "pregunta"]);
    expect(countQuickStatus(value, 3, 0)).toEqual({ pregunta: 0, perdido: 1, listo: 0 });
    expect(countQuickStatus(value, 2, 1)).toEqual({ pregunta: 0, perdido: 1, listo: 0 });
    expect(countQuickStatus(value, 0, 2)).toEqual({ pregunta: 0, perdido: 0, listo: 1 });
    expect(countQuickStatus(value, 9, 9)).toEqual({ pregunta: 0, perdido: 0, listo: 0 });
    // Nada de quién: ni claves del nodo ni sellos en el resultado.
    expect(JSON.stringify(totals)).toBe('{"pregunta":1,"perdido":2,"listo":3}');
  });

  it("countQuickStatus(null, 0, 0) → ceros", () => {
    const zeros = { pregunta: 0, perdido: 0, listo: 0 };
    expect(countQuickStatus(null, 0, 0)).toEqual(zeros);
    for (const raw of [undefined, 0, 5, "x", true, [], {}, () => undefined]) {
      expect(countQuickStatus(raw, 0, 0)).toEqual(zeros);
    }
    // Cada llamada entrega un objeto nuevo: quien lo recibe no puede estropear el siguiente.
    const first = countQuickStatus(null, 0, 0);
    first.listo = 99;
    expect(countQuickStatus(null, 0, 0)).toEqual(zeros);
  });

  it("un nodo guardado como lista (claves numéricas) cuenta igual", () => {
    expect(countQuickStatus([node("listo", 1, 0), null, node("listo", 1, 0), node("ninguno", 1, 0)], 1, 0)).toEqual({
      pregunta: 0,
      perdido: 0,
      listo: 2,
    });
  });
});

describe("tallyQuickStatus", () => {
  it("resume la instantánea en conteos por slide, sin claves de persona, y coincide con countQuickStatus", () => {
    const value = {
      "uid-secreto-1": node("perdido", 0, 0),
      "uid-secreto-2": node("perdido", 0, 0),
      "uid-secreto-3": node("listo", 4, 1),
      "uid-secreto-4": node("ninguno", 4, 1),
      "uid-secreto-5": node("otra", 5, 0),
      "uid-secreto-6": "roto",
      // Índices que no son números no se confunden con los del slide «2:0».
      "uid-secreto-7": node("perdido", "2", "0"),
      "uid-secreto-8": node("listo", 2, 0),
    };
    const tally = tallyQuickStatus(value);
    expect([...tally.keys()].sort()).toEqual(["0:0", "2:0", "4:1"]);
    for (const [h, v] of [
      [0, 0],
      [2, 0],
      [4, 1],
      [5, 0],
      [9, 9],
    ] as const) {
      expect(totalsAt(tally, h, v)).toEqual(countQuickStatus(value, h, v));
    }
    expect(JSON.stringify([...tally])).not.toContain("uid-secreto");
    expect(tallyQuickStatus(null).size).toBe(0);
    expect(totalsAt(tallyQuickStatus(null), 0, 0)).toEqual({ pregunta: 0, perdido: 0, listo: 0 });
  });
});
