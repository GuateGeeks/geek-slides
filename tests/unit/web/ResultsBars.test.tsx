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
});
