// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MobileInput } from "../../../src/interactions/scale/MobileInput";
import { scaleValues } from "../../../src/interactions/scale/values";

const activity = (min: number, max: number, step: number) =>
  ({ id: "a1", type: "scale", prompt: "¿Qué tal?", config: { min, max, step, minLabel: "Poco", maxLabel: "Mucho" }, resultMode: "distribution" }) as never;

describe("scaleValues", () => {
  it("redondea a 10 decimales", () => {
    expect(scaleValues({ min: 0, max: 1, step: 0.1 })[3]).toBe(0.3);
    expect(scaleValues({ min: -2, max: 2, step: 0.5 })).toHaveLength(9);
  });
});

describe("scale MobileInput", () => {
  afterEach(cleanup);
  it("1–5: cinco radios, etiquetas de extremos, envía el número", async () => {
    const onSubmit = vi.fn();
    render(<MobileInput activity={activity(1, 5, 1)} disabled={false} onSubmit={onSubmit} />);
    expect(screen.getByRole("group", { name: "¿Qué tal?" })).toBeTruthy();
    expect(screen.getAllByRole("radio").map((r) => r.closest("label")?.textContent)).toEqual(["1", "2", "3", "4", "5"]);
    expect(screen.getByText("Poco")).toBeTruthy();
    expect(screen.getByText("Mucho")).toBeTruthy();
    const send = screen.getByRole("button", { name: "Enviar" }) as HTMLButtonElement;
    expect(send.disabled).toBe(true);
    const u = userEvent.setup();
    await u.click(screen.getByRole("radio", { name: "4" }));
    await u.click(send);
    expect(onSubmit).toHaveBeenCalledWith({ value: 4 });
  });
  it("tras recargar parte del valor enviado (own)", async () => {
    const onSubmit = vi.fn();
    render(<MobileInput activity={activity(1, 5, 1)} disabled={false} onSubmit={onSubmit} own={{ value: 3 }} answered />);
    expect((screen.getByRole("radio", { name: "3" }) as HTMLInputElement).checked).toBe(true);
    const u = userEvent.setup();
    await u.click(screen.getByRole("button", { name: "Enviar" }));
    expect(onSubmit).toHaveBeenCalledWith({ value: 3 });
  });
  it("−2..2 paso 0.5: valor exacto con coma decimal", async () => {
    const onSubmit = vi.fn();
    render(<MobileInput activity={activity(-2, 2, 0.5)} disabled={false} onSubmit={onSubmit} />);
    expect(screen.getAllByRole("radio")).toHaveLength(9);
    const u = userEvent.setup();
    await u.click(screen.getByRole("radio", { name: "-1,5" }));
    await u.click(screen.getByRole("button", { name: "Enviar" }));
    expect(onSubmit).toHaveBeenCalledWith({ value: -1.5 });
  });
  it("0..100 paso 5: deslizador con valor visible; sin elegir no envía", () => {
    const onSubmit = vi.fn();
    render(<MobileInput activity={activity(0, 100, 5)} disabled={false} onSubmit={onSubmit} />);
    const range = screen.getByLabelText("¿Qué tal?") as HTMLInputElement;
    expect(range.type).toBe("range");
    expect([range.min, range.max, range.step]).toEqual(["0", "100", "5"]);
    expect(screen.queryAllByRole("radio")).toHaveLength(0);
    const send = screen.getByRole("button", { name: "Enviar" }) as HTMLButtonElement;
    expect(send.disabled).toBe(true);
    fireEvent.change(range, { target: { value: "35" } });
    expect(screen.getByText("Valor: 35")).toBeTruthy();
    expect(send.disabled).toBe(false);
    fireEvent.click(send);
    expect(onSubmit).toHaveBeenCalledWith({ value: 35 });
  });
  it("deslizador: tocar el pulgar en el mínimo sin change habilita y envía min", () => {
    const onSubmit = vi.fn();
    render(<MobileInput activity={activity(0, 100, 5)} disabled={false} onSubmit={onSubmit} />);
    const range = screen.getByLabelText("¿Qué tal?");
    const send = screen.getByRole("button", { name: "Enviar" }) as HTMLButtonElement;
    expect(send.disabled).toBe(true);
    fireEvent.pointerUp(range);
    expect(send.disabled).toBe(false);
    fireEvent.click(send);
    expect(onSubmit).toHaveBeenCalledWith({ value: 0 });
  });
  it("deslizador: teclado en el mínimo (Home) también cuenta", () => {
    render(<MobileInput activity={activity(0, 100, 5)} disabled={false} onSubmit={vi.fn()} />);
    fireEvent.keyUp(screen.getByLabelText("¿Qué tal?"), { key: "Home" });
    expect((screen.getByRole("button", { name: "Enviar" }) as HTMLButtonElement).disabled).toBe(false);
  });
  it("deslizador: un valor elegido no se sobrescribe con un pointerUp o Home posterior; Tab no elige", () => {
    const onSubmit = vi.fn();
    render(<MobileInput activity={activity(0, 100, 5)} disabled={false} onSubmit={onSubmit} />);
    const range = screen.getByLabelText("¿Qué tal?") as HTMLInputElement;
    fireEvent.keyUp(range, { key: "Tab" });
    expect((screen.getByRole("button", { name: "Enviar" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(range, { target: { value: "35" } });
    fireEvent.pointerUp(range);
    fireEvent.keyUp(range, { key: "Home" });
    fireEvent.click(screen.getByRole("button", { name: "Enviar" }));
    expect(onSubmit).toHaveBeenCalledWith({ value: 35 });
  });
  it("deslizador: aria-valuetext y aria-describedby con las etiquetas de extremos", () => {
    render(<MobileInput activity={activity(0, 100, 5)} disabled={false} onSubmit={vi.fn()} />);
    const range = screen.getByLabelText("¿Qué tal?");
    expect(range.getAttribute("aria-valuetext")).toBe("Sin elegir");
    const ids = (range.getAttribute("aria-describedby") ?? "").split(" ");
    expect(ids.map((id) => document.getElementById(id)?.textContent)).toEqual(["Poco", "Mucho"]);
    fireEvent.change(range, { target: { value: "35" } });
    expect(range.getAttribute("aria-valuetext")).toBe("Valor: 35");
  });
  it("12 valores ya es deslizador y 11 son botones", () => {
    render(<MobileInput activity={activity(0, 10, 1)} disabled={false} onSubmit={vi.fn()} />);
    expect(screen.getAllByRole("radio")).toHaveLength(11);
    cleanup();
    render(<MobileInput activity={activity(0, 11, 1)} disabled={false} onSubmit={vi.fn()} />);
    expect(screen.queryAllByRole("radio")).toHaveLength(0);
  });

  const classTokens = (el: Element) => (el.getAttribute("class") ?? "").split(/\s+/).filter(Boolean);
  const submitBar = (root: ParentNode) => root.querySelector<HTMLElement>("[data-submit-bar]")!;

  it("≤ 11 valores: teclas de 56 px con radio nativo sr-only; la elegida en primary; el label sigue conteniendo solo el valor", async () => {
    render(<MobileInput activity={activity(1, 5, 1)} disabled={false} onSubmit={vi.fn()} />);
    const radios = screen.getAllByRole("radio") as HTMLInputElement[];
    for (const [i, radio] of radios.entries()) {
      const label = radio.closest("label")!;
      expect(label.textContent).toBe(String(i + 1));
      expect(classTokens(radio)).toContain("sr-only");
      expect(classTokens(label)).toEqual(
        expect.arrayContaining([
          "numerals",
          "min-h-14",
          "min-w-14",
          "rounded-key",
          "border-line-strong",
          "bg-surface-2",
          "text-fg",
          "shadow-key-sm",
          "has-[:checked]:border-edge",
          "has-[:checked]:bg-primary",
          "has-[:checked]:text-on-primary",
          "has-[:checked]:translate-y-0.5",
          "has-[:focus-visible]:focus-ring",
        ]),
      );
      // El subrayado de la elegida se quitó: relleno, hundido y el estado nativo bastan.
      expect(classTokens(label).some((c) => c.includes("underline"))).toBe(false);
    }
    await userEvent.setup().click(screen.getByRole("radio", { name: "4" }));
    expect(radios.map((r) => r.checked)).toEqual([false, false, false, true, false]);
  });
  it("> 11 valores: range con «Elige un valor» / «Valor: N» en numerals", () => {
    render(<MobileInput activity={activity(0, 100, 5)} disabled={false} onSubmit={vi.fn()} />);
    const range = screen.getByLabelText("¿Qué tal?") as HTMLInputElement;
    expect(classTokens(range)).toEqual(expect.arrayContaining(["accent-primary", "focus-visible:focus-ring"]));
    // El deslizador va sobre un pozo.
    expect(classTokens(range.parentElement!)).toContain("bg-well");
    expect(classTokens(screen.getByText("Elige un valor"))).toContain("numerals");
    fireEvent.change(range, { target: { value: "35" } });
    expect(screen.queryByText("Elige un valor")).toBeNull();
    expect(classTokens(screen.getByText("Valor: 35"))).toContain("numerals");
  });
  it("deshabilitada, ni las teclas ni el deslizador cambian el valor elegido", async () => {
    const { rerender } = render(<MobileInput activity={activity(1, 5, 1)} disabled={false} onSubmit={vi.fn()} />);
    const u = userEvent.setup();
    await u.click(screen.getByRole("radio", { name: "2" }));
    rerender(<MobileInput activity={activity(1, 5, 1)} disabled onSubmit={vi.fn()} answered />);
    expect((screen.getByRole("group", { name: "¿Qué tal?" }) as HTMLFieldSetElement).disabled).toBe(true);
    await u.click(screen.getByRole("radio", { name: "4" }));
    expect((screen.getAllByRole("radio") as HTMLInputElement[]).map((r) => r.checked)).toEqual([false, true, false, false, false]);
    cleanup();

    render(<MobileInput activity={activity(0, 100, 5)} disabled onSubmit={vi.fn()} />);
    const range = screen.getByLabelText("¿Qué tal?") as HTMLInputElement;
    expect(range.disabled).toBe(true);
    expect(screen.getByText("Elige un valor")).toBeTruthy();
  });

  it("con colores forzados la tecla elegida se sigue viendo (Highlight), no solo por el hundido", () => {
    render(<MobileInput activity={activity(1, 5, 1)} disabled={false} onSubmit={vi.fn()} />);
    const label = screen.getByRole("radio", { name: "3" }).closest("label")!;
    expect(classTokens(label)).toEqual(
      expect.arrayContaining([
        "forced-colors:has-[:checked]:forced-color-adjust-none",
        "forced-colors:has-[:checked]:bg-[Highlight]",
        "forced-colors:has-[:checked]:text-[HighlightText]",
      ]),
    );
  });

  it("la escala usa SubmitBar fijo", () => {
    for (const [min, max, step] of [[1, 5, 1], [0, 100, 5]] as const) {
      const { container, rerender } = render(<MobileInput activity={activity(min, max, step)} disabled={false} onSubmit={vi.fn()} />);
      expect(submitBar(container).getAttribute("data-sticky")).toBe("true");
      expect(screen.getAllByRole("button")).toHaveLength(1);
      expect(submitBar(container).contains(screen.getByRole("button", { name: "Enviar" }))).toBe(true);
      // Un elemento fijo dentro de una rejilla no sale de su fila: el formulario es una columna flex.
      const form = submitBar(container).parentElement!;
      expect(form.tagName).toBe("FORM");
      expect(classTokens(form)).toEqual(expect.arrayContaining(["flex", "flex-col"]));
      expect(classTokens(form)).not.toContain("grid");
      expect(screen.getByText("Solo puedes responder una vez.")).toBeTruthy();
      rerender(<MobileInput activity={{ ...(activity(min, max, step) as object), allowUpdate: true } as never} disabled={false} onSubmit={vi.fn()} answered />);
      expect(submitBar(container).getAttribute("data-sticky")).toBe("false");
      expect(screen.queryByText("Solo puedes responder una vez.")).toBeNull();
      cleanup();
    }
  });
});
