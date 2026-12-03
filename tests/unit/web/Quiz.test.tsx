// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MobileInput } from "../../../src/interactions/quiz/MobileInput";
import { QuizResults } from "../../../src/interactions/quiz/QuizResults";

const activity = {
  id: "q1", type: "quiz", prompt: "¿Capital?",
  config: { options: [{ id: "a", label: "Antigua" }, { id: "b", label: "Guatemala" }], points: 100 },
  resultMode: "quiz",
} as never;
const res = (counts: Record<string, number>, respondents: number, correctCount: number) =>
  ({ type: "quiz", respondents, counts, correctOptionId: "b", correctCount }) as never;

describe("Quiz MobileInput", () => {
  afterEach(cleanup);
  it("envía exactamente una opción", () => {
    const onSubmit = vi.fn();
    render(<MobileInput activity={activity} disabled={false} onSubmit={onSubmit} />);
    expect((screen.getByRole("button", { name: "Enviar" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByLabelText("Antigua"));
    fireEvent.click(screen.getByLabelText("Guatemala"));
    fireEvent.click(screen.getByRole("button", { name: "Enviar" }));
    expect(onSubmit).toHaveBeenCalledWith({ optionIds: ["b"] });
  });
  it("no envía si está deshabilitado", () => {
    const onSubmit = vi.fn();
    render(<MobileInput activity={activity} disabled onSubmit={onSubmit} />);
    fireEvent.click(screen.getByLabelText("Guatemala"));
    fireEvent.submit(screen.getByRole("button", { name: "Enviar" }).closest("form")!);
    expect(onSubmit).not.toHaveBeenCalled();
  });
});

describe("QuizResults", () => {
  afterEach(cleanup);
  it("marca la correcta con ✓ y «Correcta», y cuenta aciertos", () => {
    render(<QuizResults activity={activity} results={res({ a: 1, b: 3 }, 4, 3)} />);
    const items = screen.getAllByRole("listitem");
    expect(items[1]!.textContent).toContain("✓");
    expect(items[1]!.textContent).toContain("Correcta");
    expect(items[1]!.textContent).toContain("75 %");
    expect(items[0]!.textContent).not.toContain("Correcta");
    expect(screen.getByText("3 de 4 acertaron")).toBeTruthy();
  });
  it("sin veredicto si no hay respuesta propia", () => {
    render(<QuizResults activity={activity} results={res({ a: 1, b: 3 }, 4, 3)} />);
    expect(screen.queryByText("¡Correcto!")).toBeNull();
    expect(screen.queryByText(/La respuesta era/)).toBeNull();
  });
  it("veredicto acertado", () => {
    render(<QuizResults activity={activity} results={res({ a: 1, b: 3 }, 4, 3)} own={{ optionIds: ["b"] }} />);
    expect(screen.getByText("¡Correcto!")).toBeTruthy();
  });
  it("veredicto fallado con la etiqueta correcta", () => {
    render(<QuizResults activity={activity} results={res({ a: 1, b: 3 }, 4, 3)} own={{ optionIds: ["a"] }} />);
    expect(screen.getByText("La respuesta era Guatemala")).toBeTruthy();
  });
  it("sin respuestas: igual muestra las opciones con la correcta marcada y «Nadie respondió»", () => {
    const { container } = render(<QuizResults activity={activity} results={res({ a: 0, b: 0 }, 0, 0)} />);
    expect(screen.queryByText("Sin respuestas todavía")).toBeNull();
    const items = screen.getAllByRole("listitem");
    expect(items).toHaveLength(2);
    expect(items[1]!.textContent).toContain("✓");
    expect(items[1]!.textContent).toContain("Correcta");
    expect(items[0]!.textContent).toContain("0 · 0 %");
    expect(container.textContent).not.toContain("NaN");
    expect(screen.getByText("Nadie respondió")).toBeTruthy();
  });
  it("barras del tema: la correcta en primario, las demás en currentColor atenuado; numerales y «Correcta» sin mayúsculas forzadas", () => {
    const { container } = render(<QuizResults activity={activity} results={res({ a: 1, b: 3 }, 4, 3)} />);
    const tracks = [...container.querySelectorAll<HTMLElement>("[data-track]")];
    const bars = [...container.querySelectorAll<HTMLElement>("[data-bar]")];
    expect(tracks.every((t) => t.className.includes("bg-current/10") && t.className.includes("h-[0.75em]"))).toBe(true);
    expect(bars[1]!.className).toContain("bg-primary");
    expect(bars[0]!.className).toContain("bg-current/40");
    expect(container.innerHTML).not.toMatch(/slate|indigo|uppercase/);
    expect(screen.getByText("3 · 75 %").className).toContain("numerals");
    expect(screen.getByText("3 de 4 acertaron").className).toContain("numerals");
  });
});
