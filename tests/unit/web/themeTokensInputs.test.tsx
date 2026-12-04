// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";

import { MobileInput as QuizInput } from "../../../src/interactions/quiz/MobileInput";

// Restos del tema anterior: todo color sale de los tokens del tema (primary, secondary, ink…).
const leftovers = (root: HTMLElement) => [...root.querySelectorAll<HTMLElement>("[class*='indigo']")].map((el) => el.className);

afterEach(cleanup);

describe("sin clases indigo del tema anterior", () => {
  it("quiz en fondo claro: seleccionada con borde secondary y foco secondary (AA sobre blanco)", () => {
    const activity = { id: "q1", type: "quiz", prompt: "¿?", config: { options: [{ id: "a", label: "A" }], points: 100 }, resultMode: "quiz" } as never;
    const { container } = render(<QuizInput activity={activity} disabled={false} onSubmit={vi.fn()} />);
    expect(leftovers(container)).toEqual([]);
    const label = screen.getByText("A").closest("label")!;
    expect(label.className).toContain("has-[:checked]:border-secondary");
    expect(label.className).toContain("has-[:focus-visible]:ring-secondary");
    expect(label.className).not.toMatch(/(^|\s)has-\[:focus-visible\]:ring-primary/);
  });
});
