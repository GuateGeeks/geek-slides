// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { ResultsBars } from "../../../src/interactions/multiple-choice/ResultsBars";
import { seriesColor } from "../../../src/interactions/charts/palette";

const activity = {
  id: "a1",
  type: "multiple-choice",
  prompt: "p",
  config: { options: [{ id: "o1", label: "Rojo" }, { id: "o2", label: "Azul" }], multiple: false, minSelections: 1, maxSelections: 1 },
  resultMode: "bar-chart",
  revealPolicy: "presenter-controlled",
  allowUpdate: false,
  timeLimitSeconds: null,
} as const;

describe("ResultsBars", () => {
  afterEach(cleanup);
  it("muestra etiqueta, número y porcentaje como texto", () => {
    render(<ResultsBars activity={activity as never} results={{ type: "multiple-choice", respondents: 4, counts: { o1: 3, o2: 1 } }} />);
    const items = screen.getAllByRole("listitem");
    expect(items[0]?.textContent).toContain("Rojo");
    expect(items[0]?.textContent).toContain("3");
    expect(items[0]?.textContent).toContain("75 %");
    expect(items[1]?.textContent).toContain("25 %");
  });
  it("sin respuestas", () => {
    render(<ResultsBars activity={activity as never} results={{ type: "multiple-choice", respondents: 0, counts: { o1: 0, o2: 0 } }} />);
    expect(screen.getByText("Sin respuestas todavía")).toBeTruthy();
  });
  it("«Más votada» junto a la opción líder cuando no hay empate", () => {
    render(<ResultsBars activity={activity as never} results={{ type: "multiple-choice", respondents: 4, counts: { o1: 3, o2: 1 } }} />);
    const items = screen.getAllByRole("listitem");
    expect(items[0]?.textContent).toContain("Más votada");
    expect(items[1]?.textContent).not.toContain("Más votada");
  });
  it("sin «Más votada» si hay empate en el primer lugar", () => {
    render(<ResultsBars activity={activity as never} results={{ type: "multiple-choice", respondents: 4, counts: { o1: 2, o2: 2 } }} />);
    expect(screen.queryByText("Más votada")).toBeNull();
  });
  it("con resultMode donut usa la dona con aria-label", () => {
    render(
      <ResultsBars
        activity={{ ...activity, resultMode: "donut" } as never}
        results={{ type: "multiple-choice", respondents: 4, counts: { o1: 3, o2: 1 } }}
      />,
    );
    expect(screen.getByRole("img").getAttribute("aria-label")).toBe("Rojo: 3 (75 %), Azul: 1 (25 %)");
    expect(screen.getAllByRole("listitem")[0]?.textContent).toContain("Más votada");
  });
  it("donut sin respuestas", () => {
    render(<ResultsBars activity={{ ...activity, resultMode: "donut" } as never} results={{ type: "multiple-choice", respondents: 0, counts: { o1: 0, o2: 0 } }} />);
    expect(screen.getByText("Sin respuestas todavía")).toBeTruthy();
  });
  it("barras con tokens del tema: pista currentColor atenuada, relleno de la paleta, contorno currentColor y alto en em", () => {
    const { container } = render(<ResultsBars activity={activity as never} results={{ type: "multiple-choice", respondents: 4, counts: { o1: 3, o2: 1 } }} />);
    const tracks = [...container.querySelectorAll<HTMLElement>("[data-track]")];
    const bars = [...container.querySelectorAll<HTMLElement>("[data-bar]")];
    expect(tracks).toHaveLength(2);
    for (const t of tracks) {
      expect(t.className).toContain("bg-current/10");
      expect(t.className).toContain("border-current/60");
      expect(t.className).toContain("h-[0.75em]");
    }
    expect(bars[0]!.getAttribute("style")).toContain(seriesColor(0));
    expect(bars[1]!.getAttribute("style")).toContain(seriesColor(1));
    expect(bars[0]!.style.width).toBe("75%");
    expect(bars[0]!.className).toContain("border-current");
    expect(container.innerHTML).not.toMatch(/slate|indigo/);
  });
  it("los conteos y porcentajes usan la clase de numerales", () => {
    render(<ResultsBars activity={activity as never} results={{ type: "multiple-choice", respondents: 4, counts: { o1: 3, o2: 1 } }} />);
    expect(screen.getByText("3 · 75 %").className).toContain("numerals");
    expect(screen.getByText("1 · 25 %").className).toContain("numerals");
  });
});
