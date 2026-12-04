// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Slide } from "@geek-slides/shared";
import { SlideNavigator } from "../../../src/features/presenter/SlideNavigator";

const quiz = { id: "q1", type: "quiz", prompt: "¿?", config: { options: [], correctOptionId: "a", points: 100 } } as never;
// Desordenados a propósito: la lista sigue el orden de proyección (h, luego v).
const slides = [
  { id: "s3", h: 2, v: 0, title: "Quiz final", interaction: quiz, plannedMinute: 35 },
  { id: "s1", h: 0, v: 0, title: "Bienvenida", kicker: "Parte 1", interaction: null, plannedMinute: 0 },
  { id: "s2", h: 1, v: 0, title: "Puntos", interaction: null, scoreboard: true },
] as unknown as Slide[];

describe("SlideNavigator", () => {
  afterEach(cleanup);

  it("lista ordenada con número, kicker, minuto planificado y tipo de actividad; el actual marcado", () => {
    render(<SlideNavigator slides={slides} currentSlideId="s2" disabled={false} onNavigate={vi.fn()} />);
    const nav = screen.getByRole("navigation", { name: "Slides" });
    const items = within(nav).getAllByRole("listitem");
    expect(within(nav).getByRole("list").tagName).toBe("OL");
    expect(items.map((li) => li.textContent)).toEqual([
      expect.stringContaining("1. Bienvenida"),
      expect.stringContaining("2. Puntos"),
      expect.stringContaining("3. Quiz final"),
    ]);
    expect(items[0]!.textContent).toContain("Parte 1");
    expect(items[0]!.textContent).toContain("min 0");
    expect(items[1]!.textContent).toContain("Tabla de puntos");
    expect(items[2]!.textContent).toContain("min 35");
    expect(items[2]!.textContent).toContain("Quiz");
    const current = within(nav).getByRole("button", { name: /^2\. Puntos/ });
    expect(current.getAttribute("aria-current")).toBe("true");
    expect(within(nav).getByRole("button", { name: /^1\. Bienvenida/ }).getAttribute("aria-current")).toBeNull();
  });

  it("sin caja dentro de la caja: la lista no lleva borde ni fondo propios; tipo y minuto van juntos a la derecha", () => {
    render(<SlideNavigator slides={slides} currentSlideId="s2" disabled={false} onNavigate={vi.fn()} />);
    const list = within(screen.getByRole("navigation", { name: "Slides" })).getByRole("list");
    const classes = list.className.split(" ");
    expect(classes.some((c) => c === "border" || c.startsWith("border-"))).toBe(false);
    expect(classes).not.toContain("bg-surface");
    // «Quiz · min 35» en un mismo elemento, a la derecha del título (como en la maqueta).
    const quizRow = screen.getByRole("button", { name: /^3\. Quiz final/ });
    const meta = within(quizRow).getByText("Quiz · min 35");
    expect(meta.compareDocumentPosition(within(quizRow).getByText("3. Quiz final")) & Node.DOCUMENT_POSITION_PRECEDING).toBeTruthy();
    // Solo tipo, o solo minuto, sin separador suelto.
    expect(within(screen.getByRole("button", { name: /^2\. Puntos/ })).getByText("Tabla de puntos")).toBeTruthy();
    expect(within(screen.getByRole("button", { name: /^1\. Bienvenida/ })).getByText("min 0")).toBeTruthy();
  });

  it("navegar desde la lista envía navigate con el slide elegido", async () => {
    const onNavigate = vi.fn();
    render(<SlideNavigator slides={slides} currentSlideId="s1" disabled={false} onNavigate={onNavigate} />);
    const u = userEvent.setup();
    await u.click(screen.getByRole("button", { name: /^3\. Quiz final/ }));
    expect(onNavigate).toHaveBeenCalledWith("s3");
    // El slide actual no envía nada.
    await u.click(screen.getByRole("button", { name: /^1\. Bienvenida/ }));
    expect(onNavigate).toHaveBeenCalledTimes(1);
  });

  it("deshabilitada: ningún botón responde", () => {
    render(<SlideNavigator slides={slides} currentSlideId={null} disabled onNavigate={vi.fn()} />);
    for (const b of screen.getAllByRole("button")) expect((b as HTMLButtonElement).disabled).toBe(true);
  });
});
