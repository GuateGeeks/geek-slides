// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { WordCloud } from "../../../src/interactions/word-cloud/WordCloud";
import { TEXT_ON_DARK_PALETTE, textColorOnDark } from "../../../src/interactions/charts/palette";

const activity = { id: "a1", type: "word-cloud", prompt: "p", config: { maxWords: 3, maxWordLength: 40 }, resultMode: "word-cloud" } as never;
const res = (words: { text: string; count: number }[], respondents = 3, approvedCount = 3) =>
  ({ type: "word-cloud", respondents, approvedCount, words }) as never;

describe("WordCloud", () => {
  afterEach(cleanup);
  it("lista accesible con «palabra: n» y tamaño proporcional entre 1 em y --cloud-max (4 por defecto)", () => {
    render(<WordCloud activity={activity} results={res([{ text: "ia", count: 4 }, { text: "futuro", count: 1 }])} />);
    const list = screen.getByRole("list", { name: "Nube de palabras" });
    expect(list.querySelectorAll("li")).toHaveLength(2);
    const big = screen.getByText("ia: 4").closest("li")!;
    const small = screen.getByText("futuro: 1").closest("li")!;
    expect(big.dataset.weight).toBe("1");
    expect(small.dataset.weight).toBe("0");
    expect(big.style.fontSize).toBe("calc(1em + 1 * (var(--cloud-max, 4) - 1) * 1em)");
    expect(small.style.fontSize).toBe("calc(1em + 0 * (var(--cloud-max, 4) - 1) * 1em)");
  });
  it("se ve como nube: la palabra sola y el conteo como numeral aparte; «palabra: n» solo para lectores", () => {
    render(<WordCloud activity={activity} results={res([{ text: "ia", count: 4 }, { text: "futuro", count: 1 }])} />);
    const li = screen.getByText("ia: 4").closest("li")!;
    expect(screen.getByText("ia: 4").className).toContain("sr-only");
    const word = li.querySelector("[data-word]")!;
    const count = li.querySelector("[data-count]")!;
    expect(word.textContent).toBe("ia");
    expect(word.getAttribute("aria-hidden")).toBe("true");
    expect(count.tagName).toBe("SUP");
    expect(count.textContent).toBe("4");
    expect(count.className).toContain("numerals");
    // Ningún texto visible «palabra: n».
    expect([...li.querySelectorAll("[aria-hidden=true]")].map((e) => e.textContent).join("")).not.toContain(":");
  });
  it("colorea las palabras con tonos legibles sobre oscuro y deja currentColor sobre claro", () => {
    const words = Array.from({ length: 9 }, (_, i) => ({ text: `w${i}`, count: 9 - i }));
    const { container } = render(<WordCloud activity={activity} results={res(words)} />);
    const spans = [...container.querySelectorAll<HTMLElement>("[data-word]")];
    expect(spans.map((s) => s.style.getPropertyValue("--word-color"))).toEqual(words.map((_, i) => textColorOnDark(i)));
    for (const s of spans) {
      // El tono solo se aplica dentro de .theme-dark; fuera, hereda.
      expect(s.className).toBe("dark-ctx:text-(--word-color)");
      expect(s.style.getPropertyValue("--word-color")).not.toBe("var(--color-secondary, #7c5cff)");
    }
  });
  it("todas con el mismo conteo usan tamaño medio uniforme dentro del rango", () => {
    render(<WordCloud activity={activity} results={res([{ text: "a", count: 2 }, { text: "b", count: 2 }])} />);
    const items = screen.getAllByRole("listitem");
    expect(items.map((li) => li.dataset.weight)).toEqual(["0.5", "0.5"]);
    expect(items[0]!.style.fontSize).toBe(items[1]!.style.fontSize);
  });
  it("HTML como texto literal y palabra larga con break-words", () => {
    const long = "x".repeat(40);
    const { container } = render(<WordCloud activity={activity} results={res([{ text: "<b>hola</b>", count: 2 }, { text: long, count: 1 }])} />);
    expect(screen.getByText("<b>hola</b>: 2")).toBeTruthy();
    expect(container.querySelector("b")).toBeNull();
    expect(screen.getByText(`${long}: 1`).closest("li")!.className).toContain("break-words");
  });
  it("esperando aprobación y sin respuestas", () => {
    render(<WordCloud activity={activity} results={res([], 2, 0)} />);
    expect(screen.getByText("Respuestas recibidas: esperando aprobación")).toBeTruthy();
    cleanup();
    render(<WordCloud activity={activity} results={res([], 0, 0)} />);
    expect(screen.getByText("Sin respuestas todavía")).toBeTruthy();
  });
  it("otro tipo de resultados no pinta nada", () => {
    const { container } = render(<WordCloud activity={activity} results={{ type: "scale", respondents: 0, distribution: {}, mean: null } as never} />);
    expect(container.innerHTML).toBe("");
  });
  it("la paleta de texto sobre oscuro excluye el violeta (no llega a 4.5:1)", () => {
    expect(TEXT_ON_DARK_PALETTE).not.toContain("var(--color-secondary, #7c5cff)");
    expect(TEXT_ON_DARK_PALETTE.length).toBe(7);
  });
});
