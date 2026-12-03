// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { ResultsBars } from "../../../src/interactions/multiple-choice/ResultsBars";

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
});
