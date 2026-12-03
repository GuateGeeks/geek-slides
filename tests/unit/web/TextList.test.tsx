// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { TextList } from "../../../src/interactions/free-text/TextList";

const activity = { id: "a1", type: "free-text", prompt: "p", config: { maxLength: 2000 }, resultMode: "text-list" } as never;
const res = (items: { id: string; text: string }[], approvedCount = items.length, respondents = items.length) =>
  ({ type: "free-text", respondents, approvedCount, items }) as never;

describe("TextList", () => {
  afterEach(cleanup);
  it("muestra HTML y emojis como texto literal, sin crear elementos", () => {
    const { container } = render(<TextList activity={activity} results={res([{ id: "1", text: "<img src=x onerror=alert(1)> 😀" }], 1, 3)} />);
    expect(screen.getByText("<img src=x onerror=alert(1)> 😀")).toBeTruthy();
    expect(container.querySelector("img")).toBeNull();
    expect(screen.getByText("1 aprobado de 3 respuestas")).toBeTruthy();
  });
  it("singular: 1 aprobado de 1 respuesta", () => {
    render(<TextList activity={activity} results={res([{ id: "1", text: "hola" }], 1, 1)} />);
    expect(screen.getByText("1 aprobado de 1 respuesta")).toBeTruthy();
  });
  it("sin textos aprobados", () => {
    render(<TextList activity={activity} results={res([], 0, 2)} />);
    expect(screen.getByText("Todavía no hay textos aprobados")).toBeTruthy();
    expect(screen.getByText("0 aprobados de 2 respuestas")).toBeTruthy();
  });
  it("texto de 2000 caracteres completo y con ajuste de línea", () => {
    const long = "x".repeat(2000);
    render(<TextList activity={activity} results={res([{ id: "1", text: long }])} />);
    const el = screen.getByText(long);
    expect(el.className).toContain("break-words");
    expect(el.className).toContain("whitespace-pre-wrap");
  });
  it("no pinta resultados de otro tipo", () => {
    const { container } = render(<TextList activity={activity} results={{ type: "scale", respondents: 0, distribution: {}, mean: null } as never} />);
    expect(container.innerHTML).toBe("");
  });
  it("tarjetas heredan el color del contexto (sirven sobre fondo oscuro) y el contador usa numerales", () => {
    const { container } = render(<TextList activity={activity} results={res([{ id: "1", text: "hola" }], 1, 1)} />);
    expect(container.innerHTML).not.toMatch(/bg-white|slate/);
    expect(screen.getByText("1 aprobado de 1 respuesta").className).toContain("numerals");
  });
});
