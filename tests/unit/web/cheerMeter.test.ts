import { describe, expect, it } from "vitest";
import { CLAP_MAX_PER_WRITE, CLAP_RULE_GAP_MS } from "@geek-slides/shared";
import { CHEER_WINDOW_MS } from "../../../src/lib/live";
import { cheerLevel } from "../../../src/lib/cheerMeter";

type Sample = { uid: string; n: number; atMs: number };
const NOW = 500_000;

/** `people` personas a `perSecond` aplausos por segundo durante la ventana, en escrituras de medio segundo. */
function room(people: number, perSecond: number): Sample[] {
  const out: Sample[] = [];
  for (let p = 0; p < people; p += 1) {
    for (let w = 0; w < 4; w += 1) out.push({ uid: `u${p}`, n: perSecond / 2, atMs: NOW - w * 500 });
  }
  return out;
}

/** Una sola cuenta escribiendo todo lo que la regla deja pasar: 8 aplausos cada 300 ms. */
function cuentaAlMaximo(): Sample[] {
  const out: Sample[] = [];
  for (let at = NOW; at > NOW - CHEER_WINDOW_MS; at -= CLAP_RULE_GAP_MS) {
    out.push({ uid: "bot", n: CLAP_MAX_PER_WRITE, atMs: at });
  }
  return out;
}

describe("cheerLevel", () => {
  it("cheerLevel: vacío 0; 40 personas a 5 aplausos/s en una sala de 40 dan 100; media sala 50", () => {
    expect(cheerLevel([], NOW, 40)).toBe(0);
    expect(cheerLevel([], NOW, 0)).toBe(0);
    expect(cheerLevel(room(40, 5), NOW, 40)).toBe(100);
    expect(cheerLevel(room(20, 5), NOW, 40)).toBe(50);
    // Toda la sala a medio gas también es media sala.
    expect(cheerLevel(room(40, 2.5), NOW, 40)).toBe(50);
  });

  it("cheerLevel: una cuenta al máximo de la regla en una sala de 40 da 3; con audiencia 0 el suelo es 4; nunca pasa de 100; lo anterior a 2000 ms no cuenta", () => {
    // 7 escrituras de 8 = 56 aplausos en la ventana, que valen como los 10 de una persona entusiasta.
    expect(cuentaAlMaximo().reduce((sum, s) => sum + s.n, 0)).toBe(56);
    expect(cheerLevel(cuentaAlMaximo(), NOW, 40)).toBe(3);

    // Suelo de audiencia: con 0 (aún no se conoce) o menos de 4 se divide entre 4 personas.
    expect(cheerLevel(room(1, 5), NOW, 0)).toBe(25);
    expect(cheerLevel(room(1, 5), NOW, 1)).toBe(25);
    expect(cheerLevel(room(1, 5), NOW, 4)).toBe(25);
    expect(cheerLevel(room(1, 5), NOW, 5)).toBe(20);
    expect(cheerLevel(room(4, 5), NOW, 0)).toBe(100);

    // Tope: más gente aplaudiendo que audiencia conocida, o todos por encima del ritmo pleno.
    expect(cheerLevel(room(100, 5), NOW, 10)).toBe(100);
    expect(cheerLevel(room(40, 16), NOW, 40)).toBe(100);
    expect(cheerLevel(room(6, 16), NOW, 0)).toBe(100);

    // Ventana deslizante de 2000 ms que termina en `nowMs`.
    const uno = (atMs: number): Sample[] => [{ uid: "a", n: 4, atMs }];
    expect(cheerLevel(uno(NOW), NOW, 4)).toBe(10);
    expect(cheerLevel(uno(NOW - 1999), NOW, 4)).toBe(10);
    expect(cheerLevel(uno(NOW - 2000), NOW, 4)).toBe(0);
    expect(cheerLevel(uno(NOW - 2001), NOW, 4)).toBe(0);
    expect(cheerLevel(uno(NOW - 60_000), NOW, 4)).toBe(0);
    expect(cheerLevel(room(40, 5), NOW + CHEER_WINDOW_MS, 40)).toBe(0);
    // La misma lista, un segundo después: solo queda la mitad más reciente.
    expect(cheerLevel(room(40, 5), NOW + 1000, 40)).toBe(50);
  });

  it("el tope es por persona: repartir los mismos aplausos entre más cuentas sí sube el nivel", () => {
    const repartido: Sample[] = Array.from({ length: 7 }, (_, i) => ({ uid: `u${i}`, n: 8, atMs: NOW - i * 100 }));
    expect(cheerLevel(repartido, NOW, 40)).toBe(14);
    const junto: Sample[] = repartido.map((s) => ({ ...s, uid: "u0" }));
    expect(cheerLevel(junto, NOW, 40)).toBe(3);
  });

  it("es pura y aguanta datos raros: no cambia la lista, ignora muestras sin valor y del futuro, y siempre devuelve un entero de 0 a 100", () => {
    const samples = room(3, 5);
    const copia = structuredClone(samples);
    cheerLevel(samples, NOW, 40);
    expect(samples).toEqual(copia);

    const raras: Sample[] = [
      { uid: "a", n: Number.NaN, atMs: NOW },
      { uid: "b", n: -5, atMs: NOW },
      { uid: "c", n: 0, atMs: NOW },
      { uid: "d", n: Number.POSITIVE_INFINITY, atMs: NOW },
      { uid: "e", n: 4, atMs: Number.NaN },
      { uid: "f", n: 4, atMs: NOW + 1 },
    ];
    expect(cheerLevel(raras, NOW, 4)).toBe(0);
    for (const audience of [Number.NaN, -3, Number.POSITIVE_INFINITY, 0.5]) {
      const level = cheerLevel(room(2, 5), NOW, audience);
      expect(Number.isInteger(level)).toBe(true);
      expect(level).toBeGreaterThanOrEqual(0);
      expect(level).toBeLessThanOrEqual(100);
    }
    expect(cheerLevel(room(2, 5), NOW, Number.NaN)).toBe(50);
  });
});
