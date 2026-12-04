// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { SubmitBar } from "../../../src/components/SubmitBar";

afterEach(cleanup);

const barOf = (root: ParentNode) => root.querySelector<HTMLElement>("[data-submit-bar]");

describe("SubmitBar", () => {
  it("SubmitBar pinta un único botón submit «Enviar» y respeta disabled", () => {
    const onSubmit = vi.fn((e: { preventDefault(): void }) => e.preventDefault());
    const { container, rerender } = render(
      <form onSubmit={onSubmit}>
        <SubmitBar disabled={false} sticky={false} once={false} />
      </form>,
    );
    const buttons = screen.getAllByRole("button");
    expect(buttons).toHaveLength(1);
    const send = screen.getByRole("button", { name: "Enviar" }) as HTMLButtonElement;
    expect(send.getAttribute("type")).toBe("submit");
    expect(send.textContent).toBe("Enviar");
    expect(send.disabled).toBe(false);
    // Tecla grande (60 px) a todo el ancho.
    expect(send.className.split(" ")).toContain("min-h-15");
    expect(send.className.split(" ")).toContain("w-full");
    expect(barOf(container)?.contains(send)).toBe(true);
    fireEvent.click(send);
    expect(onSubmit).toHaveBeenCalledTimes(1);

    rerender(
      <form onSubmit={onSubmit}>
        <SubmitBar disabled sticky={false} once={false} />
      </form>,
    );
    expect((screen.getByRole("button", { name: "Enviar" }) as HTMLButtonElement).disabled).toBe(true);
    expect(container.querySelectorAll("[data-submit-bar]")).toHaveLength(1);
  });

  it("once muestra «Solo puedes responder una vez.» encima del botón", () => {
    const { container, rerender } = render(<SubmitBar disabled={false} sticky={false} once />);
    const note = screen.getByText("Solo puedes responder una vez.");
    const send = screen.getByRole("button", { name: "Enviar" });
    expect(barOf(container)?.contains(note)).toBe(true);
    expect(note.compareDocumentPosition(send) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(note.className.split(" ")).toContain("text-muted");
    rerender(<SubmitBar disabled={false} sticky={false} once={false} />);
    expect(screen.queryByText("Solo puedes responder una vez.")).toBeNull();
  });

  it("sticky lo fija abajo sobre canvas; sin sticky va en flujo", () => {
    const { container, rerender } = render(<SubmitBar disabled={false} sticky once={false} />);
    const fixed = barOf(container);
    expect(fixed?.getAttribute("data-sticky")).toBe("true");
    const on = fixed?.className.split(" ") ?? [];
    for (const c of ["sticky", "bottom-0", "bg-canvas", "border-line"]) expect(on).toContain(c);

    rerender(<SubmitBar disabled={false} sticky={false} once={false} />);
    const flow = barOf(container);
    expect(flow?.getAttribute("data-sticky")).toBe("false");
    const off = flow?.className.split(" ") ?? [];
    for (const c of ["sticky", "bottom-0", "bg-canvas"]) expect(off).not.toContain(c);
  });
});
