// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import { ScaleResults } from "../../../src/interactions/scale/ScaleResults";

const activity = (min: number, max: number, step: number) =>
  ({ id: "a1", type: "scale", prompt: "p", config: { min, max, step, minLabel: "Poco", maxLabel: "Mucho" }, resultMode: "distribution" }) as never;

describe("ScaleResults", () => {
  afterEach(cleanup);
  it("una fila por valor con conteo y porcentaje, y pie con media", () => {
    render(
      <ScaleResults
        activity={activity(1, 5, 1)}
        results={{ type: "scale", respondents: 3, distribution: { "1": 0, "2": 1, "3": 0, "4": 2, "5": 0 }, mean: 3.33 }}
      />,
    );
    const items = screen.getAllByRole("listitem");
    expect(items).toHaveLength(5);
    expect(items[1]?.textContent).toContain("1 · 33 %");
    expect(items[3]?.textContent).toContain("2 · 67 %");
    expect(screen.getByText("3 respuestas · media 3,33")).toBeTruthy();
  });
  it("paso decimal y rango negativo", () => {
    render(
      <ScaleResults
        activity={activity(-1, 0.5, 0.5)}
        results={{ type: "scale", respondents: 1, distribution: { "-1": 0, "-0.5": 1, "0": 0, "0.5": 0 }, mean: -0.5 }}
      />,
    );
    const items = screen.getAllByRole("listitem");
    expect(items).toHaveLength(4);
    expect(items[1]?.textContent).toContain("-0,5");
    expect(items[1]?.textContent).toContain("100 %");
  });
  it("sin respuestas", () => {
    render(<ScaleResults activity={activity(1, 3, 1)} results={{ type: "scale", respondents: 0, distribution: { "1": 0, "2": 0, "3": 0 }, mean: null }} />);
    expect(screen.getByText("Sin respuestas todavía")).toBeTruthy();
  });
  it("media nula con respuestas dice sin respuestas en el pie", () => {
    render(<ScaleResults activity={activity(1, 3, 1)} results={{ type: "scale", respondents: 1, distribution: { "1": 1, "2": 0, "3": 0 }, mean: null }} />);
    expect(screen.getByText("1 respuesta · media sin respuestas")).toBeTruthy();
  });
  const baselineResults = {
    type: "scale" as const, respondents: 2, distribution: { "1": 0, "2": 0, "3": 0, "4": 1, "5": 1 }, mean: 4.2,
    baseline: { respondents: 2, distribution: { "1": 0, "2": 1, "3": 1, "4": 0, "5": 0 }, mean: 3.1 },
  };
  it("con baseline muestra media ahora/antes y la diferencia con signo", () => {
    render(<ScaleResults activity={activity(1, 5, 1)} results={baselineResults} />);
    expect(screen.getByText("Media 4,2 (antes 3,1)")).toBeTruthy();
    expect(screen.getByText("+1,1")).toBeTruthy();
    expect(screen.getAllByText("Antes").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Ahora").length).toBeGreaterThan(0);
  });
  it("en la comparación no pinta el pie «N respuestas · media X» (redundante); «N respuestas» queda en el texto accesible", () => {
    const { container } = render(<ScaleResults activity={activity(1, 5, 1)} results={baselineResults} />);
    expect(screen.queryByText(/respuestas · media/)).toBeNull();
    const count = screen.getByText("2 respuestas");
    expect(count.className).toContain("sr-only");
    // La línea de medias es el último elemento visible.
    const visible = [...container.firstElementChild!.children].filter((el) => !el.className.includes("sr-only"));
    expect(visible.at(-1)?.textContent).toContain("Media 4,2 (antes 3,1)");
  });
  it("diferencia negativa con signo menos y cero sin signo", () => {
    const { rerender } = render(<ScaleResults activity={activity(1, 5, 1)} results={{ ...baselineResults, mean: 2.7, baseline: { ...baselineResults.baseline, mean: 3.1 } }} />);
    expect(screen.getByText("\u22120,4")).toBeTruthy();
    rerender(<ScaleResults activity={activity(1, 5, 1)} results={{ ...baselineResults, mean: 3.1 }} />);
    // La diferencia nula va sin signo, junto a la línea de medias (los conteos visibles de las barras también son «0»).
    expect(screen.getByText("Media 3,1 (antes 3,1)").nextElementSibling?.textContent).toBe("0");
  });
  it("con baseline conserva una fila por valor con conteo ahora y antes", () => {
    render(<ScaleResults activity={activity(1, 5, 1)} results={baselineResults} />);
    const items = screen.getAllByRole("listitem");
    expect(items).toHaveLength(5);
    expect(items[1]?.textContent).toContain("Antes 1");
    expect(items[3]?.textContent).toContain("Ahora 1");
  });
  it("sin baseline conserva el texto actual y no muestra «antes»", () => {
    render(<ScaleResults activity={activity(1, 3, 1)} results={{ type: "scale", respondents: 1, distribution: { "1": 1, "2": 0, "3": 0 }, mean: 1 }} />);
    expect(screen.getByText("1 respuesta · media 1")).toBeTruthy();
    expect(screen.queryByText(/antes/i)).toBeNull();
  });
  it("baseline sin respuestas en alguno de los lados no muestra diferencia", () => {
    render(<ScaleResults activity={activity(1, 5, 1)} results={{ ...baselineResults, baseline: { respondents: 0, distribution: { "1": 0, "2": 0, "3": 0, "4": 0, "5": 0 }, mean: null } }} />);
    expect(screen.queryByText(/^[+\u2212]/)).toBeNull();
    expect(screen.getByText(/Media 4,2/)).toBeTruthy();
  });
  it("las barras y marcas de media usan contorno/línea currentColor", () => {
    const { container } = render(<ScaleResults activity={activity(1, 5, 1)} results={baselineResults} />);
    expect(container.querySelectorAll("li div.border-current\\/60").length).toBe(5);
    expect(container.querySelector("[data-mean=ahora]")?.className).toContain("border-current");
    expect(container.querySelector("[data-mean=antes]")?.className).toContain("border-dashed");
  });
  it("la marca de la media va bajo el eje con su etiqueta y no cruza los conteos", () => {
    // Media 3 con la barra 3 vacía: su etiqueta «0 · 0 %» queda justo sobre el eje, donde antes pasaba la línea.
    const { container } = render(
      <ScaleResults activity={activity(1, 5, 1)} results={{ type: "scale", respondents: 2, distribution: { "1": 0, "2": 1, "3": 0, "4": 1, "5": 0 }, mean: 3 }} />,
    );
    const bars = container.querySelector("ul")!;
    const mark = container.querySelector("[data-mean=ahora]")!;
    const track = mark.closest<HTMLElement>("[data-mean-track]");
    expect(track).not.toBeNull();
    // Fuera del área de barras: después de la lista y en el flujo normal, no superpuesta a ella.
    expect(bars.contains(track)).toBe(false);
    expect(bars.compareDocumentPosition(track!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(track!.className).not.toMatch(/\babsolute\b/);
    expect(within(track!).getByText("Media")).toBeTruthy();
  });
  it("en la comparación cada media lleva su etiqueta bajo el eje", () => {
    const { container } = render(<ScaleResults activity={activity(1, 5, 1)} results={baselineResults} />);
    const track = container.querySelector<HTMLElement>("[data-mean-track]")!;
    expect(track.querySelector("[data-mean=ahora]")).not.toBeNull();
    expect(track.querySelector("[data-mean=antes]")).not.toBeNull();
    expect(within(track).getByText("Media")).toBeTruthy();
    expect(within(track).getByText("Media antes")).toBeTruthy();
  });
  // Texto visible: sin lo que solo leen los lectores de pantalla.
  const visibleText = (el: Element) => {
    const copy = el.cloneNode(true) as Element;
    copy.querySelectorAll(".sr-only").forEach((n) => n.remove());
    return copy.textContent ?? "";
  };
  it("en la comparación cada columna muestra a la vista solo su conteo (cabe en columnas estrechas)", () => {
    render(<ScaleResults activity={activity(1, 5, 1)} results={baselineResults} />);
    const items = screen.getAllByRole("listitem");
    // Barra 2: antes 1, ahora 0. «Antes/Ahora» y el porcentaje siguen para lectores de pantalla.
    expect(items[1]?.textContent).toContain("Antes 1 · 50 %");
    expect(items[1]?.textContent).toContain("Ahora 0 · 0 %");
    expect(visibleText(items[1]!)).not.toMatch(/Antes|Ahora|%/);
    expect(visibleText(items[1]!)).toMatch(/^10\s*2$/);
  });
  it("las dos medias comparten una franja cuando sus etiquetas caben", () => {
    const { container } = render(<ScaleResults activity={activity(1, 5, 1)} results={baselineResults} />);
    expect(container.querySelectorAll("[data-mean-track] > *")).toHaveLength(1);
  });
  it("si las etiquetas de las dos medias chocarían, cada una va en su franja", () => {
    const close = { ...baselineResults, mean: 1.2, baseline: { ...baselineResults.baseline, mean: 1 } };
    const { container } = render(<ScaleResults activity={activity(1, 5, 1)} results={close} />);
    expect(container.querySelectorAll("[data-mean-track] > *")).toHaveLength(2);
  });
});

