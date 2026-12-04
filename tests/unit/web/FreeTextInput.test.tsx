// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MobileInput } from "../../../src/interactions/free-text/MobileInput";

const activity = { id: "a1", type: "free-text", prompt: "¿Qué opinas?", config: { maxLength: 500 }, resultMode: "moderated-list" } as never;

describe("free-text MobileInput", () => {
  afterEach(cleanup);
  it("etiqueta, contador, maxLength y envío", async () => {
    const onSubmit = vi.fn();
    render(<MobileInput activity={activity} disabled={false} onSubmit={onSubmit} />);
    const box = screen.getByLabelText("¿Qué opinas?") as HTMLTextAreaElement;
    expect(box.maxLength).toBe(500);
    expect(screen.getByText("0/500")).toBeTruthy();
    const send = screen.getByRole("button", { name: "Enviar" }) as HTMLButtonElement;
    const u = userEvent.setup();
    await u.type(box, "   ");
    expect(send.disabled).toBe(true);
    await u.type(box, "hola");
    expect(screen.getByText("7/500")).toBeTruthy();
    expect(send.disabled).toBe(false);
    await u.click(send);
    expect(onSubmit).toHaveBeenCalledWith({ text: "   hola" });
  });
  it("disabled bloquea el envío", async () => {
    render(<MobileInput activity={activity} disabled onSubmit={vi.fn()} />);
    await userEvent.setup().type(screen.getByLabelText("¿Qué opinas?"), "x");
    expect((screen.getByRole("button", { name: "Enviar" }) as HTMLButtonElement).disabled).toBe(true);
  });

  const classTokens = (el: Element) => (el.getAttribute("class") ?? "").split(/\s+/).filter(Boolean);
  const submitBar = (root: ParentNode) => root.querySelector<HTMLElement>("[data-submit-bar]")!;

  it("usa SubmitBar en flujo aunque no se haya respondido (entrada con teclado)", () => {
    const { container, rerender } = render(<MobileInput activity={activity} disabled={false} onSubmit={vi.fn()} />);
    expect(submitBar(container).getAttribute("data-sticky")).toBe("false");
    expect(screen.getAllByRole("button")).toHaveLength(1);
    expect(submitBar(container).contains(screen.getByRole("button", { name: "Enviar" }))).toBe(true);
    expect(screen.getByText("Solo puedes responder una vez.")).toBeTruthy();
    rerender(<MobileInput activity={{ ...(activity as object), allowUpdate: true } as never} disabled={false} onSubmit={vi.fn()} answered />);
    expect(submitBar(container).getAttribute("data-sticky")).toBe("false");
    expect(screen.queryByText("Solo puedes responder una vez.")).toBeNull();
  });
  it("el área de texto es un campo: pozo en el escenario, borde line-strong y foco con contorno real; contador en numerals", () => {
    render(<MobileInput activity={activity} disabled={false} onSubmit={vi.fn()} />);
    const box = screen.getByLabelText("¿Qué opinas?");
    expect(classTokens(box)).toEqual(
      expect.arrayContaining(["min-h-36", "rounded-key", "border-line-strong", "bg-surface", "dark-ctx:bg-well", "text-fg", "focus-visible:focus-ring"]),
    );
    // Sin el asa de redimensionar del navegador dentro del pozo.
    expect(classTokens(box)).toContain("resize-none");
    expect(classTokens(screen.getByText("0/500"))).toContain("numerals");
  });
});
