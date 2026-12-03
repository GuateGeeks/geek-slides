// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MobileInput } from "../../../src/interactions/word-cloud/MobileInput";

const act = (maxWords: number, maxWordLength = 20) =>
  ({ id: "a1", type: "word-cloud", prompt: "Una palabra", config: { maxWords, maxWordLength }, resultMode: "word-cloud" }) as never;

describe("word-cloud MobileInput", () => {
  afterEach(cleanup);
  it("maxWords 1: un solo campo etiquetado con el enunciado, contador y envío", async () => {
    const onSubmit = vi.fn();
    render(<MobileInput activity={act(1)} disabled={false} onSubmit={onSubmit} />);
    const box = screen.getByLabelText("Una palabra") as HTMLInputElement;
    expect(box.maxLength).toBe(20);
    expect(screen.getAllByRole("textbox")).toHaveLength(1);
    expect(screen.getByText("0/20")).toBeTruthy();
    const send = screen.getByRole("button", { name: "Enviar" }) as HTMLButtonElement;
    expect(send.disabled).toBe(true);
    const u = userEvent.setup();
    await u.type(box, "hola");
    expect(screen.getByText("4/20")).toBeTruthy();
    await u.click(send);
    expect(onSubmit).toHaveBeenCalledWith({ words: ["hola"] });
  });
  it("maxWords 3: tres campos «Palabra n» y envía sin vacías", async () => {
    const onSubmit = vi.fn();
    render(<MobileInput activity={act(3)} disabled={false} onSubmit={onSubmit} />);
    expect(screen.getAllByRole("textbox")).toHaveLength(3);
    const u = userEvent.setup();
    await u.type(screen.getByLabelText("Palabra 1"), "uno");
    await u.type(screen.getByLabelText("Palabra 3"), "tres");
    expect(screen.getByLabelText("Palabra 2")).toBeTruthy();
    expect(screen.queryByText("Agregar otra")).toBeNull();
    await u.click(screen.getByRole("button", { name: "Enviar" }));
    expect(onSubmit).toHaveBeenCalledWith({ words: ["uno", "tres"] });
  });
  it("disabled bloquea el envío", async () => {
    render(<MobileInput activity={act(1)} disabled onSubmit={vi.fn()} />);
    await userEvent.setup().type(screen.getByLabelText("Una palabra"), "x");
    expect((screen.getByRole("button", { name: "Enviar" }) as HTMLButtonElement).disabled).toBe(true);
  });
});
