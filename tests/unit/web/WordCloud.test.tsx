// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { WordCloud } from "../../../src/interactions/word-cloud/WordCloud";

const activity = { id: "a1", type: "word-cloud", prompt: "p", config: { maxWords: 3, maxWordLength: 40 }, resultMode: "word-cloud" } as never;
const res = (words: { text: string; count: number }[], respondents = 3, approvedCount = 3) =>
  ({ type: "word-cloud", respondents, approvedCount, words }) as never;

describe("WordCloud", () => {
  afterEach(cleanup);
  it("lista accesible con «palabra: n» y tamaño proporcional entre 1 y 4 em", () => {
    render(<WordCloud activity={activity} results={res([{ text: "ia", count: 4 }, { text: "futuro", count: 1 }])} />);
    const list = screen.getByRole("list", { name: "Nube de palabras" });
    expect(list.querySelectorAll("li")).toHaveLength(2);
    const big = screen.getByText("ia: 4");
    const small = screen.getByText("futuro: 1");
    expect(big.closest("li")!.style.fontSize).toBe("4em");
    expect(small.closest("li")!.style.fontSize).toBe("1em");
  });
  it("todas con el mismo conteo usan tamaño medio uniforme dentro del rango", () => {
    render(<WordCloud activity={activity} results={res([{ text: "a", count: 2 }, { text: "b", count: 2 }])} />);
    const sizes = screen.getAllByRole("listitem").map((li) => parseFloat(li.style.fontSize));
    expect(sizes[0]).toBe(sizes[1]);
    expect(sizes[0]).toBeGreaterThanOrEqual(1);
    expect(sizes[0]).toBeLessThanOrEqual(4);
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
});
