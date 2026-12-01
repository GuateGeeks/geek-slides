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
});
